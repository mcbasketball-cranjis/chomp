const { contextBridge, ipcRenderer, webUtils } = require('electron');
contextBridge.exposeInMainWorld('desktop', {
  getBrandIcon:()=>ipcRenderer.invoke('get-brand-icon'),
  getUpdateState: () => ipcRenderer.invoke('get-update-state'),
  checkForUpdates: () => ipcRenderer.invoke('check-for-updates'),
  downloadUpdate: () => ipcRenderer.invoke('download-update'),
  installUpdate: () => ipcRenderer.invoke('install-update'),
  downloadSplitProducts:ids=>ipcRenderer.invoke('download-split-products',ids),
  openSplitProduct:id=>ipcRenderer.invoke('open-split-product',id),
  skipSplitUpdate:()=>ipcRenderer.invoke('skip-split-update'),
  setProductTrack:value=>ipcRenderer.invoke('set-product-track',value),
  onUpdateStatus: callback => {
    const listener = (_event, state) => callback(state);
    ipcRenderer.on('update-status', listener);
    return () => ipcRenderer.removeListener('update-status', listener);
  },
  setUpdateChannel:value=>ipcRenderer.invoke('set-update-channel',value),
  aboutDocument:key=>ipcRenderer.invoke('about-document',key),
  aboutLink:key=>ipcRenderer.invoke('about-link',key),
  getPreferences:()=>ipcRenderer.invoke('get-preferences'),
  setPreference:(key,value)=>ipcRenderer.invoke('set-preference',key,value),
  sendFeedback:payload=>ipcRenderer.invoke('send-feedback',payload),
  studioSave:bytes=>ipcRenderer.invoke('studio-save',bytes),
  studioSaveProject:bytes=>ipcRenderer.invoke('studio-save-project',bytes),
  studioDirty:value=>ipcRenderer.invoke('studio-dirty',value),
  studioReadClipboard:()=>ipcRenderer.invoke('studio-read-clipboard'),
  studioWriteClipboard:payload=>ipcRenderer.invoke('studio-write-clipboard',payload),
  studioMenuState:value=>ipcRenderer.invoke('studio-menu-state',value),
  onStudioCommand:callback=>{const listener=(_event,id)=>callback(id);ipcRenderer.on('studio-command',listener);return()=>ipcRenderer.removeListener('studio-command',listener);},
  setColorLoupe:payload=>ipcRenderer.invoke('studio-color-loupe',payload),
  setGlassPanels:payload=>ipcRenderer.invoke('studio-glass-panels',payload),
  onOpenSettings:callback=>{const listener=(_event,section)=>callback(section==='about'?'about':'general');ipcRenderer.on('open-settings',listener);return()=>ipcRenderer.removeListener('open-settings',listener);},
  getAppearance: () => ipcRenderer.invoke('get-appearance'),
  setAppearance: theme => ipcRenderer.invoke('set-appearance', theme),
  onAppearance: callback => { const listener = (_event, state) => callback(state); ipcRenderer.on('theme-changed', listener); return () => ipcRenderer.removeListener('theme-changed', listener); },
  pickImages: (metadataOnly,extractPdf) => ipcRenderer.invoke('pick-images',metadataOnly===true,extractPdf===true),
  pickFolders: () => ipcRenderer.invoke('pick-folders'),
  dropImages: (files,metadataOnly,extractPdf) => ipcRenderer.invoke('drop-images', files.map(file => webUtils.getPathForFile(file)),metadataOnly===true,extractPdf===true),
  extractPendingPdfs:ids=>ipcRenderer.invoke('extract-pending-pdfs',ids),
  readImage: id => ipcRenderer.invoke('read-image', id),
  openMetadataSidecar: id => ipcRenderer.invoke('open-metadata-sidecar',id),
  saveMetadataEmbedded: payload => ipcRenderer.invoke('save-metadata-embedded',payload),
  saveMetadataSidecar: payload => ipcRenderer.invoke('save-metadata-sidecar',payload),
  forgetImages: ids => ipcRenderer.invoke('forget-images', ids),
  clearInputs: () => ipcRenderer.invoke('clear-inputs'),
  beginBatch: options => ipcRenderer.invoke('begin-batch', options),
  endBatch: id => ipcRenderer.invoke('end-batch', id),
  stopPreparation: () => ipcRenderer.invoke('stop-preparation'),
  pickOutput: () => ipcRenderer.invoke('pick-output'),
  saveImage: payload => ipcRenderer.invoke('save-image', payload),
  getVideoEngine: () => ipcRenderer.invoke('get-video-engine'),
  compressVideo: payload => ipcRenderer.invoke('compress-video', payload),
  stopVideo: () => ipcRenderer.invoke('stop-video'),
  onVideoProgress: callback => {
    const listener = (_event, state) => callback(state);
    ipcRenderer.on('video-progress', listener);
    return () => ipcRenderer.removeListener('video-progress', listener);
  },
  showOutput: () => ipcRenderer.invoke('show-output')
});
