'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),{randomUUID}=require('node:crypto');
const {registerMetadataHandlers}=require('./metadata-service.cjs');
const {fingerprint,verifyFile,formatFor}=require('./folders.cjs');
const MAX=64*1024*1024;
function registerEditorMetadata(handle,{dialog,getWindow,operations,isBusy}){
 let source=null;
 const lookup=id=>source?.id===id?source:null;
 handle('editor-metadata-pick',async()=>{if(isBusy()||operations.writes)throw Error('Finish the current operation first.');operations.writes++;try{const result=await dialog.showOpenDialog(getWindow(),{title:'Choose image for metadata',properties:['openFile'],filters:[{name:'Images',extensions:['jpg','jpeg','png','webp','avif','heic','heif']}]});if(result.canceled||!result.filePaths[0])return null;const original=result.filePaths[0],stat=await fs.lstat(original);if(!stat.isFile()||stat.isSymbolicLink()||stat.size>MAX||!(/\.(jpe?g|png|webp|avif|heic|heif)$/i.test(original)))throw Error('Choose a regular supported image no larger than 64 MB.');const canonical=await fs.realpath(original);source={id:randomUUID(),path:canonical,snapshot:fingerprint(stat),kind:'image',format:formatFor(canonical)};await verifyFile(source);return {id:source.id,name:path.basename(canonical),format:source.format};}finally{operations.writes--;}});
 handle('editor-metadata-read',async id=>{const entry=lookup(id);if(!entry)throw Error('Choose an image first.');await verifyFile(entry);const file=await fs.open(entry.path,'r');try{const stat=await file.stat();if(stat.size>MAX)throw Error('Image exceeds metadata size limit.');const bytes=Buffer.alloc(stat.size+1);const {bytesRead}=await file.read(bytes,0,bytes.length,0);if(bytesRead!==stat.size)throw Error('Image changed while reading.');await verifyFile(entry);return new Uint8Array(bytes.subarray(0,bytesRead));}finally{await file.close();}});
 registerMetadataHandlers((name,fn)=>handle('editor-metadata-'+name,fn),{dialog,getWindow,operations,isBusy,lookup,verifyFile});
}
module.exports={registerEditorMetadata};
