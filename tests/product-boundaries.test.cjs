'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os'),vm=require('node:vm');
const {createMediaService}=require('../electron/media-service.cjs');
const {registerEditorHandlers}=require('../electron/editor-service.cjs');
const {projectPreferences,sharedKeys,editorKeys,converterKeys}=require('../electron/product-preferences.cjs');
const {defaults}=require('../electron/preferences.cjs');
const capabilities=require('../electron/product-capabilities.json');
function registry(){const handlers=new Map();return {handlers,handle:(key,fn)=>{assert.ok(!handlers.has(key),'duplicate handler: '+key);handlers.set(key,fn);}};}
test('all preload methods are classified once and renderer bridge scopes do not leak product APIs',async()=>{
 const code=await fs.readFile(path.join(__dirname,'../electron/preload.cjs'),'utf8');let bridge;
 vm.runInNewContext(code,{require:()=>({contextBridge:{exposeInMainWorld:(_name,api)=>bridge=api},ipcRenderer:{},webUtils:{}})});
 const all=Object.values(capabilities).flat();assert.equal(new Set(all).size,all.length);assert.deepEqual([...all].sort(),Object.keys(bridge).sort());
 const {scopeDesktop,queueArtworkSource}=await import('../src/product-composition.js');
 const editor=scopeDesktop(bridge,['shared','editor']),converter=scopeDesktop(bridge,['shared','media','metadata']);
 assert.equal(typeof editor.studioSave,'function');assert.equal(editor.compressVideo,undefined);assert.equal(typeof converter.compressVideo,'function');assert.equal(converter.studioSave,undefined);
 assert.equal(scopeDesktop(undefined,['shared']),undefined);assert.throws(()=>scopeDesktop(bridge,['invalid']));
 const source=queueArtworkSource({selectedItem:()=>({id:'opaque',name:'a.png',format:'png'}),readImage:async id=>{assert.equal(id,'opaque');return Uint8Array.of(1,2,3);}});
 const art=await source();assert.equal(art.name,'a.png');assert.deepEqual(new Uint8Array(await art.blob.arrayBuffer()),Uint8Array.of(1,2,3));
 await assert.rejects(queueArtworkSource({selectedItem:()=>({format:'mp4'})})(),/Select an image/);
});
test('media sessions are independent and retain the unified media/metadata IPC behavior',async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'chomp-services-')),file=path.join(root,'a.png');await fs.writeFile(file,Buffer.from([1,2,3]));
 const operations={writes:0},deps={app:{isPackaged:false},dialog:{},shell:{},getWindow:()=>null,operations};
 const a=createMediaService(deps),b=createMediaService(deps),x=registry(),y=registry();
 try{a.registerHandlers(x.handle);b.registerHandlers(y.handle);
 const added=await x.handlers.get('drop-images')([file],false,false);assert.equal(added.files.length,1);const id=added.files[0].id;
 assert.deepEqual(await x.handlers.get('read-image')(id),Uint8Array.of(1,2,3));await assert.rejects(y.handlers.get('read-image')(id),/add this image/);
 assert.ok(x.handlers.has('save-metadata-sidecar'));assert.ok(x.handlers.has('compress-video'));assert.ok(!x.handlers.has('studio-save'));assert.equal(a.busy,false);
 }finally{a.dispose();b.dispose();await fs.rm(root,{recursive:true,force:true});}
});
test('editor service can register without a conversion session and honors the shared write gate',async()=>{
 const x=registry(),operations={writes:0};let busy=true;registerEditorHandlers(x.handle,{dialog:{},clipboard:{},nativeImage:{},getWindow:()=>null,operations,isBusy:()=>busy});
 assert.ok(x.handlers.has('studio-save-project'));assert.ok(x.handlers.has('studio-read-clipboard'));assert.ok(!x.handlers.has('begin-batch'));
 await assert.rejects(x.handlers.get('studio-save-project')(new Uint8Array(30)),/Finish the current operation/);busy=false;
 await assert.rejects(x.handlers.get('studio-save-project')(new Uint8Array(1)),/Invalid project/);assert.equal(operations.writes,0);
});
test('future migration preferences validate, preserve channel and isolate product-specific keys',()=>{
 assert.deepEqual([...sharedKeys,...editorKeys,...converterKeys,'startupWorkspace'].sort(),Object.keys(defaults).sort());
 const old={...defaults,startupWorkspace:'studio',theme:'dark',updateChannel:'beta',defaultQuality:93,studioBrushSize:42,unknown:'secret'};
 const convert=projectPreferences(old,'converter'),editor=projectPreferences(old,'editor');
 assert.equal(convert.startupWorkspace,'compress');assert.equal(convert.defaultQuality,93);assert.equal(convert.studioBrushSize,undefined);
 assert.equal(editor.startupWorkspace,'studio');assert.equal(editor.studioBrushSize,42);assert.equal(editor.defaultQuality,undefined);
 assert.equal(convert.theme,'dark');assert.equal(editor.updateChannel,'beta');assert.equal(editor.unknown,undefined);assert.notEqual(editor.studioLayout,old.studioLayout);
 assert.equal(projectPreferences({defaultQuality:999,theme:'bad'},'converter').defaultQuality,defaults.defaultQuality);
 assert.equal(projectPreferences({...old,updateChannel:'alpha'},'converter').updateChannel,'alpha');assert.equal(projectPreferences({...old,updateChannel:'alpha'},'editor').updateChannel,'alpha');assert.throws(()=>projectPreferences(old,'unified'));
});
