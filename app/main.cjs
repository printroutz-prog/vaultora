"use strict";
const {
  app,
  BrowserWindow,
  Menu,
  ipcMain,
  protocol,
  powerMonitor,
  session,
  dialog,
  clipboard,
  safeStorage,
} = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { Vault, passwordFrom, kindOf } = require("./vault.cjs");
const { readCSV, analyzeCSV } = require("./csv.cjs");
const { DevicePin } = require("./device-pin.cjs");

app.setName("Vaultora");
if (app.isPackaged) {
  for (const flag of ["remote-debugging-port", "remote-debugging-pipe"])
    app.commandLine.removeSwitch(flag);
}
app.setAppUserModelId("local.vaultora.desktop");
app.commandLine.appendSwitch("disable-http-cache");
app.commandLine.appendSwitch("disable-features", "AutofillServerCommunication");
protocol.registerSchemesAsPrivileged([
  {
    scheme: "vaultora",
    privileges: { standard: true, secure: true, supportFetchAPI: true },
  },
]);
const home = "vaultora://app/index.html";
const vault = new Vault(
  path.join(app.getPath("userData"), "collection.vaultora"),
);
const devicePin = new DevicePin(vault, safeStorage);
const types = {
  "index.html": "text/html",
  "style.css": "text/css",
  "ui.js": "text/javascript",
  "landscape.svg": "image/svg+xml",
  "winter-alpine.png": "image/png",
  "snow-crystals.svg": "image/svg+xml",
  "mark.svg": "image/svg+xml",
};
let win,
  pendingImport,
  idle,
  clipTimer,
  copiedHash,
  deadline = 0;
const digest = (s) => crypto.createHash("sha256").update(s).digest("hex");
function clearCopy() {
  clearTimeout(clipTimer);
  if (copiedHash && copiedHash === digest(clipboard.readText()))
    clipboard.clear();
  copiedHash = null;
}
function lock() {
  clearTimeout(idle);
  deadline = 0;
  vault.lock();
  pendingImport = null;
  clearCopy();
  if (win && !win.isDestroyed())
    win.webContents.send("locked", {
      exists: vault.exists,
      pinEnabled: vault.exists && devicePin.enabled,
    });
}
function touch() {
  if (!vault.key) return;
  if (deadline && Date.now() >= deadline) {
    lock();
    return;
  }
  clearTimeout(idle);
  deadline = Date.now() + 300000;
  idle = setTimeout(lock, 300000);
}
function guard(e) {
  if (
    !win ||
    e.sender !== win.webContents ||
    e.senderFrame !== win.webContents.mainFrame ||
    e.senderFrame.url !== home
  )
    throw new Error("Unavailable.");
}
function handle(name, fn) {
  ipcMain.handle(name, async (e, ...args) => {
    guard(e);
    try {
      if (vault.key && deadline && Date.now() >= deadline) lock();
      return { ok: true, value: await fn(...args) };
    } catch (err) {
      return {
        ok: false,
        error: err.code
          ? "Could not access the vault file. Check its location and available disk space."
          : err.message,
      };
    }
  });
}
const fileFilter = [
  { name: "Encrypted Vaultora vault", extensions: ["vaultora"] },
];
handle("status", async () => ({
  exists: vault.exists,
  open: Boolean(vault.key),
  pinAvailable: await devicePin.available(),
  pinEnabled: vault.exists && devicePin.enabled,
}));
handle("configure-pin", (pass, pin) => devicePin.configure(pass, pin));
handle("open-pin", async (pin) => {
  const state = await devicePin.unlock(pin);
  touch();
  return state;
});
handle("open", async (mode, pass) => {
  if (!["create", "unlock", "restore"].includes(mode))
    throw new Error("Unknown action.");
  let source;
  if (mode === "restore") {
    const epoch = vault.epoch;
    const res = await dialog.showOpenDialog(win, {
      title: "Restore an encrypted backup",
      filters: fileFilter,
      properties: ["openFile"],
    });
    if (res.canceled || epoch !== vault.epoch) return null;
    source = res.filePaths[0];
  }
  if (devicePin.busy)
    throw new Error("Another unlock operation is in progress.");
  if (mode !== "unlock" && !vault.exists)
    fs.rmSync(devicePin.file, { force: true });
  const state = await vault.open(pass, mode, source);
  touch();
  return state;
});
handle("lock", lock);
handle("list", () => vault.list());
handle("detail", (id) => {
  const { password, secret, custom, ...info } = vault.item(id);
  return {
    ...info,
    kind: kindOf(info),
    custom: (custom || []).map((field) =>
      field.hidden ? { name: field.name, hidden: true } : field,
    ),
  };
});
function entryValue(id, field) {
  const item = vault.item(id);
  if (["password", "username", "secret"].includes(field))
    return item[field] ?? "";
  if (Number.isInteger(field) && item.custom?.[field])
    return item.custom[field].value;
  throw new Error("Choose an existing field.");
}
handle("reveal", (id, field = "password") => entryValue(id, field));
handle("entry-draft", (id) => vault.item(id));
handle("import-pick", async () => {
  vault.requireOpen();
  const epoch = vault.epoch;
  const response = await dialog.showOpenDialog(win, {
    title: "Import logins from CSV",
    filters: [{ name: "CSV file", extensions: ["csv"] }],
    properties: ["openFile"],
  });
  if (response.canceled || epoch !== vault.epoch) return null;
  const table = readCSV(response.filePaths[0]);
  const token = crypto.randomUUID();
  pendingImport = { table, token };
  return {
    token,
    labels: table.labels,
    mapping: table.mapping,
    count: table.rows.length,
  };
});
function getImport(token) {
  vault.requireOpen();
  if (pendingImport?.token !== token)
    throw new Error("Choose the CSV file again.");
  return pendingImport;
}
handle("import-preview", (token, mapping, vaultId) => {
  const current = getImport(token);
  if (!vault.state.vaults.some((v) => v.id === vaultId))
    throw new Error("Choose an existing vault.");
  const { accepted, ...summary } = analyzeCSV(
    current.table,
    mapping,
    vaultId,
    vault.state.items,
  );
  current.preview = { state: vault.state, accepted, vaultId };
  return summary;
});
handle("import-confirm", (token, includeDuplicates) => {
  const current = getImport(token);
  const preview = current.preview;
  if (preview?.state !== vault.state)
    throw new Error("The vault changed. Go back and review the import again.");
  const entries = preview.accepted
    .filter((row) => includeDuplicates === true || !row.duplicate)
    .map((row) => row.entry);
  if (!entries.length)
    throw new Error("There are no selected logins to import.");
  const data = vault.importLogins(entries, preview.vaultId);
  pendingImport = null;
  return { data, count: entries.length, vaultId: preview.vaultId };
});
handle("import-cancel", (token) => {
  if (pendingImport?.token === token) pendingImport = null;
});
handle("change", (action, input) => vault.change(action, input));
handle("generate", (options) => {
  vault.requireOpen();
  return passwordFrom(options);
});
handle("copy", (id, field) => {
  const value = entryValue(id, field);
  clearCopy();
  clipboard.writeText(value);
  copiedHash = digest(value);
  clipTimer = setTimeout(clearCopy, 30000);
});
handle("backup", async () => {
  vault.requireOpen();
  const res = await dialog.showSaveDialog(win, {
    title: "Save encrypted backup",
    defaultPath:
      "Vaultora-" + new Date().toISOString().slice(0, 10) + ".vaultora",
    filters: fileFilter,
  });
  if (res.canceled) return false;
  vault.backup(res.filePath);
  return true;
});
ipcMain.on("activity", (e) => {
  guard(e);
  touch();
});
function windowOpen() {
  win = new BrowserWindow({
    width: 1190,
    height: 800,
    minWidth: 820,
    minHeight: 600,
    backgroundColor: "#101322",
    title: "Vaultora",
    titleBarStyle: "hidden",
    titleBarOverlay: {
      height: 42,
      color: "#191c30",
      symbolColor: "#ddd6ff",
    },
    icon: path.join(__dirname, "icon.ico"),
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      partition: "vaultora",
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      devTools: !app.isPackaged,
      spellcheck: false,
      webSecurity: true,
    },
  });
  const ses = win.webContents.session;
  if (!ses.protocol.isProtocolHandled("vaultora"))
    ses.protocol.handle("vaultora", async (request) => {
      const url = new URL(request.url);
      const file = url.pathname.slice(1);
      if (url.host !== "app" || !Object.hasOwn(types, file))
        return new Response("", { status: 404 });
      return new Response(
        await fs.promises.readFile(path.join(__dirname, "ui", file)),
        {
          headers: {
            "Content-Type": types[file] + "; charset=utf-8",
            "Cache-Control": "no-store",
            "Content-Security-Policy":
              "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
          },
        },
      );
    });
  ses.setPermissionRequestHandler((_wc, _perm, callback) => callback(false));
  ses.setPermissionCheckHandler(() => false);
  ses.webRequest.onBeforeRequest((details, cb) =>
    cb({ cancel: !details.url.startsWith("vaultora://app/") }),
  );
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.webContents.on("will-attach-webview", (e) => e.preventDefault());
  win.webContents.on("render-process-gone", lock);
  win.setContentProtection(true);
  win.once("ready-to-show", () => win.show());
  win.on("closed", () => {
    win = null;
    lock();
  });
  win.loadURL(home);
}
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => {
    if (win?.isMinimized()) win.restore();
    win?.focus();
  });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    powerMonitor.on("suspend", lock);
    powerMonitor.on("lock-screen", lock);
    windowOpen();
  });
  app.on("window-all-closed", () => app.quit());
  app.on("before-quit", lock);
}
