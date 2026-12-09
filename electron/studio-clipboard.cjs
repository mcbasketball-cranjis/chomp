'use strict';
const MAX_TEXT=2e6,MAX_IMAGE=64*1024*1024;
const svgText=s=>typeof s==='string'&&s.length<=MAX_TEXT&&/^\s*(?:<\?xml[^>]*>\s*)?<svg[\s>]/i.test(s);
function registerClipboard(handle,{clipboard,ClipboardItem,nativeImage}){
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
   const items=await clipboard.read();let text='',svg='',html='',png=null;
   for(const item of items){for(const type of item.types){if(!['text/plain','text/html','image/png','image/jpeg','image/webp','image/bmp','image/tiff','image/svg+xml'].includes(type)&&!/^electron application\/osclipboard;format="(?:public\.svg-image|public\.svg|SVG|image\/svg\+xml)"$/i.test(type))continue;
     try{const blob=await item.getType(type);if(!blob||typeof blob.arrayBuffer!=='function')continue;
      if(type==='text/plain'||type==='text/html'||type==='image/svg+xml'||type.startsWith('electron application/')){if(blob.size>MAX_TEXT)continue;const value=await blob.text();if(type==='text/plain'&&!text)text=value;else if(type==='text/html'&&!html)html=value;else if(svgText(value)&&!svg)svg=value;}
      else if(!png&&blob.size<=MAX_IMAGE){const bytes=Buffer.from(await blob.arrayBuffer()),image=nativeImage.createFromBuffer(bytes);if(image.isEmpty())continue;const {width,height}=image.getSize();if(width*height>16e6)throw Error('Clipboard image exceeds Studio limits.');const encoded=image.toPNG();if(encoded.length<=MAX_IMAGE)png=new Uint8Array(encoded);}
     }catch(error){if(error.message==='Clipboard image exceeds Studio limits.')throw error;}
   }}
   if(!svg&&svgText(text))svg=text;return svg||png||text||html?{...(svg?{svg}:{}),...(png?{png}:{}),text,html}:null;
  }
  const formats=typeof clipboard.availableFormats==='function'?await clipboard.availableFormats():[];let svg='';
  for(const format of Array.isArray(formats)?formats:[]){if(!/^(image\/svg\+xml|public\.svg-image|public\.svg|SVG)$/i.test(format))continue;try{const b=await clipboard.readBuffer(format);if(b.length<=MAX_TEXT&&svgText(b.toString('utf8')))svg=b.toString('utf8');}catch{}}
  const plain=await clipboard.readText(),text=typeof plain==='string'&&plain.length<=MAX_TEXT?plain:'';if(!svg&&svgText(text))svg=text;
  const image=await clipboard.readImage();let png=null;if(!image.isEmpty()){const {width,height}=image.getSize();if(width*height>16e6)throw Error('Clipboard image exceeds Studio limits.');const b=image.toPNG();if(b.length<=MAX_IMAGE)png=new Uint8Array(b);}
  return svg||png||text?{...(svg?{svg}:{}),...(png?{png}:{}),text}:null;
 });
}
module.exports={registerClipboard};
