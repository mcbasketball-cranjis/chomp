const { app, BrowserWindow, dialog, ipcMain, protocol, net, shell, session, nativeTheme, Menu, clipboard, ClipboardItem, nativeImage } = require('electron');
const {aboutLink,readAboutDocument}=require('./about.cjs');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
// Alpha installs cannot discover or replace the unified 2.x application.
function createUpdateService(){
 const state={version:app.getVersion(),status:'unavailable',channel:'stable',availableVersion:null,products:[]};
 return {getState:()=>({...state}),check:async()=>({...state}),download:async()=>({...state}),install:async()=>({...state}),downloadSplit:async()=>({...state}),openSplitProduct:async()=>({...state}),skipSplit:async()=>({...state}),setProductTrack:()=>({...state}),setChannel:()=>({...state}),start(){},dispose(){}};
}
app.setName('Chomp Convert');
app.setPath('userData',process.env.CHOMP_TEST_PROFILE||path.join(app.getPath('appData'),'Chomp Convert 3'));
const {createMacGlass}=require('./mac-glass.cjs');
let macGlass=null,glassActive=false,materialLifecycle=null,lastBackground=null;
const {createWindowMaterialLifecycle}=require('./window-material-lifecycle.cjs');
const traceStartup=message=>{if(process.env.CHOMP_STARTUP_DIAGNOSTICS==='1')console.error('[Chomp startup]',message);};
const {createFeedbackService}=require('./feedback.cjs');
const {defaults,loadOptions,validateOption}=require('./preferences.cjs');
protocol.registerSchemesAsPrivileged([{ scheme: 'chomp', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }]);
let win;
let updates;
const {createMediaService}=require('./media-service.cjs');
const operations={writes:0};
const media=createMediaService({app,dialog,shell,getWindow:()=>win,operations});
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
  if(process.platform==='darwin'){materialLifecycle?.request();return;}
  applyWindowMaterial();
}
function applyWindowMaterial(){
  if(!win||win.isDestroyed())return;
  const dark=nativeTheme.shouldUseDarkColors;
  traceStartup('material begin');
  glassActive=macGlass?.apply(win)===true;
  traceStartup('native material returned '+glassActive);
  if(!glassActive)macGlass?.setPanels(win,null);
  const background=glassActive?'#00000000':dark?'#101e25':'#f1f8f7';
  if(lastBackground!==background){win.setBackgroundColor(background);lastBackground=background;}
  traceStartup('background ready');
  if (process.platform === 'win32') win.setTitleBarOverlay({ color: dark ? '#10242c' : '#e9f6f2', symbolColor: dark ? '#d8f6ed' : '#164e4d', height: 40 });
  win.webContents.send('theme-changed', themeState());
}
function handle(name, fn) {
  ipcMain.handle(name, async (event, ...args) => {
    if (event.sender !== win.webContents || event.senderFrame !== win.webContents.mainFrame || !event.senderFrame.url.startsWith('chomp://app/')) throw new Error('Unauthorized request.');
    return fn(...args);
  });
}
function registerLocalProtocol(){
 const base=path.join(__dirname,'..','dist'),mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.wasm':'application/wasm','.png':'image/png','.svg':'image/svg+xml','.ico':'image/x-icon','.webp':'image/webp','.jpg':'image/jpeg','.woff2':'font/woff2','.woff':'font/woff'};
 protocol.handle('chomp',async request=>{try{const url=new URL(request.url);if(url.host!=='app'||!['GET','HEAD'].includes(request.method))return new Response('',{status:403});const file=path.resolve(base,'.'+decodeURIComponent(url.pathname));if(!file.startsWith(base+path.sep))return new Response('',{status:403});const bytes=await fs.readFile(file);return new Response(request.method==='HEAD'?null:new Uint8Array(bytes),{headers:{'Content-Type':mime[path.extname(file).toLowerCase()]||'application/octet-stream','X-Content-Type-Options':'nosniff'}});}catch(e){console.error('Renderer resource:',e.code||e.message);return new Response('',{status:404});}});
}
const agentIndex=process.argv.indexOf('--chomp-agent');
if(agentIndex>=0){
  const {mkdtempSync,rmSync}=require('node:fs'),os=require('node:os');
  const isolatedProfile=mkdtempSync(path.join(os.tmpdir(),'chomp-agent-profile-'));
  app.setPath('userData',isolatedProfile);
  app.setPath('sessionData',isolatedProfile);
  process.on('exit',()=>{try{rmSync(isolatedProfile,{recursive:true,force:true});}catch{}});
  app.whenReady().then(async()=>{
    registerLocalProtocol();
    session.defaultSession.setPermissionRequestHandler((_wc,_permission,callback)=>callback(false));
    session.defaultSession.setPermissionCheckHandler(()=>false);
    if(process.platform==='darwin')app.dock?.hide();
    try{const code=await require('./agent-runner.cjs').runAgent(process.argv[agentIndex+1],process.argv[agentIndex+2]);app.exit(code);}
    catch(error){console.error('Chomp agent:',error.message);app.exit(1);}
  }).catch(error=>{console.error(error.message);app.exit(1);});
}else app.whenReady().then(async () => {
  try { const saved = JSON.parse(await fs.readFile(path.join(app.getPath('userData'), 'preferences.json'), 'utf8')); if (['system', 'light', 'dark'].includes(saved.theme)) themePreference = saved.theme; Object.assign(preferences,loadOptions(saved)); preferences.updateChannel=saved.updateChannel==='beta'?'beta':'stable'; } catch {}
  nativeTheme.themeSource = themePreference;
  nativeTheme.on('updated', updateTheme);
  registerLocalProtocol();
  const localFontsAllowed=(wc,permission,url)=>permission==='local-fonts'&&wc===win?.webContents&&typeof url==='string'&&(url==='chomp://app'||url.startsWith('chomp://app/'));
  session.defaultSession.setPermissionRequestHandler((wc,permission,callback,details)=>callback(details?.isMainFrame===true&&localFontsAllowed(wc,permission,details.requestingUrl)));
  session.defaultSession.setPermissionCheckHandler((wc,permission,origin,details)=>details?.isMainFrame===true&&localFontsAllowed(wc,permission,details.requestingUrl||origin));
  updates = createUpdateService({
    send: state => {
      if (win && !win.isDestroyed() && !win.webContents.isDestroyed()) win.webContents.send('update-status', state);
    },
    initialChannel:preferences.updateChannel,
    canRestart: () => !studioDirty && !media.busy && operations.writes === 0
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
  handle('get-brand-icon',async()=>{if(process.platform!=='darwin')return null;if(app.isPackaged){try{const icon=await app.getFileIcon(path.resolve(process.execPath,'../../..'),{size:'large'});if(!icon.isEmpty())return icon.toDataURL();}catch{}}const filename=app.isPackaged?path.join(process.resourcesPath,'mac-brand','chompicon.png'):path.join(app.getAppPath(),'assets','icon-source.png');try{const image=nativeImage.createFromBuffer(await fs.readFile(filename));return image.isEmpty()?null:image.toDataURL();}catch{return null;}});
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
  handle('studio-menu-state',value=>{studioMenuState=Object.fromEntries(['active','layer','unlocked','photo','vector','text','path','shape','group','range','clip','raster','selection','artwork','undo','redo','paste',...studioLayoutCommands.map(id=>'checked-'+id)].map(key=>[key,value?.[key]===true]));refreshStudioMenu();});
  handle('studio-glass-panels',payload=>{if(!glassActive||!payload){macGlass?.setPanels(win,null);return false;}return macGlass?.setPanels(win,payload)===true;});
  handle('studio-color-loupe',payload=>{if(!glassActive||!win?.isFocused()){macGlass?.setLoupe(win,null);return false;}return macGlass?.setLoupe(win,payload)===true;});
  media.registerHandlers(handle);
  function createWindow() {
    const dark = nativeTheme.shouldUseDarkColors;
    materialLifecycle?.dispose();macGlass=createMacGlass({app});glassActive=false;
    lastBackground=macGlass.supported?'#00000000':dark?'#101e25':'#f1f8f7';
    traceStartup('construct window; native support='+macGlass.supported);
    win = new BrowserWindow({ show:false, width: 1240, height: 940, minWidth: 960, minHeight: 720, backgroundColor:lastBackground, ...(macGlass.supported?{transparent:true}:{}), title: 'Chomp Convert', ...(process.platform!=='darwin'?{icon:path.join(app.getAppPath(),'dist','icon.png')}:{}), titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'hidden', ...(process.platform !== 'darwin' ? { titleBarOverlay: { color: dark ? '#10242c' : '#e9f6f2', symbolColor: dark ? '#d8f6ed' : '#164e4d', height: 40 } } : {}), autoHideMenuBar: true, webPreferences: { preload: path.join(__dirname, 'preload.cjs'), nodeIntegration: false, contextIsolation: true, sandbox: true } });
    // Let macOS use the native Icon Composer asset in the packaged app.
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', event => event.preventDefault());
    win.on('close', event => { if (operations.writes || media.busy){event.preventDefault();return;} if(studioDirty&&dialog.showMessageBoxSync(win,{type:'warning',buttons:['Keep editing','Discard and quit'],defaultId:0,cancelId:0,message:'Your Studio project has unsaved editable changes.'})!==1)event.preventDefault();else studioDirty=false; });
    const window=win;
    const lifecycle=createWindowMaterialLifecycle({apply:()=>{if(window===win&&!window.isDestroyed())applyWindowMaterial();}});materialLifecycle=lifecycle;
    window.once('ready-to-show',()=>{if(window.isDestroyed())return;traceStartup('ready to show');window.show();lifecycle.shown();});
    window.webContents.once('did-finish-load',()=>{if(window.isDestroyed())return;traceStartup('renderer loaded');lifecycle.loaded();window.webContents.send('update-status',updates.getState());});
    window.on('focus',()=>lifecycle.request());window.on('closed',()=>lifecycle.dispose());
    window.webContents.on('render-process-gone',(_event,details)=>console.error('Chomp renderer exited:',JSON.stringify(details)));
    window.webContents.on('did-fail-load',(_event,code,description,url,main)=>{if(main)console.error('Chomp renderer load failure:',code,description,url);});
    window.loadURL('chomp://app/index.html').catch(e=>console.error('Chomp startup:',e.message));
  }
  if(process.platform==='darwin'){
    const application={label:app.name,submenu:[{label:'About Chomp Convert',click:()=>win?.webContents.send('open-settings','about')},{type:'separator'},{label:'Settings…',accelerator:'Cmd+,',click:()=>win?.webContents.send('open-settings','general')},{type:'separator'},{role:'hide'},{role:'hideOthers'},{role:'unhide'},{type:'separator'},{role:'quit'}]};
    const accelerators={'new':'Cmd+N','open':'Cmd+O','export':'Cmd+Shift+E','adjustments':'Cmd+Option+A','gradient-fill':'Cmd+Option+G','next-tab':'Ctrl+Tab','previous-tab':'Ctrl+Shift+Tab','transform-layer':'Cmd+Option+T','canvas-only':'Cmd+Shift+F'};
    const commandItem=([id,label])=>({id:'studio-'+id,label,enabled:false,...(studioLayoutCommands.includes(id)?{type:'checkbox',checked:false}:{}),...(accelerators[id]?{accelerator:accelerators[id]}:{}),click:()=>{if(win&&!win.isDestroyed())win.webContents.send('studio-command',id);}});
    const categories={View:[['Rulers & Guides',['toggle-rulers','toggle-guides','guide-horizontal','guide-vertical','lock-guides','clear-guides','snap-guides']],['Pixel Grid',['toggle-pixel-grid','snap-pixel-grid']]],Effects:[['Blur',['gaussian','box','motion','spin','zoom','lens','tilt','surface','median'].map(k=>'effect-'+k)],['Noise',['uniformNoise','gaussianNoise','colorNoise','saltPepper','speckle','grain','denoise'].map(k=>'effect-'+k)],['Distort',['bulge','pinch','twirl','ripple','bend'].map(k=>'effect-'+k)],['Detail & Light',['highPass','clarity','bloom','sharpen'].map(k=>'effect-'+k)]],Format:[['Transform',['transform-layer','perspective-warp','mesh-warp','liquify','reset-liquify','reset-warp','rotate','flipx','flipy']],['Text',['edit-text','text-auto-width','text-fixed-width','text-track-circle','text-track-arc','text-track-wave','text-track-custom','text-straight','text-outline']],['Combine Shapes',['boolean-union','boolean-subtract','boolean-intersect','boolean-xor']],['Layer Styles',['layer-style','reset-style']]]};
    const studioMenus=studioMenuCatalog.map(group=>{const cats=categories[group.label]||[],used=new Set(cats.flatMap(([,ids])=>ids));return {label:group.label,submenu:[...(group.label==='Edit'?[{role:'cut'},{role:'copy'},{role:'paste'},{role:'selectAll'},{type:'separator'}]:[]),...group.items.filter(([id])=>!used.has(id)).map(commandItem),...cats.map(([label,ids])=>({label,submenu:group.items.filter(([id])=>ids.includes(id)).map(commandItem)}))]};});

    const appearance={label:'Appearance',submenu:['system','light','dark'].map(theme=>({label:theme[0].toUpperCase()+theme.slice(1),type:'radio',checked:themePreference===theme,click:async()=>{themePreference=theme;nativeTheme.themeSource=theme;await persistPreferences();updateTheme();}}))};
    Menu.setApplicationMenu(Menu.buildFromTemplate([application,appearance,{role:'windowMenu'}]));refreshStudioMenu();
  }else Menu.setApplicationMenu(null);
  createWindow();
  if(preferences.autoUpdateChecks)updates.start();
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
});
app.on('before-quit', () => {updates?.dispose();media.dispose();});
app.on('window-all-closed', () => { if (agentIndex<0&&process.platform !== 'darwin') app.quit(); });
