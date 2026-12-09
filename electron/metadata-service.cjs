'use strict';
const fs=require('node:fs/promises'),path=require('node:path');
const {createSidecar}=require('./metadata-sidecar.cjs'),{editJpegExif}=require('./metadata-embedded.cjs');
// Shared metadata I/O; each product supplies its own authorized source registry.
function registerMetadataHandlers(handle,{dialog,getWindow,operations,lookup,verifyFile,isBusy}){
  handle('open-metadata-sidecar',async id=>{
    if(isBusy()||operations.writes)throw Error('Finish the current operation first.');
    const entry=lookup(id);if(!entry||!['image','metadata'].includes(entry.kind))throw Error('Select an original image.');
    operations.writes++;try{
      await verifyFile(entry);
      const pick=await dialog.showOpenDialog(getWindow(),{title:'Import XMP sidecar',defaultPath:path.dirname(entry.path),properties:['openFile'],filters:[{name:'XMP metadata',extensions:['xmp']}]});
      if(pick.canceled||!pick.filePaths[0])return null;
      const filename=pick.filePaths[0],stat=await fs.lstat(filename);
      if(!stat.isFile()||stat.isSymbolicLink()||stat.size>1048576||path.extname(filename).toLowerCase()!=='.xmp')throw Error('Select a regular XMP file no larger than 1 MB.');
      const file=await fs.open(filename,'r');try{const current=await file.stat();if(!current.isFile()||current.size>1048576)throw Error('Invalid XMP file.');const buffer=Buffer.alloc(1048577);const {bytesRead}=await file.read(buffer,0,buffer.length,0);if(bytesRead>1048576)throw Error('XMP file is too large.');return buffer.subarray(0,bytesRead).toString('utf8');}finally{await file.close();}
    }finally{operations.writes--;}
  });
  handle('save-metadata-embedded',async ({id,fields}={})=>{
    if(isBusy()||operations.writes)throw Error('Finish the current operation first.');
    const entry=lookup(id);if(!entry||entry.kind!=='image'||! /\.(jpe?g)$/i.test(entry.path))throw Error('Select a JPEG original.');
    operations.writes++;try{
      const stat=await verifyFile(entry);if(stat.size>64*1024*1024)throw Error('Metadata editing limit: 64 MB.');
      const source=await fs.readFile(entry.path);await verifyFile(entry);const result=editJpegExif(source,fields);
      const target=await dialog.showSaveDialog(getWindow(),{title:'Save JPEG with edited EXIF',defaultPath:path.join(path.dirname(entry.path),path.basename(entry.path,path.extname(entry.path))+'-metadata.jpg'),filters:[{name:'JPEG image',extensions:['jpg','jpeg']}]});
      if(target.canceled||!target.filePath)return null;
      if(!/\.(jpe?g)$/i.test(target.filePath))throw Error('Choose a JPEG filename.');await verifyFile(entry);
      try{await fs.writeFile(target.filePath,result,{flag:'wx'});}catch(error){if(error.code==='EEXIST')throw Error('Choose a new filename. Originals are not overwritten.');throw error;}return {filename:path.basename(target.filePath)};
    }finally{operations.writes--;}
  });
  handle('save-metadata-sidecar', async ({id,fields}={}) => {
    if(isBusy()||operations.writes)throw Error('Finish the current operation first.');
    const entry=lookup(id);if(!entry||!['image','metadata'].includes(entry.kind)||! /\.(jpe?g|png|webp|avif|heic|heif)$/i.test(entry.path))throw Error('Select a supported original image.');
    const xml=createSidecar(fields);operations.writes++;
    try{await verifyFile(entry);const target=await dialog.showSaveDialog(getWindow(),{title:'Save XMP metadata sidecar',defaultPath:path.join(path.dirname(entry.path),path.basename(entry.path,path.extname(entry.path))+'.xmp'),filters:[{name:'XMP metadata',extensions:['xmp']}]});if(target.canceled||!target.filePath)return null;
    if(path.extname(target.filePath).toLowerCase()!=='.xmp')throw Error('Choose an .xmp filename.');await verifyFile(entry);
    try{await fs.writeFile(target.filePath,xml,{flag:'wx',encoding:'utf8'});}catch(error){if(error.code==='EEXIST')throw Error('A file already exists. Choose a different sidecar name.');throw error;}
    return {filename:path.basename(target.filePath)};}finally{operations.writes--;}
  });

}
module.exports={registerMetadataHandlers};
