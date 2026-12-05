"use strict";
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { promisify } = require("node:util");
const derive = promisify(crypto.scrypt);
const MAGIC = Buffer.from("VAULTORA\x01");
const EXTENDED = Buffer.from("VAULTORA\x02");
const KINDS = ["Login", "Gaming account", "Secure note", "Recovery codes"];
const LIMIT = 16 * 1024 * 1024;
const COLORS = ["mint", "blue", "lilac", "amber", "rose", "aqua"];
const textLimits = {
  title: 160,
  username: 1024,
  password: 4096,
  website: 2048,
  notes: 8192,
};
const gameChoices = {
  platform: ["PC", "PlayStation", "Xbox", "Switch", "Mobile", "Other"],
  health: ["Needs review", "Healthy", "Attention needed"],
  pwStatus: ["Unchecked", "Valid", "Needs update"],
  status: ["Available", "Claimed", "Archived"],
};
function gameFields(raw) {
  if (!raw) return null;
  const game = {};
  for (const [k, choices] of Object.entries(gameChoices)) {
    if (!choices.includes(raw[k])) fail("Choose a valid account setting.");
    game[k] = raw[k];
  }
  for (const k of ["skins", "vbucks"]) {
    if (!Number.isSafeInteger(raw[k]) || raw[k] < 0 || raw[k] > 999999999)
      fail("Enter a valid count.");
    game[k] = raw[k];
  }
  game.rare = checkText(raw.rare, 2048);
  return game;
}
function record(item, message) {
  item.updated = Date.now();
  item.history = [
    { time: item.updated, message },
    ...(item.history || []),
  ].slice(0, 100);
}

function fail(message) {
  throw new Error(message);
}
function checkText(value, max, required = false) {
  if (
    typeof value !== "string" ||
    value.length > max ||
    (required && !value.trim())
  )
    fail("Check the required fields and their lengths.");
  return value;
}
function readFile(file) {
  if (fs.statSync(file).size > LIMIT)
    fail("This file exceeds the vault size limit.");
  return fs.readFileSync(file);
}
function persist(file, bytes, create = false) {
  if (bytes.length > LIMIT) fail("Your vault has reached its size limit.");
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const tmp = file + "." + crypto.randomUUID() + ".tmp";
  try {
    const fd = fs.openSync(tmp, "wx", 0o600);
    try {
      fs.writeFileSync(fd, bytes);
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    if (create) fs.linkSync(tmp, file);
    else fs.renameSync(tmp, file);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}
function encode(state, key, salt, magic = MAGIC) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(magic);
  const raw = Buffer.from(JSON.stringify(state));
  try {
    const data = Buffer.concat([cipher.update(raw), cipher.final()]);
    return Buffer.concat([magic, salt, iv, cipher.getAuthTag(), data]);
  } finally {
    raw.fill(0);
  }
}
function deriveKey(secret, salt) {
  return derive(secret, salt, 32, {
    N: 131072,
    r: 8,
    p: 1,
    maxmem: 256 * 1024 * 1024,
  });
}
function fileSalt(bytes) {
  if (
    bytes.length <= MAGIC.length + 44 ||
    ![MAGIC, EXTENDED].some((magic) =>
      bytes.subarray(0, magic.length).equals(magic),
    )
  )
    fail("This is not a supported Vaultora vault file.");
  return bytes.subarray(MAGIC.length, MAGIC.length + 16);
}
function decode(
  bytes,
  key,
  message = "Could not unlock. Check your passphrase and vault file.",
) {
  const offset = MAGIC.length;
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    key,
    bytes.subarray(offset + 16, offset + 28),
  );
  decipher.setAAD(bytes.subarray(0, offset));
  decipher.setAuthTag(bytes.subarray(offset + 28, offset + 44));
  const chunk = decipher.update(bytes.subarray(offset + 44));
  try {
    decipher.final();
    return JSON.parse(chunk.toString("utf8"));
  } catch {
    fail(message);
  } finally {
    chunk.fill(0);
  }
}
const kindOf = (item) => item.kind || (item.game ? "Gaming account" : "Login");
const isLogin = (kind) => kind === "Login" || kind === "Gaming account";
function entryFields(raw) {
  const kind = kindOf(raw);
  if (!KINDS.includes(kind)) fail("Choose a valid entry type.");
  const login = isLogin(kind);
  const fields = { kind };
  for (const [field, max] of Object.entries(textLimits)) {
    fields[field] = checkText(
      raw[field] ?? "",
      max,
      field === "title" || (field === "password" && login),
    );
  }
  fields.title = fields.title.trim();
  fields.game = kind === "Gaming account" ? gameFields(raw.game) : null;
  if (kind === "Gaming account" && !fields.game)
    fail("Fill in the gaming account details.");
  if (!login)
    fields.password = fields.username = fields.website = fields.notes = "";
  fields.secret = checkText(login ? "" : (raw.secret ?? ""), 8192, !login);
  const tags = raw.tags ?? [];
  if (!Array.isArray(tags) || tags.length > 12) fail("Use up to 12 tags.");
  const uniqueTags = new Map();
  for (const tag of tags) {
    const name = checkText(tag, 32, true).trim();
    if (!uniqueTags.has(name.toLowerCase()))
      uniqueTags.set(name.toLowerCase(), name);
  }
  fields.tags = [...uniqueTags.values()];
  const custom = raw.custom ?? [];
  if (!Array.isArray(custom) || custom.length > 12)
    fail("Use up to 12 custom fields.");
  fields.custom = custom.map((field) => {
    if (!field || typeof field.hidden !== "boolean")
      fail("Choose a valid custom field type.");
    return {
      name: checkText(field.name, 64, true).trim(),
      value: checkText(field.value, 2048),
      hidden: field.hidden,
    };
  });
  return fields;
}
function validate(state) {
  if (
    !state ||
    !Array.isArray(state.vaults) ||
    !state.vaults.length ||
    !Array.isArray(state.items)
  )
    fail("Invalid vault file.");
  const ids = new Set();
  function unique(id) {
    if (typeof id !== "string" || !/^[a-f0-9-]{36}$/.test(id) || ids.has(id))
      fail("Invalid vault file.");
    ids.add(id);
  }
  for (const v of state.vaults) {
    unique(v.id);
    checkText(v.name, 48, true);
    if (!COLORS.includes(v.color)) fail("Invalid vault color.");
  }
  const vaultIds = new Set(ids);
  for (const item of state.items) {
    unique(item.id);
    if (
      !vaultIds.has(item.vaultId) ||
      typeof item.favorite !== "boolean" ||
      !Number.isSafeInteger(item.updated)
    )
      fail("Invalid login.");
    gameFields(item.game);
    if (
      item.history &&
      (!Array.isArray(item.history) ||
        item.history.length > 100 ||
        item.history.some(
          (e) =>
            !Number.isSafeInteger(e.time) ||
            typeof e.message !== "string" ||
            e.message.length > 160,
        ))
    )
      fail("Invalid account history.");
    entryFields(item);
  }
}
function passwordFrom(options = {}) {
  const length = Number(options.length ?? 24);
  if (!Number.isInteger(length) || length < 12 || length > 96)
    fail("Choose 12 to 96 characters.");
  const groups = [
    "abcdefghijkmnopqrstuvwxyz",
    "ABCDEFGHJKLMNPQRSTUVWXYZ",
    "23456789",
  ];
  if (options.symbols !== false) groups.push("!@#$%&*+-=?_");
  const pick = (chars) => chars[crypto.randomInt(chars.length)];
  const chars = groups.map(pick);
  while (chars.length < length) chars.push(pick(groups.join("")));
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}
class Vault {
  constructor(file) {
    this.file = file;
    this.epoch = 0;
    this.busy = false;
  }
  get exists() {
    return fs.existsSync(this.file);
  }
  lock() {
    this.epoch++;
    this.key?.fill(0);
    this.key = this.state = this.salt = null;
  }
  requireOpen() {
    if (!this.key) fail("Your vault is locked.");
  }
  async open(pass, mode = "unlock", source) {
    if (this.key || this.busy)
      fail("A vault operation is already in progress.");
    checkText(pass, 1024, true);
    const creating = mode === "create";
    if (creating && pass.length < 14)
      fail("Use at least 14 characters for your master passphrase.");
    if (mode !== "unlock" && this.exists)
      fail("A vault already exists on this device.");
    const epoch = this.epoch;
    this.busy = true;
    let key;
    try {
      const bytes = creating ? null : readFile(source || this.file);
      const salt = bytes ? fileSalt(bytes) : crypto.randomBytes(16);
      key = await deriveKey(pass, salt);
      if (epoch !== this.epoch) fail("Unlock cancelled.");
      let state;
      if (bytes) {
        state = decode(bytes, key);
        validate(state);
      } else {
        state = {
          vaults: [
            { id: crypto.randomUUID(), name: "Personal", color: "mint" },
          ],
          items: [],
        };
      }
      if (mode !== "unlock")
        persist(this.file, bytes || encode(state, key, salt), true);
      this.format = bytes?.subarray(0, MAGIC.length).equals(EXTENDED)
        ? EXTENDED
        : MAGIC;
      this.state = state;
      this.key = key;
      this.salt = salt;
      key = null;
      return this.list();
    } finally {
      key?.fill(0);
      this.busy = false;
    }
  }
  openWithDeviceKey(key, expectedSalt) {
    if (this.key || this.busy)
      fail("A vault operation is already in progress.");
    const bytes = readFile(this.file);
    const salt = fileSalt(bytes);
    if (salt.toString("hex") !== expectedSalt)
      fail(
        "This PIN belongs to a different vault. Use your master passphrase.",
      );
    const state = decode(bytes, key);
    validate(state);
    this.format = bytes.subarray(0, MAGIC.length).equals(EXTENDED)
      ? EXTENDED
      : MAGIC;
    this.key = Buffer.from(key);
    this.salt = salt;
    this.state = state;
    return this.list();
  }
  list() {
    this.requireOpen();
    const counts = new Map();
    for (const item of this.state.items)
      if (isLogin(kindOf(item)))
        counts.set(item.password, (counts.get(item.password) || 0) + 1);
    return {
      vaults: this.state.vaults.map((v) => ({ ...v })),
      items: this.state.items.map(
        ({
          id,
          vaultId,
          title,
          username,
          favorite,
          website,
          updated,
          game,
          password,
          tags,
          kind,
        }) => ({
          id,
          vaultId,
          title,
          username,
          favorite,
          website,
          updated,
          gaming: Boolean(game),
          kind: kindOf({ kind, game }),
          tags: tags || [],
          platform: game?.platform,
          status: game?.status,
          health: game?.health,
          pwStatus: game?.pwStatus,
          short: Boolean(password) && [...password].length < 12,
          reused: Boolean(password) && counts.get(password) > 1,
        }),
      ),
    };
  }
  item(id) {
    this.requireOpen();
    const item = this.state.items.find((i) => i.id === id);
    if (!item) fail("This login no longer exists.");
    return { ...item };
  }
  change(action, input = {}) {
    this.requireOpen();
    const state = structuredClone(this.state);
    const item = state.items.find((i) => i.id === input.id);
    const vault = state.vaults.find((v) => v.id === input.id);
    if (action === "saveVault") {
      const name = checkText(input.name, 48, true).trim();
      if (input.id && !vault) fail("This vault no longer exists.");
      if (!COLORS.includes(input.color)) fail("Choose a vault color.");
      if (
        state.vaults.some(
          (v) =>
            v.id !== input.id && v.name.toLowerCase() === name.toLowerCase(),
        )
      )
        fail("A vault with this name already exists.");
      if (vault) Object.assign(vault, { name, color: input.color });
      else
        state.vaults.push({
          id: crypto.randomUUID(),
          name,
          color: input.color,
        });
    } else if (action === "deleteVault") {
      if (
        !vault ||
        state.vaults.length < 2 ||
        state.items.some((i) => i.vaultId === vault.id)
      )
        fail("Only empty vaults can be removed. Keep at least one vault.");
      state.vaults = state.vaults.filter((v) => v !== vault);
    } else if (action === "saveItem") {
      if (input.id && !item) fail("This login no longer exists.");
      if (!state.vaults.some((v) => v.id === input.vaultId))
        fail("Choose an existing vault.");
      const entry = {
        id: item?.id || crypto.randomUUID(),
        vaultId: input.vaultId,
        updated: Date.now(),
        favorite: item?.favorite || false,
      };
      Object.assign(entry, entryFields(input));
      entry.history = item?.history || [];
      record(
        entry,
        !item
          ? "Account created"
          : entry.password !== item.password
            ? "Password updated"
            : entry.vaultId !== item.vaultId
              ? "Account moved to another vault"
              : "Account details updated",
      );
      if (item) Object.assign(item, entry);
      else state.items.push(entry);
    } else if (action === "claim" && item?.game) {
      if (item.game.status === "Archived")
        fail("Edit this archived account to make it available.");
      item.game.status =
        item.game.status === "Claimed" ? "Available" : "Claimed";
      record(
        item,
        item.game.status === "Claimed" ? "Account claimed" : "Account released",
      );
    } else if (action === "password" && item && isLogin(kindOf(item))) {
      item.password = checkText(input.password, 4096, true);
      if (item.game) item.game.pwStatus = "Unchecked";
      record(item, "Password updated");
    } else if (action === "favorite" && item) item.favorite = !item.favorite;
    else if (action === "deleteItem" && item)
      state.items = state.items.filter((i) => i !== item);
    else fail("This action is unavailable.");
    return this.saveState(state);
  }
  saveState(state) {
    const extended = state.items.some(
      (item) =>
        !isLogin(kindOf(item)) || item.tags?.length || item.custom?.length,
    );
    const magic = extended || this.format === EXTENDED ? EXTENDED : MAGIC;
    persist(this.file, encode(state, this.key, this.salt, magic));
    this.format = magic;
    this.state = state;
    return this.list();
  }
  importLogins(rows, vaultId) {
    this.requireOpen();
    if (!this.state.vaults.some((v) => v.id === vaultId))
      fail("Choose an existing vault.");
    const imports = rows.map((row) => ({
      ...entryFields({ ...row, kind: "Login" }),
      id: crypto.randomUUID(),
      vaultId,
      favorite: false,
    }));
    for (const item of imports) record(item, "Account imported");
    return this.saveState({
      ...this.state,
      items: [...this.state.items, ...imports],
    });
  }
  backup(file) {
    this.requireOpen();
    if (
      path.resolve(file).toLowerCase() === path.resolve(this.file).toLowerCase()
    )
      fail("Choose a separate backup file.");
    persist(file, readFile(this.file));
  }
}
module.exports = {
  Vault,
  passwordFrom,
  deriveKey,
  encode,
  decode,
  fileSalt,
  persist,
  textLimits,
  kindOf,
};
