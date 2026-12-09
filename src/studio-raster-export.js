import {encodeIco} from './ico.js';
import {pngResolution,jpegResolution} from './studio-new-document.js';
export async function exportRaster(canvas,{format,width=canvas.width,height=canvas.height,quality=90,dpi,sizes}){
 if(format==='ico')return {bytes:await encodeIco(canvas,sizes),width:256,height:256};
 if(!['png','jpg','webp'].includes(format)||!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width>4096||height>4096)throw Error('Invalid Studio raster export settings.');
 const c=document.createElement('canvas');c.width=width;c.height=height;const cx=c.getContext('2d');cx.imageSmoothingQuality='high';if(format==='jpg'){cx.fillStyle='#fff';cx.fillRect(0,0,width,height);}const s=Math.min(width/canvas.width,height/canvas.height);cx.drawImage(canvas,(width-canvas.width*s)/2,(height-canvas.height*s)/2,canvas.width*s,canvas.height*s);const type='image/'+(format==='jpg'?'jpeg':format),blob=await new Promise(resolve=>c.toBlob(resolve,type,quality/100));if(!blob||blob.type!==type)throw Error('Selected format could not be encoded.');let bytes=new Uint8Array(await blob.arrayBuffer());if(dpi&&format==='png')bytes=pngResolution(bytes,dpi);else if(dpi&&format==='jpg')bytes=jpegResolution(bytes,dpi);return {bytes,width,height};
}
