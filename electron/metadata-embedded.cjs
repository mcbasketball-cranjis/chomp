'use strict';
// SPDX-License-Identifier: Apache-2.0
const {createSidecar}=require('./metadata-sidecar.cjs');
const rootFields={cameraMake:0x010f,cameraModel:0x0110,description:0x010e,creator:0x013b,copyright:0x8298};
const exifFields={cameraLensMake:[0xa433,2],cameraLensModel:[0xa434,2],cameraFocalLength:[0x920a,5],cameraFocalLength35mm:[0xa405,3],cameraAperture:[0x829d,5],cameraExposure:[0x829a,5],cameraISO:[0x8827,3],cameraCaptured:[0x9003,2],cameraOffset:[0x9011,2]};
function editTiff(original,fields){
 const src=original?Buffer.from(original):Buffer.from([73,73,42,0,0,0,0,0]);
 if(src.length<8||!['II','MM'].includes(src.toString('ascii',0,2)))throw Error('Unsupported EXIF structure.');
 const le=src[0]===73;
 const read16=(b,p)=>le?b.readUInt16LE(p):b.readUInt16BE(p);
 const read32=(b,p)=>le?b.readUInt32LE(p):b.readUInt32BE(p);
 const put16=(b,n,p)=>le?b.writeUInt16LE(n,p):b.writeUInt16BE(n,p);
 const put32=(b,n,p)=>le?b.writeUInt32LE(n,p):b.writeUInt32BE(n,p);
 if(read16(src,2)!==42)throw Error('Unsupported EXIF TIFF version.');
 function directory(p){
  if(!p)return {entries:new Map(),next:0};
  if(p<8||p+2>src.length)throw Error('Invalid EXIF directory.');
  const n=read16(src,p),end=p+2+n*12;
  if(n>4096||end+4>src.length)throw Error('Invalid EXIF directory size.');
  const entries=new Map();
  for(let i=0;i<n;i++){const e=src.subarray(p+2+i*12,p+14+i*12),tag=read16(e,0);if(entries.has(tag))throw Error('Duplicate EXIF tags.');entries.set(tag,Buffer.from(e));}
  return {entries,next:read32(src,end)};
 }
 const root=directory(read32(src,4)),ptr=root.entries.get(0x8769);
 if(ptr&&(read16(ptr,2)!==4||read32(ptr,4)!==1))throw Error('Invalid EXIF pointer.');
 const exif=directory(ptr?read32(ptr,8):0);
 const parts=[Buffer.from(src)];let offset=src.length;
 function append(b){if(offset%2){parts.push(Buffer.alloc(1));offset++;}const at=offset;parts.push(b);offset+=b.length;if(offset>65527)throw Error('EXIF exceeds JPEG segment capacity.');return at;}
 function record(tag,type,count,payload){
  const e=Buffer.alloc(12);put16(e,tag,0);put16(e,type,2);put32(e,count,4);
  if(payload.length<=4)payload.copy(e,8);else put32(e,append(payload),8);return e;
 }
 function set(dir,key,tag,type){
  if(!Object.hasOwn(fields,key)||!fields[key].trim())return;
  const val=fields[key].trim();let payload,count=1;
  if(type===2){
   if(/[^\x20-\x7e]/.test(val))throw Error('Embedded EXIF text must be printable ASCII; use XMP for Unicode.');
   if(key==='cameraCaptured'&&!/^\d{4}:\d{2}:\d{2} \d{2}:\d{2}:\d{2}$/.test(val))throw Error('Use YYYY:MM:DD HH:MM:SS for EXIF capture time.');
   if(key==='cameraOffset'&&!/^[+-](?:0\d|1[0-4]):[0-5]\d$/.test(val))throw Error('Use +HH:MM or -HH:MM for EXIF time zone.');
   payload=Buffer.from(val+'\0','ascii');count=payload.length;
  }else if(type===3){
   const n=Number(val);if(!Number.isInteger(n)||n<1||n>65535)throw Error('EXIF integer must be between 1 and 65535.');payload=Buffer.alloc(2);put16(payload,n,0);
  }else{
   const [num,den='1']=val.split('/');let n=Number(num),d=Number(den);
   if(!val.includes('/')){d=100000;n=Math.round(n*d);}
   if(!Number.isInteger(n)||!Number.isInteger(d)||n<1||d<1||n>0xffffffff||d>0xffffffff)throw Error('Invalid EXIF rational.');
   const gcd=(a,b)=>b?gcd(b,a%b):a;const g=gcd(n,d);n/=g;d/=g;
   payload=Buffer.alloc(8);put32(payload,n,0);put32(payload,d,4);
  }
  dir.entries.set(tag,record(tag,type,count,payload));
 }
 for(const [key,tag] of Object.entries(rootFields))set(root,key,tag,2);
 for(const [key,[tag,type]] of Object.entries(exifFields))set(exif,key,tag,type);
 function writeDir(dir){
  const list=[...dir.entries].sort((a,b)=>a[0]-b[0]);
  const b=Buffer.alloc(2+list.length*12+4);put16(b,list.length,0);
  list.forEach(([,e],i)=>e.copy(b,2+i*12));put32(b,dir.next,2+list.length*12);return append(b);
 }
 if(exif.entries.size){const at=writeDir(exif),p=Buffer.alloc(4);put32(p,at,0);root.entries.set(0x8769,record(0x8769,4,1,p));}
 const at=writeDir(root);put32(parts[0],at,4);return Buffer.concat(parts);
}
function editJpegExif(input,fields){
 createSidecar(fields);
 const b=Buffer.from(input);if(b.length<4||b[0]!==255||b[1]!==216)throw Error('Not a JPEG image.');
 let p=2,found=null,insert=2,valid=false;
 while(p+2<=b.length){
  const start=p;if(b[p++]!==255)throw Error('Invalid JPEG header.');
  while(p<b.length&&b[p]===255)p++;if(p>=b.length)break;
  const m=b[p++];if(m===0xda||m===0xd9){valid=true;break;}
  if(m===1||(m>=0xd0&&m<=0xd7))continue;
  if(p+2>b.length)throw Error('Truncated JPEG segment.');
  const len=b.readUInt16BE(p),end=p+len;if(len<2||end>b.length)throw Error('Invalid JPEG segment size.');
  if(m===0xe0&&start===insert)insert=end;
  // Do not edit files containing a recognized signed content credentials manifest.
  if(m===0xeb&&b.toString('ascii',p+2,p+4)==='JP')throw Error('JPEG has a possible signed provenance manifest; use an XMP sidecar instead.');
  if(m===0xe1&&b.toString('binary',p+2,p+8)==='Exif\0\0'){if(found)throw Error('Multiple EXIF segments are unsupported.');found={start,end,tiff:b.subarray(p+8,end)};}
  p=end;
 }
 if(!valid)throw Error('Incomplete JPEG header.');
 const tiff=editTiff(found?.tiff,fields),header=Buffer.alloc(10);
 header[0]=255;header[1]=225;header.writeUInt16BE(tiff.length+8,2);header.write('Exif\0\0',4,'binary');
 return Buffer.concat([b.subarray(0,found?.start??insert),header,tiff,b.subarray(found?.end??insert)]);
}
module.exports={editJpegExif};
