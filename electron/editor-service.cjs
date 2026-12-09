'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {createDocumentImporter}=require('./document-import.cjs');
// Editor file and clipboard operations are independent of the conversion queue.
function registerEditorHandlers(handle,{dialog,clipboard,ClipboardItem,nativeImage,getWindow,operations,isBusy}){
  const importer=createDocumentImporter();
  async function convertDocument(bytes,kind='pdf'){
    if(isBusy()||operations.writes||importer.busy)throw Error('Finish the current operation before pasting vector artwork.');
    operations.writes++;
    if(!['pdf','eps'].includes(kind)){operations.writes--;throw Error('Unsupported clipboard document.');}
    let dir;
    try{dir=await fs.mkdtemp(path.join(os.tmpdir(),'chomp-clipboard-pdf-'));const file=path.join(dir,'clipboard.'+kind);await fs.writeFile(file,bytes,{flag:'wx'});const outputs=await importer.convert(file,{pageArtwork:kind==='pdf'});if(outputs.length!==1)throw Error('Clipboard document must contain one artwork page.');const output=outputs[0],stat=await fs.stat(output);if(stat.size>64*1024*1024)throw Error('Converted clipboard artwork exceeds limits.');const data=await fs.readFile(output);return /\.svg$/i.test(output)?{svg:data.toString('utf8')}:{png:new Uint8Array(data)};}finally{try{await importer.clear();}finally{if(dir)await fs.rm(dir,{recursive:true,force:true,maxRetries:3,retryDelay:100}).catch(()=>{});operations.writes--;}}
  }
  require('./studio-clipboard.cjs').registerClipboard(handle,{clipboard,ClipboardItem,nativeImage,convertDocument});
  handle('studio-save-project',async bytes=>{
    if(isBusy()||operations.writes)throw Error('Finish the current operation first.');
    if(!(bytes instanceof Uint8Array)||bytes.length>128*1024*1024||bytes.length<20)throw Error('Invalid project.');
    operations.writes++;
    try{const target=await dialog.showSaveDialog(getWindow(),{title:'Save editable Chomp project',defaultPath:'Artwork.chomp',filters:[{name:'Chomp Studio project',extensions:['chomp']}]});
      if(target.canceled||!target.filePath)return false;
      if(path.extname(target.filePath).toLowerCase()!=='.chomp')throw Error('Choose a .chomp filename.');
      await fs.writeFile(target.filePath,bytes,{flag:'wx'});return true;
    }finally{operations.writes--;}
  });
  handle('studio-save',async ({format,bytes}={})=>{
    if(isBusy()||operations.writes)throw Error('Finish the current operation first.');
    if(!(bytes instanceof Uint8Array)||bytes.length<8||bytes.length>128*1024*1024)throw Error('Invalid artwork export.');
    const b=Buffer.from(bytes),formats={png:['PNG image','png'],jpg:['JPEG image','jpg'],webp:['WebP image','webp'],ico:['Windows icon','ico'],svg:['SVG artwork','svg']};
    if(!Object.hasOwn(formats,format))throw Error('Unsupported export format.');
    const valid=format==='png'?b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):format==='jpg'?b[0]===255&&b[1]===216:format==='webp'?b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP':format==='ico'?b[0]===0&&b[1]===0&&b[2]===1&&b[3]===0&&b.readUInt16LE(4)>0: b.toString('utf8',0,64).startsWith('<svg ');
    if(!valid)throw Error('Artwork does not match the selected format.');
    operations.writes++;
    try{const [name,ext]=formats[format],target=await dialog.showSaveDialog(getWindow(),{title:'Export Chomp Studio artwork',defaultPath:'Artwork.'+ext,filters:[{name,extensions:[ext]}]});
    if(target.canceled||!target.filePath)return false;
    if(path.extname(target.filePath).toLowerCase()!=='.'+ext)throw Error('Choose a '+ext.toUpperCase()+' filename.');
    await fs.writeFile(target.filePath,bytes,{flag:'wx'});return true;}finally{operations.writes--;}
  });

}
module.exports={registerEditorHandlers};
