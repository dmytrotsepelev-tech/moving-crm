const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("tt", {
  signin: (email, password) => ipcRenderer.invoke("signin", { email, password }),
  toggle: () => ipcRenderer.invoke("toggle"),
  ack: () => ipcRenderer.invoke("ack"),
  hit: (on) => ipcRenderer.invoke("hit", on),
  open: (on) => ipcRenderer.invoke("open", on),
  drag: (on) => ipcRenderer.invoke("drag", on),
  dragmove: () => ipcRenderer.invoke("dragmove"),
  away: (a) => ipcRenderer.invoke("away", a),
  project: (p) => ipcRenderer.invoke("project", p),
  view: () => ipcRenderer.invoke("view"),
  hide: () => ipcRenderer.invoke("hide"),
  signout: () => ipcRenderer.invoke("signout"),
  onState: (f) => ipcRenderer.on("state", (_e, s) => f(s)),
});
