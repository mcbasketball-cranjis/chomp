'use strict';
const path=require('node:path');
function createMacGlass({app,platform=process.platform,load=require}={}){
  let addon=null;
  if(platform==='darwin'){
    try{addon=load(app.isPackaged?path.join(process.resourcesPath,'chomp-glass.node'):path.join(app.getAppPath(),'build','chomp-glass.node'));}catch(e){console.warn('Native Liquid Glass unavailable:',e.message);}
  }
  let supported=false;try{supported=!!addon?.isSupported();}catch{}
  return {supported,setLoupe(win,payload){if(!supported||!win||win.isDestroyed()||!addon?.setLoupe)return false;try{const handle=win.getNativeWindowHandle();if(!payload)return addon.setLoupe(handle);const {x,y,size,png}=payload;const bounds=win.getContentBounds();if(!Number.isFinite(x)||!Number.isFinite(y)||size!==188||x<0||y<0||x+size>bounds.width+1||y+size>bounds.height+1||typeof png!=='string'||png.length>700000||!/^data:image\\/png;base64,[A-Za-z0-9+/=]+$/.test(png))return false;const bytes=Buffer.from(png.slice(22),'base64');if(bytes.length<24||bytes.length>512*1024||!bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))||bytes.readUInt32BE(16)!==376||bytes.readUInt32BE(20)!==376)return false;return addon.setLoupe(handle,x,y,size,bytes)===true;}catch{return false;}},apply(win){if(!supported||!win||win.isDestroyed())return false;try{return addon.apply(win.getNativeWindowHandle())===true;}catch(error){console.warn('Native Liquid Glass failed:',error.message);return false;}}};
}
module.exports={createMacGlass};
