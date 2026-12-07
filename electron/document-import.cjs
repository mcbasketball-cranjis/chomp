const fs=require('node:fs/promises');
const {rmSync,existsSync}=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {execFile}=require('node:child_process');
const {promisify}=require('node:util');
const run=promisify(execFile);
function bundledTool(tool){
  if(!process.resourcesPath)return null;
  const exe=path.join(process.resourcesPath,'document-tools',process.platform+'-'+process.arch,'bin',tool+(process.platform==='win32'?'.exe':''));
  return existsSync(exe)?exe:null;
}
function candidates(tool){
  const bundled=bundledTool(tool);if(bundled)return [bundled];
  if(process.platform==='darwin')return tool==='inkscape'?['/Applications/Inkscape.app/Contents/MacOS/inkscape','/opt/homebrew/bin/inkscape','/usr/local/bin/inkscape','inkscape']:['/opt/homebrew/bin/pdfimages','/usr/local/bin/pdfimages','pdfimages'];
  if(process.platform==='win32')return tool==='inkscape'?[path.join(process.env.ProgramFiles||'C:\\Program Files','Inkscape','bin','inkscape.exe'),'inkscape.exe']:['pdfimages.exe'];
  return [tool];
}
async function invoke(tool,args,dir){
  for(const exe of candidates(tool)){
    try{const bundled=bundledTool(tool);const env=bundled?{...process.env,PATH:path.dirname(bundled)+path.delimiter+(process.env.PATH||'')}:process.env;return await run(exe,args,{cwd:dir,timeout:45000,maxBuffer:2*1024*1024,windowsHide:true,shell:false,env});}
    catch(e){if(e.code==='ENOENT')continue;throw Error(tool+' could not process the document. Check the file and your installed tool.');}
  }
  throw Error(tool==='inkscape'?'EPS import requires Inkscape with EPS support (and Ghostscript where required).':'PDF picture extraction requires Poppler pdfimages on your PATH.');
}
function parseImageList(stdout){
  const rows=[];
  for(const line of stdout.split(/\r?\n/)){
    const m=line.match(/^\s*\d+\s+(\d+)\s+(image|mask|smask|stencil)\s+(\d+)\s+(\d+)\s+/);
    if(!m)continue;
    const row={index:Number(m[1]),type:m[2],width:Number(m[3]),height:Number(m[4])};
    if(!row.width||!row.height||row.width*row.height>32_000_000)throw Error('An embedded picture exceeds the 32 megapixel import limit.');
    rows.push(row);
    if(rows.length>128)throw Error('PDF contains too many pictures or masks (limit 128).');
  }
  if(rows.reduce((sum,row)=>sum+row.width*row.height,0)>64_000_000)throw Error('PDF picture pixel budget exceeded.');
  return rows;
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
      const stem=path.basename(source,ext).replace(/[^a-zA-Z0-9 _.-]/g,'_').slice(0,80)||'document';
      const input=path.join(dir,'source'+ext);await fs.copyFile(source,input);
      let outputs=[];
      if(ext==='.eps'){
        const target=path.join(dir,stem+'.svg');
        await execute('inkscape',[input,'--export-type=svg','--export-plain-svg','--export-filename='+target],dir);
        outputs=[target];
      }else{
        const {stdout}=await execute('pdfimages',['-list',input],dir);
        const rows=parseImageList(stdout);
        const keep=new Set(rows.filter(row=>row.type==='image').map(row=>row.index));
        if(keep.size){
          const prefix=path.join(dir,stem+'-picture');
          await execute('pdfimages',['-png',input,prefix],dir);
          outputs=(await fs.readdir(dir)).filter(n=>n.startsWith(stem+'-picture-')&&/\.png$/i.test(n)&&keep.has(Number(n.match(/-(\d+)\.png$/i)?.[1]))).sort().map(n=>path.join(dir,n));
          if(outputs.length!==keep.size)throw Error('Some embedded PDF pictures could not be extracted.');
        }
      }
      let total=0;for(const file of outputs){const result=await fs.lstat(file);if(!result.isFile()||result.isSymbolicLink()||!result.size)throw Error('Document converter returned an invalid file.');total+=result.size;if(total>256*1024*1024)throw Error('Document output exceeds 256 MB.');}
      await fs.unlink(input);
      if(!outputs.length){await fs.rm(dir,{recursive:true,force:true});dirs.delete(dir);}
      return outputs;
    }catch(e){if(dir){await fs.rm(dir,{recursive:true,force:true});dirs.delete(dir);}throw e;}finally{busy=false;}
  }
  async function clear(){if(busy)throw Error('Document import is active.');for(const dir of dirs){await fs.rm(dir,{recursive:true,force:true});dirs.delete(dir);}}
  function dispose(){for(const dir of dirs){try{rmSync(dir,{recursive:true,force:true});}catch{}}}
  return {convert,clear,dispose,get busy(){return busy;}};
}
module.exports={createDocumentImporter,parseImageList};
