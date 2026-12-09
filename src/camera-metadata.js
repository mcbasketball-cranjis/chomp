// SPDX-License-Identifier: Apache-2.0
function readIsoExif(bytes){
 const b=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes),v=new DataView(b.buffer,b.byteOffset,b.byteLength);
 const str=(p,n)=>String.fromCharCode(...b.subarray(p,p+n));
 function boxes(start,end){
  const result=[];let p=start;
  while(p+8<=end&&result.length<10000){
   let size=v.getUint32(p),header=8;const type=str(p+4,4);
   if(size===1){if(p+16>end)return [];size=Number(v.getBigUint64(p+8));header=16;}
   else if(size===0)size=end-p;
   if(!Number.isSafeInteger(size)||size<header||size>end-p)return [];
   result.push({type,start:p+header,end:p+size});p+=size;
  }
  return p===end?result:[];
 }
 try{
  const top=boxes(0,b.length);
  if(!top.some(x=>x.type==='ftyp'))return null;
  const meta=top.find(x=>x.type==='meta');if(!meta||meta.end-meta.start<4)return null;
  const children=boxes(meta.start+4,meta.end),iinf=children.find(x=>x.type==='iinf'),iloc=children.find(x=>x.type==='iloc'),idat=children.find(x=>x.type==='idat');
  if(!iinf||!iloc||iinf.end-iinf.start<6||iloc.end-iloc.start<8)return null;
  const infoVersion=b[iinf.start];if(infoVersion>1)return null;
  const infos=boxes(iinf.start+4+(infoVersion===0?2:4),iinf.end),ids=[];
  for(const info of infos){
   if(info.type!=='infe'||info.end-info.start<12)continue;
   const version=b[info.start],p=info.start+4;
   if(version===2&&str(p+4,4)==='Exif')ids.push(v.getUint16(p));
   if(version===3&&p+10<=info.end&&str(p+6,4)==='Exif')ids.push(v.getUint32(p));
  }
  // Avoid assigning ambiguous metadata from a different image item.
  if(ids.length!==1)return null;
  const version=b[iloc.start];if(version>2)return null;
  let p=iloc.start+4;
  const offsetSize=b[p]>>4,lengthSize=b[p++]&15,baseSize=b[p]>>4,indexSize=version?b[p]&15:0;p++;
  if([offsetSize,lengthSize,baseSize,indexSize].some(n=>n>8))return null;
  function read(n){
   if(p+n>iloc.end)throw Error('truncated iloc');
   let value=0;for(let j=0;j<n;j++)value=value*256+b[p++];
   if(!Number.isSafeInteger(value))throw Error('invalid offset');return value;
  }
  const count=read(version===2?4:2);if(count>10000)return null;
  for(let j=0;j<count;j++){
   const id=read(version===2?4:2),method=version?read(2)&15:0,reference=read(2),base=read(baseSize),extents=read(2);
   if(extents>4096)return null;
   const pieces=[];let total=0;
   for(let k=0;k<extents;k++){
    if(version&&indexSize)read(indexSize);
    const offset=read(offsetSize),length=read(lengthSize);
    if(id!==ids[0])continue;
    if(reference!==0||method>1||(method===1&&!idat)||!length)return null;
    const origin=method===1?idat.start:0,limit=method===1?idat.end:b.length,start=origin+base+offset;
    if(!Number.isSafeInteger(start)||start<origin||length>limit-start||total+length>1048576)return null;
    pieces.push(b.subarray(start,start+length));total+=length;
   }
   if(id===ids[0]){
    if(total<12)return null;
    const joined=new Uint8Array(total);let at=0;for(const piece of pieces){joined.set(piece,at);at+=piece.length;}
    const tiff=4+new DataView(joined.buffer).getUint32(0);return tiff+8<=total?joined.subarray(tiff):null;
   }
  }
 }catch{return null;}
 return null;
}

export function readCameraMetadata(bytes){
 const b=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes),v=new DataView(b.buffer,b.byteOffset,b.byteLength);
 const match=(p,s,end=b.length)=>p>=0&&p+s.length<=end&&Array.from(s,(c,i)=>b[p+i]===c.charCodeAt(0)).every(Boolean);
 let t=null;
 if(b.length>=2&&b[0]===255&&b[1]===216){
  for(let p=2;p+4<=b.length;){if(b[p++]!==255)break;while(p<b.length&&b[p]===255)p++;if(p>=b.length)break;const m=b[p++];if(m===0xda||m===0xd9)break;if(m===1||(m>=0xd0&&m<=0xd7))continue;if(p+2>b.length)break;const n=v.getUint16(p),end=p+n;if(n<2||end>b.length)break;if(m===0xe1&&match(p+2,'Exif\0\0',end)){t=b.subarray(p+8,end);break;}p=end;}
 }else if(b.length>=8&&b[0]===137&&match(1,'PNG\r\n\x1a\n')){
  for(let p=8;p+12<=b.length;){const n=v.getUint32(p),end=p+12+n;if(end>b.length)break;if(match(p+4,'eXIf')){t=b.subarray(p+8,p+8+n);break;}p=end;}
 }else if(b.length>=12&&match(0,'RIFF')&&match(8,'WEBP')){
  const end=v.getUint32(4,true)+8;if(end>b.length)return {};for(let p=12;p+8<=end;){const n=v.getUint32(p+4,true),q=p+8,next=q+n+(n%2);if(next>end)break;if(match(p,'EXIF')){t=b.subarray(q+(match(q,'Exif\0\0',q+n)?6:0),q+n);break;}p=next;}
 }else if(b.length>=12&&match(4,'ftyp'))t=readIsoExif(b);
 if(!t||t.length<8)return {};
 const d=new DataView(t.buffer,t.byteOffset,t.byteLength),le=t[0]===73&&t[1]===73;if(!le&&!(t[0]===77&&t[1]===77))return {};
 const u16=p=>d.getUint16(p,le),u32=p=>d.getUint32(p,le);if(u16(2)!==42)return {};
 const result={},root={0x010f:'make',0x0110:'model',0x0131:'software',0x0132:'modified',0x010e:'description',0x013b:'creator',0x8298:'copyright',0x8769:'exifPointer'},exif={0x9003:'captured',0x9004:'digitized',0xa433:'lensMake',0xa434:'lensModel',0x920a:'focalLength',0x829d:'aperture',0x829a:'exposure',0x8827:'iso',0xa405:'focalLength35mm',0x9011:'offsetTime'};
 function scan(p,tags){if(!Number.isInteger(p)||p<8||p+2>t.length)return;const count=u16(p);if(count>4096||p+2+count*12>t.length)return;
  for(let j=0;j<count;j++){const e=p+2+j*12,tag=u16(e),name=tags[tag];if(!name)continue;const type=u16(e+2),n=u32(e+4),unit=({2:1,3:2,4:4,5:8})[type];if(!unit||n<1||n>8192)continue;const size=n*unit,q=size<=4?e+8:u32(e+8);if(q+size>t.length)continue;
   if(name==='exifPointer'){if(type===4&&n===1)result[name]=u32(q);continue;}
   if(type===2)result[name]=String.fromCharCode(...t.subarray(q,q+size)).replace(/\0.*$/s,'').trim().slice(0,4096);
   else if(n===1&&type===3)result[name]=u16(q);else if(n===1&&type===4)result[name]=u32(q);else if(n===1&&type===5&&u32(q+4)!==0)result[name]=u32(q)/u32(q+4);
  }
 }
 scan(u32(4),root);if(Number.isInteger(result.exifPointer))scan(result.exifPointer,exif);delete result.exifPointer;return result;
}
