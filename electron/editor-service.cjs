'use strict';
const fs=require('node:fs/promises'),path=require('node:path');
// Editor file and clipboard operations are independent of the conversion queue.
function registerEditorHandlers(handle,{dialog,clipboard,nativeImage,getWindow,operations,isBusy}){
  handle('studio-write-clipboard',payload=>{const text=payload?.text,png=payload?.png;if(typeof text!=='string'||text.length>2e6||typeof png!=='string'||png.length>64*1024*1024||!png.startsWith('data:image/png;base64,'))throw Error('Invalid Studio clipboard payload.');const bytes=Buffer.from(png.slice(22),'base64');if(bytes.length<24||!bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))||bytes.readUInt32BE(16)*bytes.readUInt32BE(20)>16e6)throw Error('Clipboard image exceeds Studio limits.');const image=nativeImage.createFromBuffer(bytes);if(image.isEmpty())throw Error('Invalid Studio clipboard image.');clipboard.write({text,image});});
  handle('studio-read-clipboard',()=>{for(const format of clipboard.availableFormats()){if(!/^(image\/svg\+xml|public\.svg-image|public\.svg|SVG)$/i.test(format))continue;const b=clipboard.readBuffer(format);if(b.length&&b.length<=2e6){const svg=b.toString('utf8');if(/<svg[\s>]/i.test(svg))return {svg};}}const plain=clipboard.readText();if(plain.length<=2e6&&/^\s*(?:<\?xml[^>]*>\s*)?<svg[\s>]/i.test(plain))return {svg:plain,text:plain};const image=clipboard.readImage();if(!image.isEmpty()){const {width,height}=image.getSize();if(width*height>16e6)throw Error('Clipboard image exceeds Studio limits.');const png=image.toPNG();if(png.length<=64*1024*1024)return {png:new Uint8Array(png),text:plain.length<=2e6?plain:''};}return null;});
  handle('studio-save-project',async bytes=>{
    if(isBusy()||operations.writes)throw Error('Finish the current operation first.');
    if(!(bytes instanceof Uint8Array)||bytes.length>128*1024*1024||bytes.length<20)throw Error('Invalid project.');
    operations.writes++;
    try{const target=await dialog.showSaveDialog(getWindow(),{title:'Save editable Chomp project',defaultPath:'Artwork.chomp',filters:[{name:'Chomp Studio project',extensions:['chomp']}]});
      if(target.canceled||!target.filePath)return false;
      if(path.extname(target.filePath).toLowerCase()!=='.chomp')throw Error('Choose a .chomp filename.');
      await fs.writeFile(target.filePath,bytes,{flag:'wx'});return true;
    }finally{operations.writes--;}
  });
  handle('studio-save',async ({format,bytes}={})=>{
    if(isBusy()||operations.writes)throw Error('Finish the current operation first.');
    if(!(bytes instanceof Uint8Array)||bytes.length<8||bytes.length>128*1024*1024)throw Error('Invalid artwork export.');
    const b=Buffer.from(bytes),formats={png:['PNG image','png'],jpg:['JPEG image','jpg'],webp:['WebP image','webp'],ico:['Windows icon','ico'],svg:['SVG artwork','svg']};
    if(!Object.hasOwn(formats,format))throw Error('Unsupported export format.');
    const valid=format==='png'?b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):format==='jpg'?b[0]===255&&b[1]===216:format==='webp'?b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP':format==='ico'?b[0]===0&&b[1]===0&&b[2]===1&&b[3]===0&&b.readUInt16LE(4)>0: b.toString('utf8',0,64).startsWith('<svg ');
    if(!valid)throw Error('Artwork does not match the selected format.');
    operations.writes++;
    try{const [name,ext]=formats[format],target=await dialog.showSaveDialog(getWindow(),{title:'Export Chomp Studio artwork',defaultPath:'Artwork.'+ext,filters:[{name,extensions:[ext]}]});
    if(target.canceled||!target.filePath)return false;
    if(path.extname(target.filePath).toLowerCase()!=='.'+ext)throw Error('Choose a '+ext.toUpperCase()+' filename.');
    await fs.writeFile(target.filePath,bytes,{flag:'wx'});return true;}finally{operations.writes--;}
  });

}
module.exports={registerEditorHandlers};
