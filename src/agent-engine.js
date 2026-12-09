import {createStudioRenderer} from './studio-renderer.js';
import {exportRaster} from './studio-raster-export.js';
import {decodeSvgBitmap} from './svg-input.js';
import {decodeIco} from './ico.js';
import {importVectorSvg} from './studio-svg.js';
import {decodeProject,encodeProject,validateProject} from './studio-project.js';
import {vectorSvg} from './studio-export.js';
const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});
const sourceFormat=name=>name.split('.').at(-1).toLowerCase().replace('jpeg','jpg');
let worker=null;
async function convert(bytes,job,format=job.format,editable=false){
 const source=sourceFormat(job.input);
 const bitmap=source==='svg'?await decodeSvgBitmap(bytes):source==='ico'?await decodeIco(bytes):null;
 worker??=new Worker(new URL('./codec.worker.js',import.meta.url),{type:'module'});
 return new Promise((resolve,reject)=>{
  worker.onmessage=e=>e.data.error?reject(Error(e.data.error)):resolve(e.data);worker.onerror=e=>{worker.terminate();worker=null;reject(Error(e.message||'Codec worker failed.'));};
  worker.postMessage({bytes,sourceFormat:source,format,quality:job.quality,maxSize:job.maxEdge||undefined,maxBytes:job.maxBytes,traceDetail:job.detail,traceOptions:{...job.traceOptions,mode:job.traceMode==='auto'?(job.traceOptions?.mode||'auto'):job.traceMode},traceEditable:editable,removeBackground:job.removeBackground===true,bgTolerance:job.bgTolerance??28,bgMode:job.bgMode??'edges',bgColor:job.bgColor??null,bitmap:bitmap||undefined,includeThumbnail:false},bitmap?[bitmap]:[]);
 });
}
const projectInfo=p=>({width:p.width,height:p.height,layers:p.layers.length});
function makeProject(result){return {format:'chomp-studio',version:1,width:result.width,height:result.height,layers:result.layers,assets:[]};}
async function createProject(bytes,job){
 if(job.vector||sourceFormat(job.input)==='svg'){
  const svg=sourceFormat(job.input)==='svg'?dec.decode(bytes):dec.decode((await convert(bytes,{...job,maxEdge:Math.min(job.maxEdge||4096,4096)},'svg',true)).bytes);
  return makeProject(importVectorSvg(svg));
 }
 const result=await convert(bytes,{...job,maxEdge:Math.min(job.maxEdge||4096,4096)},'png');
 if(result.width*result.height>16e6)throw Error('Image exceeds Studio project asset limit.');
 const blob=new Blob([result.bytes],{type:'image/png'}),png=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(blob);});
 return {format:'chomp-studio',version:1,width:result.width,height:result.height,layers:[{type:'image',name:job.input.split(/[\\/]/).at(-1).slice(0,300),x:0,y:0,w:result.width,h:result.height,opacity:1,image:1}],assets:[{id:1,width:result.width,height:result.height,png}]};
}
async function execute(job,input){
 if(job.op==='studio.create'){const p=await createProject(input,job);return {bytes:encodeProject(p),meta:projectInfo(p)};}
 if(job.op.startsWith('studio.')){
  const p=decodeProject(input);
  if(job.op==='studio.inspect')return {meta:{...projectInfo(p),items:p.layers.map((l,i)=>({i,type:l.type,name:l.name,x:l.x,y:l.y,w:l.w,h:l.h,opacity:l.opacity,...(l.hidden?{hidden:true}:{}),...(l.locked?{locked:true}:{})}))}};
  if(job.op==='studio.edit'){for(const {layer,set} of job.edits){const target=p.layers[layer];if(!target||target.locked)throw Error('Layer missing or locked: '+layer);Object.assign(target,structuredClone(set));}return {bytes:encodeProject(p),meta:projectInfo(p)};}
  if(job.op==='studio.export-raster'){const canvas=document.createElement('canvas');canvas.width=p.width;canvas.height=p.height;const images=new Map();try{for(const asset of p.assets){const bytes=Uint8Array.from(atob(asset.png.slice(22)),c=>c.charCodeAt(0));const im=await createImageBitmap(new Blob([bytes],{type:'image/png'}));if(im.width!==asset.width||im.height!==asset.height){im.close();throw Error('Project asset dimensions mismatch.');}images.set(asset.id,im);}await document.fonts.ready;createStudioRenderer({canvas,getImage:l=>images.get(l.image)}).renderComposition(p.layers);const scale=job.maxEdge?Math.min(1,job.maxEdge/Math.max(p.width,p.height)):1;const result=await exportRaster(canvas,{format:job.format,width:job.width??Math.max(1,Math.round(p.width*scale)),height:job.height??Math.max(1,Math.round(p.height*scale)),quality:job.quality,dpi:p.documentInfo?.dpi});return {bytes:result.bytes,meta:{width:result.width,height:result.height,layers:p.layers.length}};}finally{for(const im of images.values())im.close();}}
  if(job.op==='studio.export-svg'){validateProject(p);if(p.layers.some(l=>!l.hidden&&l.type==='image'))throw Error('SVG export requires vector-only visible artwork.');return {bytes:enc.encode(vectorSvg(p.layers,p.width,p.height)),meta:projectInfo(p)};}
 }
 const result=await convert(input,job);return {bytes:result.bytes,meta:{width:result.width,height:result.height}};
}
async function run(){for(;;){const next=await window.chompAgent.next();if(!next)return;let result;try{result=await execute(next.job,next.input);}catch(e){result={error:e.message||'Processing failed.'};}await window.chompAgent.complete(result);}}
run().catch(error=>console.error('Agent execution stopped:',error.message));
