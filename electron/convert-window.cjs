'use strict';
// Convert has no floating native artwork panels. Keep its window on Electron's
// ordinary opaque compositor, including on macOS ARM, and use the packaged
// brand bitmap rather than invoking the system Icon Services at startup.
const path=require('node:path');
function convertWindowMaterial(dark){return {transparent:false,backgroundColor:dark?'#101e25':'#f1f8f7'};}
function convertBrandPath({isPackaged,resourcesPath,appPath}){return isPackaged?path.join(resourcesPath,'mac-brand','chompicon.png'):path.join(appPath,'assets','icon-source.png');}
async function convertBrandIcon({app,resourcesPath,readFile,nativeImage,platform=process.platform}){if(platform!=='darwin')return null;try{const filename=convertBrandPath({isPackaged:app.isPackaged,resourcesPath,appPath:app.getAppPath()});const image=nativeImage.createFromBuffer(await readFile(filename));return image.isEmpty()?null:image.toDataURL();}catch{return null;}}
module.exports={convertWindowMaterial,convertBrandPath,convertBrandIcon};
