'use strict';
const path=require('node:path');
function createMacGlass({app,platform=process.platform,load=require}={}){
  let addon=null;
  if(platform==='darwin'){
    try{addon=load(app.isPackaged?path.join(process.resourcesPath,'chomp-glass.node'):path.join(app.getAppPath(),'build','chomp-glass.node'));}catch(e){console.warn('Native Liquid Glass unavailable:',e.message);}
  }
  let supported=false;try{supported=!!addon?.isSupported();}catch{}
  return {supported,apply(win){if(!supported||!win||win.isDestroyed())return false;try{return addon.apply(win.getNativeWindowHandle())===true;}catch(error){console.warn('Native Liquid Glass failed:',error.message);return false;}}};
}
module.exports={createMacGlass};
