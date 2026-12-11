'use strict';
const fs=require('node:fs/promises'),path=require('node:path');
// Bounded, non-rendering inspection. Never interpret untrusted PDF streams
// or infer that a PDF is exclusively artwork from the absence of visible text.
function documentHint(name,bytes){
 const ext=path.extname(name).toLowerCase(),source=Buffer.from(bytes).toString('latin1');
 if(ext==='.eps')return source.startsWith('%!PS-Adobe')?'PostScript artwork source':'EPS artwork source · contents unverified';
 if(ext==='.ai')return 'Illustrator artwork source';
 if(ext!=='.pdf')return '';
 if(!source.startsWith('%PDF-'))return 'PDF contents unverified';
 const text=/\bBT\s+[\s\S]{0,10000}?\b(?:Tj|TJ)\b/.test(source)||/\/Type\s*\/Font\b/.test(source);
 const raster=/\/Subtype\s*\/Image\b/.test(source);
 const paths=/(?:-?\d+(?:\.\d+)?\s+){2,4}(?:re|m|l)\s/.test(source);
 if(text)return raster?'Text and image resources detected':'Text resources detected';
 if(raster)return 'Embedded image resources detected';
 if(paths)return 'Vector drawing instructions detected · candidate';
 return 'PDF document · contents unverified';
}
async function inspectDocument(entry){
 let handle;
 try{
  handle=await fs.open(entry.path,'r');
  const buffer=Buffer.alloc(Math.min(entry.snapshot.size,128*1024));
  const {bytesRead}=await handle.read(buffer,0,buffer.length,0);
  return documentHint(entry.path,buffer.subarray(0,bytesRead));
 }catch{return 'Contents unverified';}finally{await handle?.close();}
}
module.exports={documentHint,inspectDocument};
