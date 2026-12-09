// SPDX-License-Identifier: AGPL-3.0-or-later
// Independent, file-oriented document conversion CLI. No Chomp imports or IPC.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
const entries=JSON.parse(fs.readFileSync(new URL('./entrypoints.json',import.meta.url),'utf8'));
const mupdf=await import(new URL(entries.mupdf,import.meta.url).href);

const [mode,input,output]=process.argv.slice(2);
const MAX_INPUT=128*1024*1024,MAX_OUTPUT=256*1024*1024;
const fail=msg=>{throw Error(msg);};
function psData(bytes){
 if(bytes.length>=12&&bytes.readUInt32LE(0)===0xc6d3d0c5){const offset=bytes.readUInt32LE(4),size=bytes.readUInt32LE(8);if(offset<12||size<1||offset+size>bytes.length)fail('Invalid binary EPS preview header.');return bytes.subarray(offset,offset+size);}
 return bytes;
}
function epsBounds(bytes){
 const text=bytes.toString('latin1').replace(/\r\n?/g,'\n');
 const numeric='([-+]?(?:\\d+(?:\\.\\d*)?|\\.\\d+))';
 const re=new RegExp('^%%(HiResBoundingBox|BoundingBox):[ \\t]*'+[numeric,numeric,numeric,numeric].join('[ \\t]+')+'[ \\t]*\\r?$','gm');
 // Prefer top-level DSC bounds, not embedded EPS resources.
 const lines=text.split('\n');let depth=0;const top=[];for(const line of lines){if(/^%%BeginDocument\b/.test(line)){depth++;continue;}if(/^%%EndDocument\b/.test(line)){depth=Math.max(0,depth-1);continue;}if(!depth&&/^%%(?:HiResBoundingBox|BoundingBox):/.test(line))top.push(line);}
 const matches=[...top.join('\n').matchAll(re)];
 const m=matches.filter(x=>x[1]==='HiResBoundingBox').at(-1)||matches.at(-1);
 if(!m)fail('EPS has no numeric bounding box.');
 const b=m.slice(2).map(Number);
 if(!b.every(Number.isFinite)||b[2]<=b[0]||b[3]<=b[1]||Math.max(...b.map(Math.abs))>32768)fail('Unsupported EPS bounds.');
 return b;
}
function openPdf(bytes){
 if(!bytes?.length)fail('The converter produced no PDF data.');
 const doc=new mupdf.PDFDocument(new Uint8Array(bytes));
 if(doc.needsPassword())fail('This PDF is password-protected. Unlock it before importing.');
 const n=doc.countPages();if(n<1||n>500)fail('Document page limit exceeded (500).');
 return doc;
}
function visiblePixels(pix){
 const pixels=pix.getPixels(),n=pix.getNumberOfComponents(),stride=pix.getStride();
 if(!pix.getAlpha())return pix.getWidth()>0&&pix.getHeight()>0;
 for(let y=0;y<pix.getHeight();y++)for(let x=0;x<pix.getWidth();x++)if(pixels[y*stride+x*n+n-1]>0)return true;
 return false;
}
function extractPictures(doc){
 const records=[],seen=new Set(),errors=[];let totalPixels=0,totalBytes=0,attempts=0;
 function capture(image){
  if(image.getImageMask())return;
  const w=image.getWidth(),h=image.getHeight();
  if(!Number.isSafeInteger(w)||!Number.isSafeInteger(h)||w<1||h<1||w*h>32_000_000){errors.push('Embedded image exceeds 32 megapixels or has invalid dimensions.');return;}
  if(++attempts>2000)fail('PDF image inspection limit exceeded (2000 occurrences).');
  const pix=new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB,[0,0,w,h],true);
  let data;
  try{
   pix.clear();const dev=new mupdf.DrawDevice(mupdf.Matrix.identity,pix);
   try{dev.fillImage(image,[w,0,0,h,0,0],1);dev.close();}finally{dev.destroy();}
   if(!visiblePixels(pix))return;
   data=Buffer.from(pix.asPNG());
  }finally{pix.destroy();}
  const digest=createHash('sha256').update(data).digest('hex');if(seen.has(digest))return;
  if(records.length>=128||totalPixels+w*h>64_000_000)fail('PDF picture count or pixel limit exceeded.');
  seen.add(digest);totalBytes+=data.length;totalPixels+=w*h;if(totalBytes>MAX_OUTPUT)fail('Extracted pictures exceed 256 MB.');
  const filename='picture-'+String(records.length+1).padStart(3,'0')+'.png';
  fs.writeFileSync(path.join(output,filename),data,{flag:'wx'});records.push(filename);
 }
 // Inspect images painted on pages directly. Structured text can omit small,
 // inline, clipped or transformed pictures; never use text layout as the image index.
 for(let i=0;i<doc.countPages();i++){
  const page=doc.loadPage(i),device=new mupdf.Device({fillImage(image){capture(image);}});
  try{page.runPageContents(device,mupdf.Matrix.identity);device.close();}
  finally{device.destroy();page.destroy();}
 }
 // Some PDFs have resource images not emitted by a page display pass (for
 // example hidden form appearances). Inspect nested XObjects as a fallback
 // when the painted-image pass finds nothing; skip masks and cyclic forms.
 if(!records.length){
  const visited=new Set();let nodes=0;
  function resources(r,depth=0){
   if(depth>24||++nodes>10000)return;
   const objects=r.get('XObject');if(!objects.isDictionary())return;
   objects.forEach(obj=>{
    if(++nodes>10000)return;
    const key=obj.isIndirect()?obj.asIndirect():null;if(key!==null){if(visited.has(key))return;visited.add(key);}
    const subtype=obj.get('Subtype').asName();
    if(subtype==='Image'){try{const image=doc.loadImage(obj);try{capture(image);}finally{image.destroy();}}catch(e){errors.push(String(e.message||e));}}
    else if(subtype==='Form')resources(obj.get('Resources'),depth+1);
   });
  }
  for(let i=0;i<doc.countPages();i++)resources(doc.findPage(i).getInheritable('Resources'));
 }
 if(!records.length&&errors.length)fail(errors[0]);
 return records;
}
// A PDF can be entirely vector artwork. Preserve the page as SVG when
// there are no embedded images; fall back to transparent PNG for SVG constructs
// that cannot be safely opened by Chomp's image decoder.
function extractPageArtwork(doc){
 const files=[];let bytes=0,pixels=0;
 if(doc.countPages()>128)fail('Page artwork import supports up to 128 pages at once.');
 for(let i=0;i<doc.countPages();i++){
  const page=doc.loadPage(i);try{
   const box=page.getBounds(),w=box[2]-box[0],h=box[3]-box[1];
   if(!Number.isFinite(w)||!Number.isFinite(h)||w<=0||h<=0)continue;
   const scale=Math.min(4,4096/Math.max(w,h),Math.sqrt(16_000_000/(w*h)));
   const preview=page.toPixmap([scale,0,0,scale,0,0],mupdf.ColorSpace.DeviceRGB,true,false);
   try{
    if(!visiblePixels(preview))continue;
    const stem='page-'+String(i+1).padStart(3,'0');let name,data;
    try{
     const buf=new mupdf.Buffer(),writer=new mupdf.DocumentWriter(buf,'svg','');
     try{const device=writer.beginPage(box);try{page.run(device,mupdf.Matrix.identity);device.close();writer.endPage();writer.close();}finally{device.destroy?.();}
      const svg=buf.asString().replace(/<svg\b[^>]*>/,tag=>tag.replace(/\b(width|height)="([\d.]+)pt"/g,'$1="$2"'));
      if(!/<svg[\s>]/.test(svg)||!/<(?:path|use|image|rect|polygon|text|circle|ellipse|line|polyline)\b/.test(svg)||/<!DOCTYPE|<!ENTITY|<script\b|<foreignObject\b|<iframe\b|\bon[a-z]+\s*=|\b(?:href|xlink:href)\s*=\s*["']\s*(?!#|data:image\/)|url\(\s*["']?\s*(?!#)/i.test(svg)||Buffer.byteLength(svg)>32*1024*1024)throw Error('SVG needs raster fallback.');
      name=stem+'.svg';data=Buffer.from(svg);
     }finally{writer.destroy();buf.destroy();}
    }catch{pixels+=preview.getWidth()*preview.getHeight();if(pixels>64_000_000)fail('Page artwork exceeds the total pixel limit.');name=stem+'.png';data=Buffer.from(preview.asPNG());}
    bytes+=data.length;if(bytes>MAX_OUTPUT)fail('Page artwork exceeds 256 MB.');
    fs.writeFileSync(path.join(output,name),data,{flag:'wx'});files.push(name);
   }finally{preview.destroy();}
  }finally{page.destroy();}
 }
 return files;
}
async function convertEps(bytes){
 bytes=psData(bytes);if(!bytes.subarray(0,16).toString('ascii').startsWith('%!PS-Adobe-'))fail('Invalid EPS/PostScript header.');
 const bounds=epsBounds(bytes),w=bounds[2]-bounds[0],h=bounds[3]-bounds[1];
 const {initWGhostscript}=await import(new URL(entries.wghostscript,import.meta.url).href);
 const gs=await initWGhostscript();
 async function interpret(source){
  const converted=await gs.ops.psToPdf(new Uint8Array(source),{epsCrop:true});
  const pdf=converted instanceof Blob?new Uint8Array(await converted.arrayBuffer()):converted instanceof Uint8Array?converted:converted instanceof ArrayBuffer?new Uint8Array(converted):converted?.data instanceof Uint8Array?converted.data:null;
  if(!pdf||pdf.length>MAX_OUTPUT||Buffer.from(pdf.subarray(0,5)).toString()!=='%PDF-')fail('EPS interpreter did not return a valid PDF.');
  const doc=openPdf(pdf);if(doc.countPages()!==1){doc.destroy();fail('EPS must contain exactly one page.');}return doc;
 }
 function hasArtwork(p){
  const box=p.getBounds(),scale=Math.min(2,1024/Math.max(box[2]-box[0],box[3]-box[1]));
  const pix=p.toPixmap([scale,0,0,scale,0,0],mupdf.ColorSpace.DeviceRGB,true,false);
  try{return visiblePixels(pix);}finally{pix.destroy();}
 }
 // EPSCrop implementations differ in their handling of negative origins,
 // trailer bounding boxes and fractional HiResBoundingBox values. If the
 // converted page is wrong, retry with explicit page geometry and translation
 // before any artwork is discarded. Never crop an already clipped page.
 const near=(box)=>Math.abs(box[2]-box[0]-w)<=1&&Math.abs(box[3]-box[1]-h)<=1;
 let doc,page,box;
 function release(){page?.destroy();doc?.destroy();page=null;doc=null;}
 async function attempt(source){release();doc=await interpret(source);page=doc.loadPage(0);box=page.getBounds();return near(box)&&hasArtwork(page);}
 function normalized(){
  const pw=Math.ceil(w),ph=Math.ceil(h);
  const prefix='%!PS-Adobe-3.0 EPSF-3.0\n%%BoundingBox: 0 0 '+pw+' '+ph+'\n%%HiResBoundingBox: 0 0 '+w+' '+h+'\n%%EndComments\n<< /PageSize ['+w+' '+h+'] >> setpagedevice\n/ChompEPSsave save def\nuserdict begin /showpage {} def\n'+(-bounds[0])+' '+(-bounds[1])+' translate\n%%BeginDocument: artwork.eps\n';
  return Buffer.concat([Buffer.from(prefix),bytes,Buffer.from('\n%%EndDocument\nend\nChompEPSsave restore\nshowpage\n%%EOF\n')]);
 }
 let ok=false,lastError;
 try{ok=await attempt(bytes);}catch(e){lastError=e;}
 if(!ok){try{ok=await attempt(normalized());}catch(e){lastError=e;}}
 if(!ok){try{ok=await attempt(Buffer.concat([bytes,Buffer.from('\nshowpage\n')]));}catch(e){lastError=e;}}
 if(!ok){release();fail('EPS could not be rendered within its declared bounding box. '+(lastError?.message||'Check the artwork bounds and export settings.'));}
 const buf=new mupdf.Buffer(),writer=new mupdf.DocumentWriter(buf,'svg','');
 try{const device=writer.beginPage(box);page.run(device,mupdf.Matrix.identity);device.close();writer.endPage();writer.close();let svg=buf.asString();svg=svg.replace(/<svg\b[^>]*>/,tag=>tag.replace(/\b(width|height)="([\d.]+)pt"/g,'$1="$2"'));if(!/<svg[\s>]/.test(svg)||!/<(?:path|use|image|rect|polygon|text|circle|ellipse|line|polyline)\b/.test(svg)||Buffer.byteLength(svg)>MAX_OUTPUT)fail('EPS converter returned an invalid SVG.');
  fs.writeFileSync(path.join(output,'artwork.svg'),svg,{flag:'wx'});
 }finally{writer.destroy?.();buf.destroy?.();page.destroy?.();doc.destroy?.();}
 return ['artwork.svg'];
}
try{
 if(!['pdf','eps','ai'].includes(mode)||!input||!output)fail('Usage: node convert.mjs pdf|eps|ai input output-directory');
 if(!fs.statSync(input).isFile()||fs.statSync(input).size>MAX_INPUT)fail('Document exceeds 128 MB.');
 const bytes=fs.readFileSync(input);let files;
 if(mode==='eps')files=await convertEps(bytes);
 else if(mode==='ai'){
  if(bytes.subarray(0,5).toString()==='%PDF-'){const doc=openPdf(bytes);try{files=extractPageArtwork(doc);if(!files.length)fail('Illustrator file has no visible PDF-compatible artwork. Save with Create PDF Compatible File enabled.');}finally{doc.destroy();}}
  else if(psData(bytes).subarray(0,16).toString('ascii').startsWith('%!PS-Adobe-'))files=await convertEps(bytes);
  else fail('This Illustrator file has no supported PDF or PostScript content. Save with Create PDF Compatible File enabled.');
 }
 else{const doc=openPdf(bytes);try{files=extractPictures(doc);if(!files.length)files=extractPageArtwork(doc);}finally{doc.destroy?.();}}
 fs.writeFileSync(path.join(output,'result.json'),JSON.stringify({files}),{flag:'wx'});
}catch(error){console.error('Document conversion: '+String(error?.message||error).slice(0,500));process.exitCode=1;}
