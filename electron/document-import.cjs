const fs=require('node:fs/promises');
const {rmSync,existsSync}=require('node:fs');
const path=require('node:path'),os=require('node:os');
const {execFile}=require('node:child_process');
const {promisify}=require('node:util');
const run=promisify(execFile);
const MAX_OUTPUT=256*1024*1024;
const lockCodes=new Set(['EBUSY','EPERM','EACCES','ETXTBSY','EAGAIN']);
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function retryFileOperation(operation,{attempts=8,wait=delay}={}){
 for(let n=0;;n++){
  try{return await operation();}
  catch(error){if(!lockCodes.has(error.code)||n+1>=attempts)throw error;await wait(Math.min(1000,60*2**n));}
 }
}
function stageError(error,stage){
 if(!lockCodes.has(error.code))return error;
 const descriptions={source:'The original document is locked or unavailable. Close any application editing it, or copy it to a local folder and retry.',manifest:'The temporary conversion manifest is still locked. Retry the import.',output:'The extracted image is temporarily locked by the operating system. Retry the import.'};
 const e=new Error(descriptions[stage]||'The document temporary folder is locked. Retry the import.');e.code=error.code;return e;
}
function runtimeDirectory(){
 const packaged=process.resourcesPath&&path.join(process.resourcesPath,'document-runtime');
 const development=path.join(__dirname,'..','vendor','document-runtime-bundle');
 return [packaged,development].filter(Boolean).find(dir=>existsSync(path.join(dir,'launch.cjs'))&&existsSync(path.join(dir,'entrypoints.json'))&&existsSync(path.join(dir,'engines','mupdf','package.json'))&&existsSync(path.join(dir,'engines','wghostscript','package.json')));
}
function runUtility(root,args,dir){
 const {utilityProcess}=require('electron');
 return new Promise((resolve,reject)=>{
  let stderr='',done=false,timer;
  const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;delete env.NODE_OPTIONS;
  const child=utilityProcess.fork(path.join(root,'launch.cjs'),args,{cwd:root,env,stdio:'pipe',serviceName:'Chomp Document Converter'});
  function finish(error){if(done)return;done=true;clearTimeout(timer);error?reject(error):resolve();}
  child.stdout?.on('data',()=>{});
  child.stderr?.on('data',data=>{stderr=(stderr+data.toString()).slice(-8192);});
  child.once('exit',code=>{if(code===0)finish();else finish(Object.assign(Error('Document process exit '+code),{stderr}));});
  timer=setTimeout(()=>{child.kill();finish(Object.assign(Error('Document conversion timeout'),{killed:true,stderr}));},90000);
 });
}
async function invoke(mode,input,dir){
 const root=runtimeDirectory();if(!root)throw Error('Document conversion engine is missing from this Chomp build. Reinstall a complete release.');
 try{
  const env={...process.env,ELECTRON_RUN_AS_NODE:'1'};delete env.NODE_OPTIONS;
  if(process.versions.electron)await runUtility(root,[mode,input,dir],dir);
  else await run(process.execPath,[path.join(root,'convert.mjs'),mode,input,dir],{cwd:root,env,timeout:90000,maxBuffer:1024*1024,windowsHide:true,shell:false});
 }catch(e){
  const reason=String(e.stderr||'').split(/\r?\n/).find(s=>s.startsWith('Document conversion: '));
  if(reason)throw Error(reason.slice('Document conversion: '.length,500));
  if(e.killed)throw Error('Document conversion exceeded its time limit.');
  console.warn('Document runtime failed:',String(e.stderr||e.message||e).slice(-1000));
  throw Error('The bundled '+mode.toUpperCase()+' converter could not complete this document.');
 }
}
function createDocumentImporter({execute=invoke,io=fs,wait=delay}={}){
 const dirs=new Set(),retired=new Set();let busy=false;
 const retry=(fn,attempts=8)=>retryFileOperation(fn,{attempts,wait});
 async function remove(dir){
  // Cleanup is best-effort; a locked scratch directory must never invalidate
  // successful extraction or hide the original conversion error.
  try{await retry(()=>io.rm(dir,{recursive:true,force:true,maxRetries:2,retryDelay:80}),3);dirs.delete(dir);retired.delete(dir);return true;}
  catch(error){retired.add(dir);console.warn('Deferred document temporary cleanup:',error.code||'unknown');return false;}
 }
 async function convert(source,{pageArtwork=false}={}){
  if(busy)throw Error('Another document is being imported.');
  busy=true;let scratch,output,stage='source';
  try{
   const ext=path.extname(source).toLowerCase(),stat=await retry(()=>io.lstat(source));
   if(!stat.isFile()||stat.isSymbolicLink()||stat.size>128*1024*1024||!['.eps','.pdf','.ai'].includes(ext))throw Error('Unsupported document or document exceeds 128 MB.');
   const tempRoot=await retry(()=>io.realpath(os.tmpdir()));stage='temporary';
   scratch=await retry(()=>io.mkdtemp(path.join(tempRoot,'chomp-import-')));dirs.add(scratch);
   let stem=path.basename(source,path.extname(source)).replace(/[^a-zA-Z0-9 _.-]/g,'_').slice(0,80).replace(/[. ]+$/,'')||'document';
   if(/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(stem))stem='document-'+stem;
   const input=path.join(scratch,'source'+ext);stage='source';await retry(()=>io.copyFile(source,input));
   await execute(pageArtwork&&ext==='.pdf'?'ai':ext.slice(1),input,scratch);
   stage='manifest';let result;try{const manifest=path.join(scratch,'result.json'),info=await retry(()=>io.lstat(manifest));if(!info.isFile()||info.isSymbolicLink()||info.size>32768)throw Error();result=JSON.parse(await retry(()=>io.readFile(manifest,'utf8')));}catch(error){if(lockCodes.has(error.code))throw error;throw Error('Document converter did not return a valid output manifest.');}
   if(!Array.isArray(result.files)||result.files.length>128||new Set(result.files).size!==result.files.length||ext==='.eps'&&(result.files.length!==1||result.files[0]!=='artwork.svg'))throw Error('Invalid document converter output.');
   const outputs=[];let total=0;stage='output';
   if(result.files.length){output=await retry(()=>io.mkdtemp(path.join(tempRoot,'chomp-images-')));dirs.add(output);}
   for(const name of result.files){
    if(typeof name!=='string'||!(ext==='.eps'?name==='artwork.svg':(ext==='.ai'||pageArtwork)?/^(?:artwork\.svg|page-\d{3}\.(?:svg|png))$/.test(name):/^(?:picture-\d{3}\.png|page-\d{3}\.(?:svg|png))$/.test(name)))throw Error('Invalid converter output filename.');
    const file=path.join(scratch,name),info=await retry(()=>io.lstat(file)).catch(error=>{if(error.code==='ENOENT')return null;throw error;});
    if(!info?.isFile()||info.isSymbolicLink()||!info.size)throw Error('Document converter did not produce the expected '+(ext==='.eps'?'SVG':'PNG')+' output.');
    total+=info.size;if(total>MAX_OUTPUT)throw Error('Document output exceeds 256 MB.');
    // Copy to a separate app-owned directory instead of renaming engine files.
    // Windows can allow reading a file while denying rename/delete operations.
    const target=path.join(output,name==='artwork.svg'?stem+'.svg':stem+'-'+name);
    await retry(()=>io.copyFile(file,target));
    const copied=await retry(()=>io.lstat(target));if(!copied.isFile()||copied.isSymbolicLink()||copied.size!==info.size)throw Error('Extracted image copy is incomplete.');
    outputs.push(await retry(()=>io.realpath(target)));
   }
   await remove(scratch);
   return outputs;
  }catch(error){const original=stageError(error,stage);if(scratch)await remove(scratch);if(output)await remove(output);throw original;}finally{busy=false;}
 }
 async function clear(){if(busy)throw Error('Document import is active.');for(const dir of [...dirs])await remove(dir);}
 function dispose(){for(const dir of dirs){try{rmSync(dir,{recursive:true,force:true,maxRetries:2,retryDelay:80});}catch{}}}
 return {convert,clear,dispose,get busy(){return busy;}};
}
module.exports={createDocumentImporter,runtimeDirectory,retryFileOperation};
