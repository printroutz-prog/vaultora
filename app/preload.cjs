const { contextBridge, ipcRenderer } = require("electron");
async function invoke(channel, ...args) {
  const result = await ipcRenderer.invoke(channel, ...args);
  if (!result.ok) throw new Error(result.error);
  return result.value;
}
contextBridge.exposeInMainWorld("vaultora", {
  status: () => invoke("status"),
  configurePin: (pass, pin) => invoke("configure-pin", pass, pin),
  openPin: (pin) => invoke("open-pin", pin),
  open: (mode, pass) => invoke("open", mode, pass),
  lock: () => invoke("lock"),
  list: () => invoke("list"),
  detail: (id) => invoke("detail", id),
  reveal: (id) => invoke("reveal", id),
  change: (action, input) => invoke("change", action, input),
  generate: (options) => invoke("generate", options),
  copy: (id, field) => invoke("copy", id, field),
  backup: () => invoke("backup"),
  activity: () => ipcRenderer.send("activity"),
  onLock: (fn) => ipcRenderer.on("locked", (_event, state) => fn(state)),
});
