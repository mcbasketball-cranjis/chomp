'use strict';
const MAX_TEXT=2e6,MAX_IMAGE=64*1024*1024;
const svgText=s=>typeof s==='string'&&s.length<=MAX_TEXT&&/<svg[\s>][\s\S]*?(?:<\/svg\s*>|\/\s*>)/i.test(s)&&!/<!DOCTYPE|<!ENTITY/i.test(s);
const clipboardKind=type=>{const t=type.toLowerCase().trim(),raw=t.match(/^electron application\/osclipboard;\s*format="([^"]+)"$/)?.[1]||t.replace(/^web /,'').split(';')[0].trim();if(['image/svg+xml','image/svg','application/svg+xml','public.svg-image','public.svg','svg','svg image','com.adobe.svg'].includes(raw))return 'svg';if(['application/pdf','public.pdf','pdf','adobe pdf','com.adobe.pdf'].includes(raw))return 'pdf';if(['text/plain','text/html','image/png','image/jpeg','image/webp','image/bmp','image/tiff'].includes(t))return t;return null;};
function decodeSvg(bytes){const b=Buffer.from(bytes);let s;if(b[0]===255&&b[1]===254)s=b.subarray(2).toString('utf16le');else if(b[0]===254&&b[1]===255){const copy=Buffer.from(b.subarray(2));if(copy.length%2)return '';s=copy.swap16().toString('utf16le');}else s=b.toString('utf8');return s.replace(/^\uFEFF/,'').replace(/\0+$/,'');}
function registerClipboard(handle,{clipboard,ClipboardItem,nativeImage,convertPdf}){
 let pending=Promise.resolve();
 handle('studio-write-clipboard',payload=>{
  const text=payload?.text,png=payload?.png;if(typeof text!=='string'||text.length>MAX_TEXT||typeof png!=='string'||png.length>MAX_IMAGE||!png.startsWith('data:image/png;base64,'))throw Error('Invalid Studio clipboard payload.');
  const bytes=Buffer.from(png.slice(22),'base64');if(bytes.length<24||!bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))||!bytes.readUInt32BE(16)||!bytes.readUInt32BE(20)||bytes.readUInt32BE(16)*bytes.readUInt32BE(20)>16e6)throw Error('Clipboard image exceeds Studio limits.');
  const image=nativeImage.createFromBuffer(bytes);if(image.isEmpty())throw Error('Invalid Studio clipboard image.');
  const write=async()=>{const data={'text/plain':text,'image/png':new Blob([new Uint8Array(bytes)],{type:'image/png'})};if(svgText(text))data['image/svg+xml']=new Blob([text],{type:'image/svg+xml'});if(typeof ClipboardItem==='function')await clipboard.write([new ClipboardItem(data)]);else await clipboard.write({text,image});return true;};
  pending=pending.catch(()=>{}).then(write);return pending;
 });
 handle('studio-read-clipboard',async()=>{
  await pending.catch(()=>{});
  if(typeof ClipboardItem==='function'){
   const items=await clipboard.read();let text='',svg='',html='',png=null,pdf=null,vectorError='';
   for(const item of items){for(const type of item.types){const kind=clipboardKind(type);if(!kind)continue;
     try{const blob=await item.getType(type);if(!blob||typeof blob.arrayBuffer!=='function')continue;
      if(kind==='pdf'){if(!pdf&&blob.size<=MAX_IMAGE){const bytes=Buffer.from(await blob.arrayBuffer());if(bytes.subarray(0,5).toString()==='%PDF-')pdf=bytes;}continue;}
      if(kind==='text/plain'||kind==='text/html'||kind==='svg'){if(blob.size>MAX_TEXT)continue;const value=decodeSvg(await blob.arrayBuffer());if(kind==='text/plain'&&!text)text=value;else if(kind==='text/html'&&!html)html=value;else if(svgText(value)&&!svg)svg=value;}
      else if(!png&&blob.size<=MAX_IMAGE){const bytes=Buffer.from(await blob.arrayBuffer()),image=nativeImage.createFromBuffer(bytes);if(image.isEmpty())continue;const {width,height}=image.getSize();if(width*height>16e6){vectorError='Clipboard raster preview exceeds Studio limits.';continue;}const encoded=image.toPNG();if(encoded.length<=MAX_IMAGE)png=new Uint8Array(encoded);}
     }catch(error){if(kind==='svg'||kind==='pdf')vectorError=error.message;}
   }}
   if(!svg&&svgText(text))svg=text;
   if(!svg&&!svgText(html)&&pdf){try{if(!convertPdf)throw Error('PDF clipboard conversion is unavailable.');const converted=await convertPdf(pdf);if(converted.svg&&svgText(converted.svg))svg=converted.svg;else if(converted.png){png=converted.png;vectorError='The PDF clipboard artwork requires raster import.';}else throw Error('PDF clipboard contains no supported artwork.');}catch(error){vectorError=error.message;}}
   return svg||png||text||html||vectorError?{...(svg?{svg}:{}),...(png?{png}:{}),text,html,...(vectorError&&!svg?{vectorError}:{})}:null;
  }
  const formats=typeof clipboard.availableFormats==='function'?await clipboard.availableFormats():[];let svg='';
  for(const format of Array.isArray(formats)?formats:[]){if(!/^(image\/svg\+xml|public\.svg-image|public\.svg|SVG)$/i.test(format))continue;try{const b=await clipboard.readBuffer(format);if(b.length<=MAX_TEXT&&svgText(b.toString('utf8')))svg=b.toString('utf8');}catch{}}
  const plain=await clipboard.readText(),text=typeof plain==='string'&&plain.length<=MAX_TEXT?plain:'';if(!svg&&svgText(text))svg=text;
  const image=await clipboard.readImage();let png=null;if(!image.isEmpty()){const {width,height}=image.getSize();if(width*height>16e6)throw Error('Clipboard image exceeds Studio limits.');const b=image.toPNG();if(b.length<=MAX_IMAGE)png=new Uint8Array(b);}
  return svg||png||text?{...(svg?{svg}:{}),...(png?{png}:{}),text}:null;
 });
}
module.exports={registerClipboard};
