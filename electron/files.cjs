const fs = require('node:fs/promises');
const path = require('node:path');
const supported = /\.(jpe?g|png|webp|avif|heic|heif|svg|ico)$/i;
const videoSupported = /\.(mp4|m4v|mov|mkv|webm|avi|mpg|mpeg|m2v|ts|mts|m2ts|3gp|3g2|ogv|flv|wmv|asf|vob|mxf|gif)$/i;
const mediaSupported = /\.(jpe?g|png|webp|avif|heic|heif|svg|ico|mp4|m4v|mov|mkv|webm|avi|mpg|mpeg|m2v|ts|mts|m2ts|3gp|3g2|ogv|flv|wmv|asf|vob|mxf|gif)$/i;
function safeStem(name) {
  return path.parse(path.basename(name)).name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/[. ]+$/g, '').slice(0, 120) || 'image';
}
async function saveUnique(folder, name, extension, bytes) {
  if (!['jpg', 'png', 'webp', 'avif', 'svg', 'ico'].includes(extension)) throw new Error('Unsupported output format.');
  const stem = safeStem(name) + '-compressed';
  for (let n = 0; n < 10000; n++) {
    const filename = `${stem}${n ? ` (${n})` : ''}.${extension}`;
    const target = path.join(folder, filename);
    try { await fs.writeFile(target, bytes, { flag: 'wx' }); return { filename, path: target }; }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
  }
  throw new Error('Too many files with the same name in this folder.');
}
function exportFilename(file,format){
  if(!['jpg','png','webp','avif','svg','ico','mp4','mkv','mov','webm','gif'].includes(format)||typeof file!=='string'||!path.isAbsolute(file))throw Error('Invalid export filename.');
  const extension=path.extname(file).slice(1).toLowerCase();
  if(!extension)return file+'.'+format;
  if(extension!==format&&!(format==='jpg'&&extension==='jpeg'))throw Error('Choose a filename ending in .'+format+'.');
  return file;
}
async function saveExact(file,format,bytes){
  const target=exportFilename(file,format);
  try{await fs.writeFile(target,bytes,{flag:'wx'});}
  catch(error){if(error.code==='EEXIST')throw Error('That filename already exists. Export again with a different name; existing files are protected.');throw error;}
  return {filename:path.basename(target),path:target};
}
module.exports = { supported, videoSupported, mediaSupported, safeStem, saveUnique, exportFilename, saveExact };
