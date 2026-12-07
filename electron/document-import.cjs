const fs=require('node:fs/promises');
const {rmSync,existsSync}=require('node:fs');
const path=require('node:path'),os=require('node:os');
const {execFile}=require('node:child_process');
const {promisify}=require('node:util');
const run=promisify(execFile);
const MAX_OUTPUT=256*1024*1024;
function runtimeDirectory(){
 const packaged=process.resourcesPath&&path.join(process.resourcesPath,'document-runtime');
 const development=path.join(__dirname,'..','vendor','document-runtime');
 return [packaged,development].filter(Boolean).find(dir=>existsSync(path.join(dir,'convert.mjs'))&&existsSync(path.join(dir,'node_modules','mupdf','package.json')));
}
async function invoke(mode,input,dir){
 const root=runtimeDirectory();if(!root)throw Error('Document conversion engine is missing from this Chomp build. Reinstall a complete release.');
 try{
  const env={...process.env,ELECTRON_RUN_AS_NODE:'1'};delete env.NODE_OPTIONS;
  await run(process.execPath,[path.join(root,'convert.mjs'),mode,input,dir],{cwd:dir,env,timeout:90000,maxBuffer:1024*1024,windowsHide:true,shell:false});
 }catch(e){
  const reason=String(e.stderr||'').split(/\r?\n/).find(s=>s.startsWith('Document conversion: '));
  if(reason)throw Error(reason.slice('Document conversion: '.length,500));
  if(e.killed)throw Error('Document conversion exceeded its time limit.');
  throw Error('The bundled '+mode.toUpperCase()+' converter could not complete this document.');
 }
}
function createDocumentImporter({execute=invoke}={}){
 const dirs=new Set();let busy=false;
 async function convert(source){
  if(busy)throw Error('Another document is being imported.');
  busy=true;let dir;
  try{
   const ext=path.extname(source).toLowerCase(),stat=await fs.lstat(source);
   if(!stat.isFile()||stat.isSymbolicLink()||stat.size>128*1024*1024||!['.eps','.pdf'].includes(ext))throw Error('Unsupported document or document exceeds 128 MB.');
   dir=await fs.mkdtemp(path.join(os.tmpdir(),'chomp-import-'));dirs.add(dir);
   const stem=path.basename(source,path.extname(source)).replace(/[^a-zA-Z0-9 _.-]/g,'_').slice(0,80)||'document';
   const input=path.join(dir,'source'+ext);await fs.copyFile(source,input);
   await execute(ext.slice(1),input,dir);
   let result;try{const manifest=path.join(dir,'result.json');if((await fs.stat(manifest)).size>32768)throw Error();result=JSON.parse(await fs.readFile(manifest,'utf8'));}catch{throw Error('Document converter did not return a valid output manifest.');}
   if(!Array.isArray(result.files)||result.files.length>128||new Set(result.files).size!==result.files.length||ext==='.eps'&&(result.files.length!==1||result.files[0]!=='artwork.svg'))throw Error('Invalid document converter output.');
   const outputs=[];let total=0;
   for(const name of result.files){
    if(typeof name!=='string'||!(ext==='.eps'?name==='artwork.svg':/^picture-\d{3}\.png$/.test(name)))throw Error('Invalid converter output filename.');
    const file=path.join(dir,name),info=await fs.lstat(file).catch(()=>null);
    if(!info?.isFile()||info.isSymbolicLink()||!info.size)throw Error('Document converter did not produce the expected '+(ext==='.eps'?'SVG':'PNG')+' output.');
    total+=info.size;if(total>MAX_OUTPUT)throw Error('Document output exceeds 256 MB.');
    const target=path.join(dir,ext==='.eps'?stem+'.svg':stem+'-'+name);await fs.rename(file,target);outputs.push(target);
   }
   await fs.unlink(input);await fs.unlink(path.join(dir,'result.json'));
   if(!outputs.length){await fs.rm(dir,{recursive:true,force:true});dirs.delete(dir);}
   return outputs;
  }catch(e){if(dir){await fs.rm(dir,{recursive:true,force:true});dirs.delete(dir);}throw e;}finally{busy=false;}
 }
 async function clear(){if(busy)throw Error('Document import is active.');for(const dir of dirs){await fs.rm(dir,{recursive:true,force:true});dirs.delete(dir);}}
 function dispose(){for(const dir of dirs){try{rmSync(dir,{recursive:true,force:true});}catch{}}}
 return {convert,clear,dispose,get busy(){return busy;}};
}
module.exports={createDocumentImporter,runtimeDirectory};
