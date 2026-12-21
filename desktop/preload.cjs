const { contextBridge, ipcRenderer } = require("electron");

function listen(channel, callback) {
  const handler = (_event, value) => callback(value);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}

contextBridge.exposeInMainWorld("dodo", {
  action: (type, value) => ipcRenderer.invoke("dodo:action", type, value),
  onState: (callback) => listen("dodo:state", callback),
  onOverlay: (callback) => listen("dodo:overlay", callback),
  onPointer: (callback) => listen("dodo:pointer", callback),
  reportHitbox: (boxes) => ipcRenderer.send("dodo:hitbox", boxes),
});
