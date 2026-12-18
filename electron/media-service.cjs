'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),{randomUUID}=require('node:crypto');
const {createDocumentImporter,retryFileOperation}=require('./document-import.cjs');
const {isHeic,decodeHeic}=require('./heic.cjs');
const {documentSelection}=require('./document-selection.cjs');
const {inspectDocument}=require('./document-hints.cjs');
const {supported,videoSupported,saveUnique,safeStem,exportFilename,saveExact}=require('./files.cjs');
const {VIDEO_LIMIT,processVideo}=require('./video.cjs');
const {bundledPaths,detectFFmpeg,transcodeFFmpeg,durationOf,createPreviewClip,createVideoComparison}=require('./ffmpeg.cjs');
const {exclusionReason,scanFolder,prepareBatch,saveFolderImage,verifyFile,fingerprint,formatFor,contained}=require('./folders.cjs');
const {registerMetadataHandlers}=require('./metadata-service.cjs');
// One media session per application process. No renderer or editor dependencies.
function createMediaService({app,dialog,shell,getWindow,operations}){
const documentImporter=createDocumentImporter(),pendingDocuments=new Map(),folderDocuments=new Map();
const inputs = new Map();
const roots = new Map();
let outputFolder = null;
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
let activeVideoJob = null,previewBusy=false;
// A preview, classifier and export may request the same still concurrently.
let heicTail=Promise.resolve(), heicCache=null;
const decoding=new Map();
function readHeic(entry){
  if(heicCache?.entry===entry)return Promise.resolve(heicCache.png);
  if(decoding.has(entry))return decoding.get(entry);
  const task=heicTail.then(async()=>{const png=await decodeHeic(entry.path,await videoEngine());heicCache=png.length<=32*1024*1024?{entry,png}:null;return png;});
  heicTail=task.then(()=>{},()=>{});decoding.set(entry,task);return task.finally(()=>decoding.delete(entry));
}

async function register(paths, metadataOnly=false,extractPdf=false,library=false) {
  const selection=documentSelection(paths,{metadataOnly,extractPdf,library});metadataOnly=selection.metadataOnly;
  if(documentImporter.busy)throw Error('Document import is active.');
  if (activeBatch || preparing) throw new Error('Finish the current batch first.');
  const result = [];
  let skipped = 0, ignored = 0;
  const addedRoots = [], warnings = [],pending=[],resolvedPending=[],exclusions=[],preserved=[];
  function addEntry(entry, root) {
    const id = randomUUID();
    const input = Object.assign(entry, { rootId: root?.id, format: formatFor(entry.path), kind: entry.metadataOnly ? 'metadata' : entry.video ? 'video' : 'image' });
    inputs.set(id, input);
    result.push({ id, name: path.basename(entry.path), size: entry.snapshot.size, key: entry.documentKey||entry.path, relative: entry.relative, rootId: root?.id, format: input.format, kind: input.kind });
  }
  for (const file of paths) {
    try {
      const stat = await fs.lstat(file);
      if (stat.isSymbolicLink()) { skipped++; exclusions.push({name:path.basename(file),reason:exclusionReason(file,stat)}); continue; }
      if (stat.isDirectory()) {
        const canonical = await fs.realpath(file);
        if ([...roots.values()].some(root => contained(root.path, canonical) || contained(canonical, root.path))) { warnings.push(`${path.basename(file)} overlaps a folder already in the queue. Clear the queue to select a different root.`); exclusions.push({name:path.basename(file),reason:'Overlaps a folder already in the queue'}); continue; }
        const root = await scanFolder(file);
        roots.set(root.id, root); addedRoots.push({ id: root.id, name: root.name, images: root.images, videos: root.videos, preserved: root.preserved.length });
        for (const entry of root.entries) if (entry.image || entry.video) addEntry(entry, root);
        skipped += root.skipped; for(const e of root.exclusions) exclusions.push({...e,root:root.name});
        const entriesByName=new Map(root.entries.map(entry=>[entry.relative,entry]));let inspected=0;
        for(const record of root.preserved){
          const entry=entriesByName.get(record.name),out={...record,root:root.name,rootId:root.id};
          if(entry&&!entry.directory&&/\.(pdf|eps|ai)$/i.test(entry.path)&&entry.snapshot.size<=128*1024*1024){
            const id=randomUUID();folderDocuments.set(id,entry);out.extractId=id;
            if(inspected++<80)out.documentHint=await inspectDocument(entry);
            else out.documentHint='Document or artwork · contents unverified';
          }
          preserved.push(out);
        }
      } else if(!metadataOnly && stat.isFile() && /\.(eps|pdf|ai)$/i.test(file)){
        if(!extractPdf&&!/\.(ai|eps)$/i.test(file)){const canonical=await fs.realpath(file);if(stat.size>128*1024*1024){warnings.push(path.basename(file)+': Document exceeds 128 MB.');exclusions.push({name:path.basename(file),reason:'Document exceeds 128 MB'});continue;}let id=[...pendingDocuments].find(([,entry])=>entry===canonical)?.[0];if(!id){id=randomUUID();pendingDocuments.set(id,canonical);}pending.push({id,name:path.basename(file)});continue;}
        const canonical=await fs.realpath(file),outputs=await documentImporter.convert(canonical);
        for(const [id,value] of pendingDocuments)if(value===canonical){pendingDocuments.delete(id);resolvedPending.push(id);}
        for(const generated of outputs){
          const generatedPath=await fs.realpath(generated),info=await fs.lstat(generatedPath);
          addEntry({path:generatedPath,relative:path.basename(generatedPath),snapshot:fingerprint(info),video:false,documentKey:canonical+'::'+path.basename(generatedPath)});result.at(-1).documentSource=path.extname(file).toLowerCase().slice(1);result.at(-1).documentName=path.basename(file);if(/\.(pdf|ai)$/i.test(file)&&/-page-\d{3}\.(svg|png)$/i.test(generatedPath))result.at(-1).pageArtwork=true;
        }
        if(!outputs.length){warnings.push(path.basename(file)+': no visible page artwork or embedded pictures found.');exclusions.push({name:path.basename(file),reason:'No visible page artwork or embedded pictures found'});}
      } else if (stat.isFile() && ((supported.test(file) && stat.size <= 512 * 1024 * 1024) ||
        (videoSupported.test(file) && stat.size <= VIDEO_LIMIT))) {
        addEntry({ path: await fs.realpath(file), relative: path.basename(file), snapshot: fingerprint(stat), video: videoSupported.test(file) });
      } else { ignored++; exclusions.push({name:path.basename(file),reason:exclusionReason(file,stat,{metadataOnly})}); }
    } catch (error) { warnings.push(`Could not add ${path.basename(file)}: ${error.message}`); exclusions.push({name:path.basename(file),reason:'Could not add: '+error.message}); }
  }
  return { files: result, skipped, ignored, exclusions, preserved, roots: addedRoots, warnings,pending,resolvedPending,autoPdf:extractPdf&&selection.onlyPdf,autoEps:extractPdf&&selection.onlyEps };
}

function registerHandlers(handle){
  handle('pick-images', async (metadataOnly,extractPdf,library) => {
    const pick = await dialog.showOpenDialog(getWindow(), { title: 'Add media', properties: ['openFile', 'multiSelections'], filters: [{ name: 'Images and videos', extensions: ['jpg','jpeg','png','webp','avif','heic','heif','svg',...(metadataOnly===true&&library!==true?[]:['ico','eps','pdf','ai']),'mp4','m4v','mov','mkv','webm','avi','mpg','mpeg','m2v','ts','mts','m2ts','3gp','3g2','ogv','flv','wmv','asf','vob','mxf','gif'] }] });
    return register(pick.canceled ? [] : pick.filePaths,metadataOnly===true,extractPdf===true,library===true);
  });
  handle('pick-folders', async () => {
    const pick = await dialog.showOpenDialog(getWindow(), { title: 'Add folders', properties: ['openDirectory', 'multiSelections'] });
    return register(pick.canceled ? [] : pick.filePaths);
  });
  handle('drop-images', (paths,metadataOnly,extractPdf,library) => {
    if (!Array.isArray(paths) || paths.length > 10000 || paths.some(p => typeof p !== 'string')) throw new Error('Invalid file list.');
    return register(paths,metadataOnly===true,extractPdf===true,library===true);
  });
  handle('extract-pending-pdfs',async ids=>{
    if(!Array.isArray(ids)||ids.length>10000||ids.some(id=>!pendingDocuments.has(id)&&!folderDocuments.has(id)))throw Error('Invalid document selection.');
    const selected=[...new Set(ids)],paths=[];
    for(const id of selected){
      const entry=folderDocuments.get(id);if(entry)await verifyFile(entry);
      paths.push(entry?.path||pendingDocuments.get(id));
    }
    const result=await register([...new Set(paths)],false,true);
    for(const id of selected){const entry=folderDocuments.get(id);if(entry&&result.files.some(f=>f.key?.startsWith(entry.path+'::'))){folderDocuments.delete(id);result.resolvedPending.push(id);}}
    return result;
  });
  handle('read-image', async (id, originalMetadata=false) => {
    if (!inputs.has(id) || !['image','metadata'].includes(inputs.get(id).kind)) throw new Error('Please add this image again.');
    const entry = inputs.get(id);
    await retryFileOperation(()=>verifyFile(entry));
    if(originalMetadata && entry.snapshot.size>64*1024*1024)throw Error('Metadata inspection limit: 64 MB');
    const data = new Uint8Array(isHeic(entry.path)&&!originalMetadata ? await readHeic(entry) : await retryFileOperation(()=>fs.readFile(entry.path)));
    await retryFileOperation(()=>verifyFile(entry)); entry.readSnapshot = { ...entry.snapshot };
    return data;
  });
  handle('read-video-preview',async (id,clip=false)=>{
    if(activeBatch||preparing||previewBusy)throw Error('Video preview is busy. Try again.');
    const entry=inputs.get(id);if(!entry||entry.kind!=='video')throw Error('Please add this video again.');
    previewBusy=true;
    try{
      await verifyFile(entry);
      const mime={mp4:'video/mp4',m4v:'video/mp4',mov:'video/quicktime',webm:'video/webm',ogv:'video/ogg'};
      let data,type,excerpt=false;
      if(!clip&&mime[entry.format]&&entry.snapshot.size<=48*1024*1024){
        const file=await fs.open(entry.path,'r');try{const buffer=new Uint8Array(entry.snapshot.size+1);let offset=0;while(offset<buffer.length){const {bytesRead}=await file.read(buffer,offset,buffer.length-offset,offset);if(!bytesRead)break;offset+=bytesRead;}if(offset!==entry.snapshot.size)throw Error('Video changed. Add it again.');data=buffer.subarray(0,offset);}finally{await file.close();}type=mime[entry.format];
      }else{
        data=await createPreviewClip(await videoEngine(),entry.path);type='video/webm';excerpt=true;
      }
      await verifyFile(entry);
      if(inputs.get(id)!==entry)throw Error('Video was removed.');
      return {data,type,excerpt};
    }finally{previewBusy=false;}
  });
  handle('compare-video-preview',async(id,settings)=>{
    if(activeBatch||preparing||previewBusy)throw Error('Video preview is busy. Try again.');
    const entry=inputs.get(id);if(!entry||entry.kind!=='video')throw Error('Please add this video again.');
    previewBusy=true;
    try{
      await verifyFile(entry);
      const result=await createVideoComparison(await videoEngine(),entry.path,{format:settings?.format,codec:settings?.codec,preset:settings?.preset});
      await verifyFile(entry);
      if(inputs.get(id)!==entry)throw Error('Video was removed.');
      return result;
    }finally{previewBusy=false;}
  });
  registerMetadataHandlers(handle,{dialog,getWindow,operations,lookup:id=>inputs.get(id),verifyFile,isBusy:()=>!!(activeBatch||preparing)});
  handle('forget-images', ids => {
    if (activeBatch || preparing) return;
    for (const id of ids) inputs.delete(id);
    // Removing a media item excludes it from processing, not from the folder copy.
    // Folder manifests remain until the batch is explicitly cleared.
  });
  handle('clear-inputs', async () => { if (activeBatch || preparing || documentImporter.busy) throw new Error('Finish the current batch first.'); heicCache=null;inputs.clear(); roots.clear(); pendingDocuments.clear(); folderDocuments.clear(); await documentImporter.clear(); });
  handle('begin-batch', async ({ ids, mode, maxBytes, maxBytesById, chooseDestination=false, singleFormat=null }) => {
    if (activeBatch || preparing) throw new Error('A batch is already running.');
    if (!Array.isArray(ids) || !ids.length || ids.some(id => !inputs.has(id)||inputs.get(id).kind==='metadata')) throw new Error('Invalid image selection.');
    const selected = new Set(ids.map(id => inputs.get(id).rootId).filter(Boolean));
    if (!['copy', 'images', 'replace', 'files'].includes(mode)) throw new Error('Invalid output mode.');
    if (maxBytes != null && (!Number.isInteger(maxBytes) || maxBytes < 1024 || maxBytes > 512 * 1024 * 1024)) throw new Error('Size limit must be between 1 KB and 512 MB.');
    const perFileLimits=new Map();
    if(maxBytesById!==undefined){
      if(!maxBytesById||typeof maxBytesById!=='object'||Array.isArray(maxBytesById))throw Error('Invalid per-file size limits.');
      for(const [id,n] of Object.entries(maxBytesById)){
        if(!ids.includes(id)||n!==null&&(!Number.isInteger(n)||n<1024||n>512*1024*1024))throw Error('Invalid per-file size limit.');
        if(n!==null)perFileLimits.set(id,n);
      }
    }
    if (mode === 'replace' && ids.some(id => !inputs.get(id).rootId || (inputs.get(id).kind === 'video'||(inputs.get(id).format==='ico'||isHeic(inputs.get(id).path))))) throw new Error('In-place video, icon and HEIC compression is disabled to protect the source. Use Duplicate folder or Media only.');
    if (mode !== 'replace' && !chooseDestination && !outputFolder) throw new Error('Choose an output folder first.');
    preparing = true; cancelPreparation = false;
    try {
      let exactTarget=null;
      if(chooseDestination===true&&mode!=='replace'){
        if(mode==='files'&&ids.length===1&&singleFormat){
          const entry=inputs.get(ids[0]);
          const formats=entry.kind==='video'?['mp4','mkv','mov','webm','gif']:['jpg','png','webp','avif','svg','ico'];
          if(!formats.includes(singleFormat))throw Error('Unsupported export format.');
          const stem=safeStem(path.basename(entry.path));
          const pick=await dialog.showSaveDialog(getWindow(),{title:'Export file',defaultPath:path.join(outputFolder||app.getPath('downloads'),stem+(entry.format===singleFormat?'-compressed':'')+'.'+singleFormat),filters:[{name:singleFormat.toUpperCase(),extensions:singleFormat==='jpg'?['jpg','jpeg']:[singleFormat]}]});
          if(pick.canceled||!pick.filePath)return null;
          const file=exportFilename(pick.filePath,singleFormat);
          outputFolder=await fs.realpath(path.dirname(file));
          exactTarget=path.join(outputFolder,path.basename(file));
          try{await fs.lstat(exactTarget);throw Error('That filename already exists. Choose a different name; existing files are protected.');}catch(error){if(error.code!=='ENOENT')throw error;}
        }else{
          const pick=await dialog.showOpenDialog(getWindow(),{title:'Export files to folder',properties:['openDirectory','createDirectory'],...(outputFolder?{defaultPath:outputFolder}:{})});
          if(pick.canceled||!pick.filePaths[0])return null;
          outputFolder=await fs.realpath(pick.filePaths[0]);
        }
        if(cancelPreparation)return null;
      }
      const selectedRoots = mode==='copy'?[...roots.values()]:[...selected].map(id => roots.get(id));
      const plan = mode === 'files' ? { mode, destinations: new Map(), paths: [outputFolder] } : await prepareBatch(selectedRoots, outputFolder, mode, () => cancelPreparation);
      activeBatch = { ...plan, id: randomUUID(), ids: new Set(ids), maxBytes, perFileLimits, exactTarget, exactFormat:exactTarget?singleFormat:null };
      lastPaths = plan.paths.length ? plan.paths : [outputFolder];
      const selectedEntries=new Set(ids.map(id=>inputs.get(id))); const preservedCount=mode==='copy'?selectedRoots.reduce((sum,root)=>sum+root.entries.filter(entry=>!entry.directory&&!selectedEntries.has(entry)).length,0):0;
      return { id: activeBatch.id, paths: lastPaths, preservedCount };
    } finally { preparing = false; }
  });
  handle('stop-preparation', () => { cancelPreparation = true; });
  handle('end-batch', id => { if (activeBatch?.id === id) activeBatch = null; });
  handle('pick-output', async () => {
    if (operations.writes || activeBatch || preparing) throw new Error('Finish the current batch first.');
    const pick = await dialog.showOpenDialog(getWindow(), { title: 'Choose output folder', properties: ['openDirectory', 'createDirectory'] });
    if (!pick.canceled) outputFolder = pick.filePaths[0];
    return outputFolder;
  });
  handle('save-image', async ({ id, batchId, format, bytes }) => {
    if (!activeBatch || activeBatch.id !== batchId || !activeBatch.ids.has(id) || !inputs.has(id)) throw new Error('Invalid batch.');
    if (!(bytes instanceof Uint8Array) || bytes.length > 600 * 1024 * 1024) throw new Error('Invalid image data.');
    const limit=activeBatch.perFileLimits?.get(id)??activeBatch.maxBytes;
    if (limit && bytes.length > limit) throw new Error('Image exceeds the selected size limit. Original was not replaced.');
    operations.writes++;
    try {
      const entry = inputs.get(id);
      if (entry.rootId && activeBatch.mode !== 'files') return await saveFolderImage(activeBatch, roots.get(entry.rootId), entry, format, bytes);
      await verifyFile(entry, entry.readSnapshot || entry.snapshot);
      if(activeBatch.exactTarget){if(format!==activeBatch.exactFormat)throw Error('Output format changed.');return await saveExact(activeBatch.exactTarget,format,bytes);}
      return await saveUnique(outputFolder, path.basename(entry.path), format, bytes);
    }
    finally { operations.writes--; }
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
    if(activeBatch.exactTarget&&format!==activeBatch.exactFormat)throw Error('Output format changed.');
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
    operations.writes++;
    try{
      const duration=await durationOf(engine.probe,entry.path);
      return await processVideo({
        entry,directory,format,preset,codec,exactTarget:activeBatch.exactTarget,
        copiedOriginal,copySnapshot,verifySource:()=>verifyFile(entry),
        encodeVideo:(source,target,options,onProgress)=>
          transcodeFFmpeg({...engine,duration},source,target,options,onProgress),
        onJob:job=>{activeVideoJob=job;},
        onProgress:percent=>{
          if(getWindow() && !getWindow().isDestroyed() && !getWindow().webContents.isDestroyed())
            getWindow().webContents.send('video-progress',{id,percent});
        }
      });
    }finally{activeVideoJob=null;operations.writes--;}
  });
  handle('stop-video',()=>{if(activeVideoJob)activeVideoJob.cancel();});
  handle('show-output', async () => { for (const folder of lastPaths.length ? lastPaths : [outputFolder].filter(Boolean)) { const error = await shell.openPath(folder); if (error) throw new Error(error); } });

}
return {registerHandlers,get busy(){return !!(activeBatch||preparing||documentImporter.busy)},dispose:()=>documentImporter.dispose()};
}
module.exports={createMediaService};
