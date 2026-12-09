const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('chompAgent',{next:()=>ipcRenderer.invoke('agent-next'),complete:result=>ipcRenderer.invoke('agent-complete',result)});
