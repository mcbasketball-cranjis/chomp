const { app, BrowserWindow, dialog, ipcMain, protocol, net, shell, session, nativeTheme, Menu, clipboard, nativeImage } = require('electron');
const {aboutLink,readAboutDocument}=require('./about.cjs');
const fs = require('node:fs/promises');
const { createDocumentImporter,retryFileOperation } = require('./document-import.cjs');
const documentImporter=createDocumentImporter();
const {documentSelection}=require('./document-selection.cjs');
const pendingDocuments=new Map();
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { randomUUID } = require('node:crypto');
const { createSidecar } = require('./metadata-sidecar.cjs');
const { editJpegExif } = require('./metadata-embedded.cjs');
const { createUpdateService } = require('./updater.cjs');
const {createMacGlass}=require('./mac-glass.cjs');
let macGlass=null,glassActive=false;
const {createFeedbackService}=require('./feedback.cjs');
const {defaults,loadOptions,validateOption}=require('./preferences.cjs');
const { supported, videoSupported, saveUnique } = require('./files.cjs');
const { VIDEO_LIMIT, processVideo } = require('./video.cjs');
const { bundledPaths, detectFFmpeg, transcodeFFmpeg, durationOf } = require('./ffmpeg.cjs');
const { scanFolder, prepareBatch, saveFolderImage, verifyFile, fingerprint, formatFor, contained } = require('./folders.cjs');
protocol.registerSchemesAsPrivileged([{ scheme: 'chomp', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }]);
let win;
let updates;
const inputs = new Map();
const roots = new Map();
let outputFolder = null;
let activeWrites = 0;
let activeBatch = null;
let preparing = false;
let cancelPreparation = false;
let lastPaths = [];
let videoEnginePromise = null;
async function videoEngine() {
  if (!videoEnginePromise) videoEnginePromise=(async()=>{
    const candidate=app.isPackaged ? bundledPaths(process.resourcesPath) : {
      executable:process.env.CHOMP_FFMPEG_BINARY || (process.platform==='win32'?'ffmpeg.exe':'ffmpeg'),
      probe:process.env.CHOMP_FFPROBE_BINARY || (process.platform==='win32'?'ffprobe.exe':'ffprobe')
    };
    return detectFFmpeg(candidate,{requireLGPL:app.isPackaged});
  })();
  return videoEnginePromise;
}
let activeVideoJob = null;
let themePreference = 'system';
let preferences = { ...defaults,updateChannel:'stable' };
let studioDirty=false;
const studioMenuCatalog=require('./studio-menu.json');const studioLayoutCommands=['focus','layers-toggle','tools-toggle','tabs-toggle','zoom-bar-toggle','shortcuts-toggle','compact-tools-toggle'];let studioMenuState={active:false};
function refreshStudioMenu(){if(process.platform!=='darwin')return;const items=Menu.getApplicationMenu();if(!items)return;for(const group of studioMenuCatalog)for(const [id,,requires] of group.items){const item=items.getMenuItemById('studio-'+id);if(item&&studioLayoutCommands.includes(id))item.checked=!!studioMenuState['checked-'+id];if(item)item.enabled=!!studioMenuState.active&&(!requires||!!studioMenuState[requires])&&(id!=='undo'||studioMenuState.undo)&&(id!=='redo'||studioMenuState.redo)&&(id!=='paste-layer'||studioMenuState.paste);}}
const preferencePath=()=>path.join(app.getPath('userData'),'preferences.json');
let preferenceWrites=Promise.resolve();
function persistPreferences(){
  const contents=JSON.stringify({...preferences,theme:themePreference});
  preferenceWrites=preferenceWrites.catch(()=>{}).then(()=>fs.writeFile(preferencePath(),contents));
  return preferenceWrites;
}
const themeState = () => ({ preference: themePreference, dark: nativeTheme.shouldUseDarkColors, platform: process.platform, glass:glassActive?'native':'opaque' });
function updateTheme() {
  if (!win || win.isDestroyed()) return;
  const dark = nativeTheme.shouldUseDarkColors;
  glassActive=macGlass?.apply(win)===true;if(!glassActive)macGlass?.setPanels(win,null);win.setBackgroundColor(glassActive?'#00000000':dark ? '#101e25' : '#f1f8f7');
  if (process.platform === 'win32') win.setTitleBarOverlay({ color: dark ? '#10242c' : '#e9f6f2', symbolColor: dark ? '#d8f6ed' : '#164e4d', height: 40 });
  win.webContents.send('theme-changed', themeState());
}
async function register(paths, metadataOnly=false,extractPdf=false) {
  const selection=documentSelection(paths,{metadataOnly,extractPdf});metadataOnly=selection.metadataOnly;
  if(documentImporter.busy)throw Error('Document import is active.');
  if (activeBatch || preparing) throw new Error('Finish the current batch first.');
  const result = [];
  let skipped = 0, ignored = 0;
  const addedRoots = [], warnings = [],pending=[],resolvedPending=[];
  function addEntry(entry, root) {
    const id = randomUUID();
    const input = Object.assign(entry, { rootId: root?.id, format: formatFor(entry.path), kind: entry.metadataOnly ? 'metadata' : entry.video ? 'video' : 'image' });
    inputs.set(id, input);
    result.push({ id, name: path.basename(entry.path), size: entry.snapshot.size, key: entry.documentKey||entry.path, relative: entry.relative, rootId: root?.id, format: input.format, kind: input.kind });
  }
  for (const file of paths) {
    try {
      const stat = await fs.lstat(file);
      if (stat.isSymbolicLink()) { skipped++; continue; }
      if (stat.isDirectory()) {
        const canonical = await fs.realpath(file);
        if ([...roots.values()].some(root => contained(root.path, canonical) || contained(canonical, root.path))) { warnings.push(`${path.basename(file)} overlaps a folder already in the queue. Clear the queue to select a different root.`); continue; }
        const root = await scanFolder(file);
        roots.set(root.id, root); addedRoots.push({ id: root.id, name: root.name, images: root.images, videos: root.videos });
        for (const entry of root.entries) if (entry.image || entry.video) addEntry(entry, root);
        skipped += root.skipped; ignored += root.ignored;
      } else if(!metadataOnly && stat.isFile() && /\.(eps|pdf|ai)$/i.test(file)){
        if(/\.pdf$/i.test(file)&&!selection.extractPdf){const canonical=await fs.realpath(file);if(stat.size>128*1024*1024){warnings.push(path.basename(file)+': PDF exceeds 128 MB.');continue;}let id=[...pendingDocuments].find(([,entry])=>entry===canonical)?.[0];if(!id){id=randomUUID();pendingDocuments.set(id,canonical);}pending.push({id,name:path.basename(file)});continue;}
        const canonical=await fs.realpath(file),outputs=await documentImporter.convert(canonical);
        for(const [id,value] of pendingDocuments)if(value===canonical){pendingDocuments.delete(id);resolvedPending.push(id);}
        for(const generated of outputs){
          const generatedPath=await fs.realpath(generated),info=await fs.lstat(generatedPath);
          addEntry({path:generatedPath,relative:path.basename(generatedPath),snapshot:fingerprint(info),video:false,documentKey:canonical+'::'+path.basename(generatedPath)});result.at(-1).documentSource=path.extname(file).toLowerCase().slice(1);if(/\.(pdf|ai)$/i.test(file)&&/-page-\d{3}\.(svg|png)$/i.test(generatedPath))result.at(-1).pageArtwork=true;
        }
        if(!outputs.length)warnings.push(path.basename(file)+': no visible page artwork or embedded pictures found.');
      } else if(metadataOnly && stat.isFile() && /\.(heic|heif)$/i.test(file) && stat.size<=64*1024*1024){
        addEntry({path:await fs.realpath(file),relative:path.basename(file),snapshot:fingerprint(stat),metadataOnly:true});
      } else if (stat.isFile() && ((supported.test(file) && stat.size <= 512 * 1024 * 1024) ||
        (videoSupported.test(file) && stat.size <= VIDEO_LIMIT))) {
        addEntry({ path: await fs.realpath(file), relative: path.basename(file), snapshot: fingerprint(stat), video: videoSupported.test(file) });
      } else ignored++;
    } catch (error) { warnings.push(`Could not add ${path.basename(file)}: ${error.message}`); }
  }
  return { files: result, skipped, ignored, roots: addedRoots, warnings,pending,resolvedPending,autoPdf:selection.onlyPdf,autoEps:selection.onlyEps };
}
function handle(name, fn) {
  ipcMain.handle(name, async (event, ...args) => {
    if (event.sender !== win.webContents || event.senderFrame !== win.webContents.mainFrame || !event.senderFrame.url.startsWith('chomp://app/')) throw new Error('Unauthorized request.');
    return fn(...args);
  });
}
app.whenReady().then(async () => {
  try { const saved = JSON.parse(await fs.readFile(path.join(app.getPath('userData'), 'preferences.json'), 'utf8')); if (['system', 'light', 'dark'].includes(saved.theme)) themePreference = saved.theme; Object.assign(preferences,loadOptions(saved)); preferences.updateChannel=saved.updateChannel==='beta'?'beta':'stable'; } catch {}
  nativeTheme.themeSource = themePreference;
  nativeTheme.on('updated', updateTheme);
  protocol.handle('chomp', request => {
    const url = new URL(request.url);
    if (url.host !== 'app') return new Response('', { status: 403 });
    const base = path.join(app.getAppPath(), 'dist');
    const file = path.resolve(base, '.' + decodeURIComponent(url.pathname));
    if (!file.startsWith(base + path.sep)) return new Response('', { status: 403 });
    return net.fetch(pathToFileURL(file).toString());
  });
  const localFontsAllowed=(wc,permission,url)=>permission==='local-fonts'&&wc===win?.webContents&&typeof url==='string'&&(url==='chomp://app'||url.startsWith('chomp://app/'));
  session.defaultSession.setPermissionRequestHandler((wc,permission,callback,details)=>callback(details?.isMainFrame===true&&localFontsAllowed(wc,permission,details.requestingUrl)));
  session.defaultSession.setPermissionCheckHandler((wc,permission,origin,details)=>details?.isMainFrame===true&&localFontsAllowed(wc,permission,details.requestingUrl||origin));
  updates = createUpdateService({
    send: state => {
      if (win && !win.isDestroyed() && !win.webContents.isDestroyed()) win.webContents.send('update-status', state);
    },
    initialChannel:preferences.updateChannel,
    canRestart: () => !studioDirty && !activeBatch && !preparing && !documentImporter.busy && activeWrites === 0
  });
  handle('get-update-state', () => updates.getState());
  handle('check-for-updates', () => updates.check());
  handle('download-update', () => updates.download());
  handle('install-update', () => updates.install());
  handle('download-split-products',ids=>updates.downloadSplit(ids));
  handle('open-split-product',id=>updates.openSplitProduct(id));
  handle('skip-split-update',()=>updates.skipSplit());
  handle('set-product-track',value=>updates.setProductTrack(value));
  handle('get-appearance', () => themeState());
  handle('get-brand-icon',async()=>{if(process.platform!=='darwin')return null;const filename=app.isPackaged?path.join(process.resourcesPath,'mac-brand','chompicon.png'):path.join(app.getAppPath(),'assets','chompicon.png');try{const image=nativeImage.createFromBuffer(await fs.readFile(filename));return image.isEmpty()?null:image.toDataURL();}catch{return null;}});
  handle('set-appearance', async theme => {
    if (!['system', 'light', 'dark'].includes(theme)) throw new Error('Invalid theme.');
    themePreference = theme; nativeTheme.themeSource = theme;
    await persistPreferences();
    updateTheme(); return themeState();
  });
  handle('about-document',key=>readAboutDocument(app.getAppPath(),process.resourcesPath||app.getAppPath(),key));
  handle('about-link',key=>shell.openExternal(aboutLink(key,app.getVersion())));
  handle('get-preferences',()=>({...preferences,theme:themePreference,version:app.getVersion()}));
  handle('set-update-channel',async value=>{const state=updates.setChannel(value);preferences.updateChannel=state.channel;await persistPreferences();return state;});
  const submitFeedback=createFeedbackService({info:{version:app.getVersion(),platform:process.platform,arch:process.arch}});
  handle('send-feedback',submitFeedback);
  handle('set-preference',async (key,value)=>{preferences[key]=validateOption(key,value);await persistPreferences();if(key==='autoUpdateChecks'){updates.dispose();if(value)updates.start();}return {...preferences,theme:themePreference,version:app.getVersion()};});
  handle('studio-dirty',value=>{studioDirty=value===true;});
  handle('studio-write-clipboard',payload=>{const text=payload?.text,png=payload?.png;if(typeof text!=='string'||text.length>2e6||typeof png!=='string'||png.length>64*1024*1024||!png.startsWith('data:image/png;base64,'))throw Error('Invalid Studio clipboard payload.');const bytes=Buffer.from(png.slice(22),'base64');if(bytes.length<24||!bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))||bytes.readUInt32BE(16)*bytes.readUInt32BE(20)>16e6)throw Error('Clipboard image exceeds Studio limits.');const image=nativeImage.createFromBuffer(bytes);if(image.isEmpty())throw Error('Invalid Studio clipboard image.');clipboard.write({text,image});});
  handle('studio-read-clipboard',()=>{for(const format of clipboard.availableFormats()){if(!/^(image\/svg\+xml|public\.svg-image|public\.svg|SVG)$/i.test(format))continue;const b=clipboard.readBuffer(format);if(b.length&&b.length<=2e6){const svg=b.toString('utf8');if(/<svg[\s>]/i.test(svg))return {svg};}}const plain=clipboard.readText();if(plain.length<=2e6&&/^\s*(?:<\?xml[^>]*>\s*)?<svg[\s>]/i.test(plain))return {svg:plain,text:plain};const image=clipboard.readImage();if(!image.isEmpty()){const {width,height}=image.getSize();if(width*height>16e6)throw Error('Clipboard image exceeds Studio limits.');const png=image.toPNG();if(png.length<=64*1024*1024)return {png:new Uint8Array(png),text:plain.length<=2e6?plain:''};}return null;});
  handle('studio-menu-state',value=>{studioMenuState=Object.fromEntries(['active','layer','unlocked','photo','vector','text','path','shape','group','range','clip','raster','selection','artwork','undo','redo','paste',...studioLayoutCommands.map(id=>'checked-'+id)].map(key=>[key,value?.[key]===true]));refreshStudioMenu();});
  handle('studio-glass-panels',payload=>{if(!glassActive||!payload){macGlass?.setPanels(win,null);return false;}return macGlass?.setPanels(win,payload)===true;});
  handle('studio-color-loupe',payload=>{if(!glassActive||!win?.isFocused()){macGlass?.setLoupe(win,null);return false;}return macGlass?.setLoupe(win,payload)===true;});
  handle('studio-save-project',async bytes=>{
    if(activeBatch||preparing||activeWrites)throw Error('Finish the current operation first.');
    if(!(bytes instanceof Uint8Array)||bytes.length>128*1024*1024||bytes.length<20)throw Error('Invalid project.');
    activeWrites++;
    try{const target=await dialog.showSaveDialog(win,{title:'Save editable Chomp project',defaultPath:'Artwork.chomp',filters:[{name:'Chomp Studio project',extensions:['chomp']}]});
      if(target.canceled||!target.filePath)return false;
      if(path.extname(target.filePath).toLowerCase()!=='.chomp')throw Error('Choose a .chomp filename.');
      await fs.writeFile(target.filePath,bytes,{flag:'wx'});return true;
    }finally{activeWrites--;}
  });
  handle('studio-save',async ({format,bytes}={})=>{
    if(activeBatch||preparing||activeWrites)throw Error('Finish the current operation first.');
    if(!(bytes instanceof Uint8Array)||bytes.length<8||bytes.length>128*1024*1024)throw Error('Invalid artwork export.');
    const b=Buffer.from(bytes),formats={png:['PNG image','png'],jpg:['JPEG image','jpg'],webp:['WebP image','webp'],ico:['Windows icon','ico'],svg:['SVG artwork','svg']};
    if(!Object.hasOwn(formats,format))throw Error('Unsupported export format.');
    const valid=format==='png'?b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):format==='jpg'?b[0]===255&&b[1]===216:format==='webp'?b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP':format==='ico'?b[0]===0&&b[1]===0&&b[2]===1&&b[3]===0&&b.readUInt16LE(4)>0: b.toString('utf8',0,64).startsWith('<svg ');
    if(!valid)throw Error('Artwork does not match the selected format.');
    activeWrites++;
    try{const [name,ext]=formats[format],target=await dialog.showSaveDialog(win,{title:'Export Chomp Studio artwork',defaultPath:'Artwork.'+ext,filters:[{name,extensions:[ext]}]});
    if(target.canceled||!target.filePath)return false;
    if(path.extname(target.filePath).toLowerCase()!=='.'+ext)throw Error('Choose a '+ext.toUpperCase()+' filename.');
    await fs.writeFile(target.filePath,bytes,{flag:'wx'});return true;}finally{activeWrites--;}
  });
  handle('pick-images', async (metadataOnly,extractPdf) => {
    const pick = await dialog.showOpenDialog(win, { title: 'Add media', properties: ['openFile', 'multiSelections'], filters: [{ name: 'Images and videos', extensions: ['jpg','jpeg','png','webp','avif',...(metadataOnly===true?['heic','heif']:[]),'svg',...(metadataOnly===true?[]:['ico','eps','pdf','ai']),'mp4','m4v','mov','mkv','webm','avi','mpg','mpeg','m2v','ts','mts','m2ts','3gp','3g2','ogv','flv','wmv','asf','vob','mxf','gif'] }] });
    return register(pick.canceled ? [] : pick.filePaths,metadataOnly===true,extractPdf===true);
  });
  handle('pick-folders', async () => {
    const pick = await dialog.showOpenDialog(win, { title: 'Add folders', properties: ['openDirectory', 'multiSelections'] });
    return register(pick.canceled ? [] : pick.filePaths);
  });
  handle('drop-images', (paths,metadataOnly,extractPdf) => {
    if (!Array.isArray(paths) || paths.length > 10000 || paths.some(p => typeof p !== 'string')) throw new Error('Invalid file list.');
    return register(paths,metadataOnly===true,extractPdf===true);
  });
  handle('extract-pending-pdfs',async ids=>{if(!Array.isArray(ids)||ids.length>10000||ids.some(id=>!pendingDocuments.has(id)))throw Error('Invalid PDF selection.');const paths=ids.map(id=>pendingDocuments.get(id));const result=await register(paths,false,true);return result;});
  handle('read-image', async id => {
    if (!inputs.has(id) || !['image','metadata'].includes(inputs.get(id).kind)) throw new Error('Please add this image again.');
    const entry = inputs.get(id);
    await retryFileOperation(()=>verifyFile(entry));
    const data = new Uint8Array(await retryFileOperation(()=>fs.readFile(entry.path)));
    await retryFileOperation(()=>verifyFile(entry)); entry.readSnapshot = { ...entry.snapshot };
    return data;
  });
  handle('open-metadata-sidecar',async id=>{
    if(activeBatch||preparing||activeWrites)throw Error('Finish the current operation first.');
    const entry=inputs.get(id);if(!entry||!['image','metadata'].includes(entry.kind))throw Error('Select an original image.');
    activeWrites++;try{
      await verifyFile(entry);
      const pick=await dialog.showOpenDialog(win,{title:'Import XMP sidecar',defaultPath:path.dirname(entry.path),properties:['openFile'],filters:[{name:'XMP metadata',extensions:['xmp']}]});
      if(pick.canceled||!pick.filePaths[0])return null;
      const filename=pick.filePaths[0],stat=await fs.lstat(filename);
      if(!stat.isFile()||stat.isSymbolicLink()||stat.size>1048576||path.extname(filename).toLowerCase()!=='.xmp')throw Error('Select a regular XMP file no larger than 1 MB.');
      const file=await fs.open(filename,'r');try{const current=await file.stat();if(!current.isFile()||current.size>1048576)throw Error('Invalid XMP file.');const buffer=Buffer.alloc(1048577);const {bytesRead}=await file.read(buffer,0,buffer.length,0);if(bytesRead>1048576)throw Error('XMP file is too large.');return buffer.subarray(0,bytesRead).toString('utf8');}finally{await file.close();}
    }finally{activeWrites--;}
  });
  handle('save-metadata-embedded',async ({id,fields}={})=>{
    if(activeBatch||preparing||activeWrites)throw Error('Finish the current operation first.');
    const entry=inputs.get(id);if(!entry||entry.kind!=='image'||! /\.(jpe?g)$/i.test(entry.path))throw Error('Select a JPEG original.');
    activeWrites++;try{
      const stat=await verifyFile(entry);if(stat.size>64*1024*1024)throw Error('Metadata editing limit: 64 MB.');
      const source=await fs.readFile(entry.path);await verifyFile(entry);const result=editJpegExif(source,fields);
      const target=await dialog.showSaveDialog(win,{title:'Save JPEG with edited EXIF',defaultPath:path.join(path.dirname(entry.path),path.basename(entry.path,path.extname(entry.path))+'-metadata.jpg'),filters:[{name:'JPEG image',extensions:['jpg','jpeg']}]});
      if(target.canceled||!target.filePath)return null;
      if(!/\.(jpe?g)$/i.test(target.filePath))throw Error('Choose a JPEG filename.');await verifyFile(entry);
      try{await fs.writeFile(target.filePath,result,{flag:'wx'});}catch(error){if(error.code==='EEXIST')throw Error('Choose a new filename. Originals are not overwritten.');throw error;}return {filename:path.basename(target.filePath)};
    }finally{activeWrites--;}
  });
  handle('save-metadata-sidecar', async ({id,fields}={}) => {
    if(activeBatch||preparing||activeWrites)throw Error('Finish the current operation first.');
    const entry=inputs.get(id);if(!entry||!['image','metadata'].includes(entry.kind)||! /\.(jpe?g|png|webp|avif|heic|heif)$/i.test(entry.path))throw Error('Select a supported original image.');
    const xml=createSidecar(fields);activeWrites++;
    try{await verifyFile(entry);const target=await dialog.showSaveDialog(win,{title:'Save XMP metadata sidecar',defaultPath:path.join(path.dirname(entry.path),path.basename(entry.path,path.extname(entry.path))+'.xmp'),filters:[{name:'XMP metadata',extensions:['xmp']}]});if(target.canceled||!target.filePath)return null;
    if(path.extname(target.filePath).toLowerCase()!=='.xmp')throw Error('Choose an .xmp filename.');await verifyFile(entry);
    try{await fs.writeFile(target.filePath,xml,{flag:'wx',encoding:'utf8'});}catch(error){if(error.code==='EEXIST')throw Error('A file already exists. Choose a different sidecar name.');throw error;}
    return {filename:path.basename(target.filePath)};}finally{activeWrites--;}
  });
  handle('forget-images', ids => {
    if (activeBatch || preparing) return;
    for (const id of ids) inputs.delete(id);
    // Removing the final image in a folder must also release its folder root,
    // otherwise importing that folder again incorrectly reports an overlap.
    const referenced = new Set([...inputs.values()].map(input => input.rootId).filter(Boolean));
    for (const id of roots.keys()) if (!referenced.has(id)) roots.delete(id);
  });
  handle('clear-inputs', async () => { if (activeBatch || preparing || documentImporter.busy) throw new Error('Finish the current batch first.'); inputs.clear(); roots.clear(); pendingDocuments.clear(); await documentImporter.clear(); });
  handle('begin-batch', async ({ ids, mode, maxBytes }) => {
    if (activeBatch || preparing) throw new Error('A batch is already running.');
    if (!Array.isArray(ids) || !ids.length || ids.some(id => !inputs.has(id)||inputs.get(id).kind==='metadata')) throw new Error('Invalid image selection.');
    const selected = new Set(ids.map(id => inputs.get(id).rootId).filter(Boolean));
    if (!['copy', 'images', 'replace', 'files'].includes(mode)) throw new Error('Invalid output mode.');
    if (maxBytes != null && (!Number.isInteger(maxBytes) || maxBytes < 1024 || maxBytes > 512 * 1024 * 1024)) throw new Error('Size limit must be between 1 KB and 512 MB.');
    if (mode === 'replace' && ids.some(id => !inputs.get(id).rootId || (inputs.get(id).kind === 'video'||inputs.get(id).format==='ico'))) throw new Error('In-place video and icon compression is disabled to protect the source. Use Duplicate folder or Media only.');
    if (mode !== 'replace' && !outputFolder) throw new Error('Choose an output folder first.');
    preparing = true; cancelPreparation = false;
    try {
      const selectedRoots = [...selected].map(id => roots.get(id));
      const plan = mode === 'files' ? { mode, destinations: new Map(), paths: [outputFolder] } : await prepareBatch(selectedRoots, outputFolder, mode, () => cancelPreparation);
      activeBatch = { ...plan, id: randomUUID(), ids: new Set(ids), maxBytes };
      lastPaths = plan.paths.length ? plan.paths : [outputFolder];
      return { id: activeBatch.id, paths: lastPaths };
    } finally { preparing = false; }
  });
  handle('stop-preparation', () => { cancelPreparation = true; });
  handle('end-batch', id => { if (activeBatch?.id === id) activeBatch = null; });
  handle('pick-output', async () => {
    if (activeWrites || activeBatch || preparing) throw new Error('Finish the current batch first.');
    const pick = await dialog.showOpenDialog(win, { title: 'Choose output folder', properties: ['openDirectory', 'createDirectory'] });
    if (!pick.canceled) outputFolder = pick.filePaths[0];
    return outputFolder;
  });
  handle('save-image', async ({ id, batchId, format, bytes }) => {
    if (!activeBatch || activeBatch.id !== batchId || !activeBatch.ids.has(id) || !inputs.has(id)) throw new Error('Invalid batch.');
    if (!(bytes instanceof Uint8Array) || bytes.length > 600 * 1024 * 1024) throw new Error('Invalid image data.');
    if (activeBatch.maxBytes && bytes.length > activeBatch.maxBytes) throw new Error('Image exceeds the selected size limit. Original was not replaced.');
    activeWrites++;
    try {
      const entry = inputs.get(id);
      if (entry.rootId && activeBatch.mode !== 'files') return await saveFolderImage(activeBatch, roots.get(entry.rootId), entry, format, bytes);
      await verifyFile(entry, entry.readSnapshot || entry.snapshot);
      return await saveUnique(outputFolder, path.basename(entry.path), format, bytes);
    }
    finally { activeWrites--; }
  });
  handle('get-video-engine', async () => {
    const engine=await videoEngine();
    return engine ? { available:true,version:engine.version,codecs:engine.codecs,formats:engine.formats,
      bundled:app.isPackaged } :
      {available:false,codecs:{},formats:[],message:'This build does not include a working video engine.'};
  });
  handle('compress-video', async ({ id, batchId, format, preset, codec }) => {
    if (!activeBatch || activeBatch.id !== batchId || !activeBatch.ids.has(id) ||
        !inputs.has(id) || inputs.get(id).kind !== 'video')
      throw new Error('Invalid video batch.');
    const engine=await videoEngine();
    if(!engine)throw new Error('Chomp could not start its bundled video engine.');
    if(activeVideoJob)throw new Error('Another video is already compressing.');
    if(activeBatch.mode==='replace')throw new Error('Videos cannot be replaced in place.');
    const entry=inputs.get(id),root=entry.rootId && roots.get(entry.rootId);
    let directory=outputFolder,copiedOriginal=null,copySnapshot=null;
    if(root && activeBatch.mode!=='files'){
      const destination=activeBatch.destinations.get(root.id);
      if(!destination)throw new Error('Video source folder is not in this batch.');
      directory=path.join(destination,path.dirname(entry.relative));
      await fs.mkdir(directory,{recursive:true});
      if(!contained(destination,await fs.realpath(directory)))throw new Error('Invalid output directory.');
      if(activeBatch.mode==='copy'){
        copiedOriginal=path.join(destination,entry.relative);
        copySnapshot=activeBatch.copySnapshots.get(copiedOriginal);
      }
    }
    activeWrites++;
    try{
      const duration=await durationOf(engine.probe,entry.path);
      return await processVideo({
        entry,directory,format,preset,codec,
        copiedOriginal,copySnapshot,verifySource:()=>verifyFile(entry),
        encodeVideo:(source,target,options,onProgress)=>
          transcodeFFmpeg({...engine,duration},source,target,options,onProgress),
        onJob:job=>{activeVideoJob=job;},
        onProgress:percent=>{
          if(win && !win.isDestroyed() && !win.webContents.isDestroyed())
            win.webContents.send('video-progress',{id,percent});
        }
      });
    }finally{activeVideoJob=null;activeWrites--;}
  });
  handle('stop-video',()=>{if(activeVideoJob)activeVideoJob.cancel();});
  handle('show-output', async () => { for (const folder of lastPaths.length ? lastPaths : [outputFolder].filter(Boolean)) { const error = await shell.openPath(folder); if (error) throw new Error(error); } });
  function createWindow() {
    const dark = nativeTheme.shouldUseDarkColors;
    macGlass=createMacGlass({app});glassActive=false;
    win = new BrowserWindow({ width: 1240, height: 940, minWidth: 960, minHeight: 720, backgroundColor: dark ? '#101e25' : '#f1f8f7', ...(macGlass.supported?{transparent:true}:{}), title: 'Chomp', ...(process.platform!=='darwin'?{icon:path.join(app.getAppPath(),'dist','icon.png')}:{}), titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'hidden', ...(process.platform !== 'darwin' ? { titleBarOverlay: { color: dark ? '#10242c' : '#e9f6f2', symbolColor: dark ? '#d8f6ed' : '#164e4d', height: 40 } } : {}), autoHideMenuBar: true, webPreferences: { preload: path.join(__dirname, 'preload.cjs'), nodeIntegration: false, contextIsolation: true, sandbox: true } });
    // Let macOS use the native Icon Composer asset in the packaged app.
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', event => event.preventDefault());
    win.on('close', event => { if (activeWrites || preparing || activeBatch || documentImporter.busy){event.preventDefault();return;} if(studioDirty&&dialog.showMessageBoxSync(win,{type:'warning',buttons:['Keep editing','Discard and quit'],defaultId:0,cancelId:0,message:'Your Studio project has unsaved editable changes.'})!==1)event.preventDefault();else studioDirty=false; });
    win.loadURL('chomp://app/index.html');
    win.webContents.once('did-finish-load', () => {if(macGlass.supported){win.setWindowButtonVisibility(true);updateTheme();}win.webContents.send('update-status', updates.getState());});
    win.on('focus',()=>{if(macGlass.supported)updateTheme();});win.on('blur',()=>macGlass?.setLoupe(win,null));win.on('resize',()=>macGlass?.setLoupe(win,null));
  }
  if(process.platform==='darwin'){
    const application={label:app.name,submenu:[{label:'About Chomp',click:()=>win?.webContents.send('open-settings','about')},{type:'separator'},{label:'Settings…',accelerator:'Cmd+,',click:()=>win?.webContents.send('open-settings','general')},{type:'separator'},{role:'hide'},{role:'hideOthers'},{role:'unhide'},{type:'separator'},{role:'quit'}]};
    const accelerators={'new':'Cmd+N','open':'Cmd+O','export':'Cmd+Shift+E','adjustments':'Cmd+Option+A','gradient-fill':'Cmd+Option+G','next-tab':'Ctrl+Tab','previous-tab':'Ctrl+Shift+Tab','transform-layer':'Cmd+Option+T','canvas-only':'Cmd+Shift+F'};
    const commandItem=([id,label])=>({id:'studio-'+id,label,enabled:false,...(studioLayoutCommands.includes(id)?{type:'checkbox',checked:false}:{}),...(accelerators[id]?{accelerator:accelerators[id]}:{}),click:()=>{if(win&&!win.isDestroyed())win.webContents.send('studio-command',id);}});
    const categories={View:[['Rulers & Guides',['toggle-rulers','toggle-guides','guide-horizontal','guide-vertical','lock-guides','clear-guides','snap-guides']],['Pixel Grid',['toggle-pixel-grid','snap-pixel-grid']]],Effects:[['Blur',['gaussian','box','motion','spin','zoom','lens','tilt','surface','median'].map(k=>'effect-'+k)],['Noise',['uniformNoise','gaussianNoise','colorNoise','saltPepper','speckle','grain','denoise'].map(k=>'effect-'+k)],['Distort',['bulge','pinch','twirl','ripple','bend'].map(k=>'effect-'+k)],['Detail & Light',['highPass','clarity','bloom','sharpen'].map(k=>'effect-'+k)]],Format:[['Transform',['transform-layer','perspective-warp','mesh-warp','liquify','reset-liquify','reset-warp','rotate','flipx','flipy']],['Text',['edit-text','text-auto-width','text-fixed-width','text-track-circle','text-track-arc','text-track-wave','text-track-custom','text-straight','text-outline']],['Combine Shapes',['boolean-union','boolean-subtract','boolean-intersect','boolean-xor']],['Layer Styles',['layer-style','reset-style']]]};
    const studioMenus=studioMenuCatalog.map(group=>{const cats=categories[group.label]||[],used=new Set(cats.flatMap(([,ids])=>ids));return {label:group.label,submenu:[...(group.label==='Edit'?[{role:'cut'},{role:'copy'},{role:'paste'},{role:'selectAll'},{type:'separator'}]:[]),...group.items.filter(([id])=>!used.has(id)).map(commandItem),...cats.map(([label,ids])=>({label,submenu:group.items.filter(([id])=>ids.includes(id)).map(commandItem)}))]};});

    const appearance={label:'Appearance',submenu:['system','light','dark'].map(theme=>({label:theme[0].toUpperCase()+theme.slice(1),type:'radio',checked:themePreference===theme,click:async()=>{themePreference=theme;nativeTheme.themeSource=theme;await persistPreferences();updateTheme();}}))};
    Menu.setApplicationMenu(Menu.buildFromTemplate([application,...studioMenus,appearance,{role:'windowMenu'}]));refreshStudioMenu();
  }else Menu.setApplicationMenu(null);
  createWindow();
  if(preferences.autoUpdateChecks)updates.start();
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
});
app.on('before-quit', () => {updates?.dispose();documentImporter.dispose();});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
