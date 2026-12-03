// SPDX-License-Identifier: Apache-2.0
// Local container inspection only; no metadata values, signature verification or watermark inference.
export function inspectMetadata(bytes) {
  const b=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes);
  const kinds=new Set();
  const starts=(p,s,end=b.length)=>p+s.length<=end&&p>=0&&Array.from(s,(c,i)=>b[p+i]===c.charCodeAt(0)).every(Boolean);
  const ascii=(p,n)=>String.fromCharCode(...b.subarray(p,p+n));
  const v=new DataView(b.buffer,b.byteOffset,b.byteLength);
  let supported=true,complete=false,provenance=false;
  if(b.length>=8&&b[0]===137&&starts(1,"PNG\r\n\x1a\n")){
    let p=8;
    while(p+12<=b.length){
      const n=v.getUint32(p),type=ascii(p+4,4),end=p+12+n;
      if(end>b.length)break;
      if(type==="eXIf")kinds.add("EXIF");
      if(["tEXt","zTXt","iTXt"].includes(type)){
        const keyEnd=b.indexOf(0,p+8);
        if(keyEnd>=p+8&&keyEnd<p+8+n&&keyEnd-(p+8)<=79){
          const key=ascii(p+8,keyEnd-p-8);
          kinds.add(key==="XML:com.adobe.xmp"?"XMP":"Text");
        }
      }
      if(type==="caBX")provenance=true;
      p=end;if(type==="IEND"){complete=true;break;}
    }
  }else if(b.length>=2&&b[0]===255&&b[1]===216){
    let p=2;
    while(p<b.length){
      if(b[p++]!==255)break;
      while(p<b.length&&b[p]===255)p++;
      if(p>=b.length)break;
      const marker=b[p++];
      if(marker===0xda||marker===0xd9){complete=true;break;}
      if(marker===1||marker>=0xd0&&marker<=0xd7)continue;
      if(p+2>b.length)break;
      const n=v.getUint16(p),q=p+2,end=p+n;
      if(n<2||end>b.length)break;
      if(marker===0xe1&&starts(q,"Exif\0\0",end))kinds.add("EXIF");
      if(marker===0xe1&&(starts(q,"http://ns.adobe.com/xap/1.0/\0",end)||starts(q,"http://ns.adobe.com/xmp/extension/\0",end)))kinds.add("XMP");
      if(marker===0xed&&starts(q,"Photoshop 3.0\0",end))kinds.add("Photoshop/IPTC data");
      if(marker===0xfe)kinds.add("Comments");
      if(marker===0xeb&&starts(q,"JP",end))provenance=true;
      p=end;
    }
  }else if(b.length>=12&&starts(0,"RIFF")&&starts(8,"WEBP")){
    const end=v.getUint32(4,true)+8;
    if(end<=b.length&&end>=12){
      let p=12;
      while(p+8<=end){
        const type=ascii(p,4),n=v.getUint32(p+4,true),next=p+8+n+(n%2);
        if(next>end)break;
        if(type==="EXIF")kinds.add("EXIF");
        if(type==="XMP ")kinds.add("XMP");
        p=next;
      }
      complete=p===end;
    }
  }else supported=false;
  return {supported,complete,kinds:[...kinds],possibleProvenance:provenance};
}
