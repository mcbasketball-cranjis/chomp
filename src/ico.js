// Windows ICO directory and PNG-backed frame support, no native dependencies.
const PNG=[137,80,78,71,13,10,26,10];
export function icoFrames(bytes){
  if(!(bytes instanceof Uint8Array)||bytes.length<6)throw Error('Invalid ICO file.');
  const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),n=v.getUint16(4,true);
  if(v.getUint16(0,true)!==0||v.getUint16(2,true)!==1||!n||n>256||6+n*16>bytes.length)throw Error('Invalid ICO directory.');
  return Array.from({length:n},(_,i)=>{
    const at=6+i*16,w=bytes[at]||256,h=bytes[at+1]||256,len=v.getUint32(at+8,true),offset=v.getUint32(at+12,true);
    if(!len||offset<6+n*16||offset+len>bytes.length)throw Error('Invalid ICO frame.');
    const data=bytes.subarray(offset,offset+len);
    return {width:w,height:h,bits:v.getUint16(at+6,true),data,png:PNG.every((b,j)=>data[j]===b),entry:bytes.slice(at,at+16)};
  });
}
export function packIco(frames){
  if(!frames.length||frames.length>256)throw Error('Invalid icon frame count.');
  let length=6+frames.length*16;
  for(const f of frames){if(!Number.isInteger(f.width)||!Number.isInteger(f.height)||f.width<1||f.height<1||f.width>256||f.height>256||!(f.data instanceof Uint8Array)||!f.data.length)throw Error('Invalid icon frame.');length+=f.data.length;}
  if(length>64*1024*1024)throw Error('Icon exceeds size limit.');
  const out=new Uint8Array(length),v=new DataView(out.buffer);v.setUint16(2,1,true);v.setUint16(4,frames.length,true);let offset=6+frames.length*16;
  frames.forEach((f,i)=>{const at=6+i*16;if(f.entry)out.set(f.entry,at);else{out[at]=f.width===256?0:f.width;out[at+1]=f.height===256?0:f.height;v.setUint16(at+4,1,true);v.setUint16(at+6,32,true);}
    v.setUint32(at+8,f.data.length,true);v.setUint32(at+12,offset,true);out.set(f.data,offset);offset+=f.data.length;});return out;
}
export async function decodeIco(bytes){
  const frames=icoFrames(bytes).sort((a,b)=>b.width*b.height-a.width*a.height||b.bits-a.bits);
  for(const frame of frames){
    const blob=new Blob([frame.png?frame.data:packIco([frame])],{type:frame.png?'image/png':'image/x-icon'});
    try{if(frame.png)return await createImageBitmap(blob);const url=URL.createObjectURL(blob);try{const image=new Image();image.src=url;await image.decode();return await createImageBitmap(image);}finally{URL.revokeObjectURL(url);}}catch{}
  }
  throw Error('No supported image frame in this icon.');
}
export async function encodeIco(canvas,sizes=[16,24,32,48,64,128,256]){
  const frames=[];
  for(const size of sizes){
    const c=typeof document==='undefined'?new OffscreenCanvas(size,size):document.createElement('canvas');c.width=c.height=size;const ctx=c.getContext('2d');ctx.imageSmoothingQuality='high';
    const factor=Math.min(size/canvas.width,size/canvas.height),w=canvas.width*factor,h=canvas.height*factor;ctx.drawImage(canvas,(size-w)/2,(size-h)/2,w,h);
    const blob=c.convertToBlob?await c.convertToBlob({type:'image/png'}):await new Promise(resolve=>c.toBlob(resolve,'image/png'));if(!blob)throw Error('Icon encoding failed.');
    frames.push({width:size,height:size,data:new Uint8Array(await blob.arrayBuffer())});
  }return packIco(frames);
}
