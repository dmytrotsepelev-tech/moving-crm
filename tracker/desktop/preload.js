const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("tt", {
  signin: (email, password) => ipcRenderer.invoke("signin", { email, password }),
  toggle: () => ipcRenderer.invoke("toggle"),
  project: (p) => ipcRenderer.invoke("project", p),
  view: () => ipcRenderer.invoke("view"),
  hide: () => ipcRenderer.invoke("hide"),
  signout: () => ipcRenderer.invoke("signout"),
  onState: (f) => ipcRenderer.on("state", (_e, s) => f(s)),
});
