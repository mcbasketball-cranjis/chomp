const fs=require('node:fs/promises'),path=require('node:path');
const REPO='https://github.com/mcbasketball-cranjis/chomp';
const links={project:REPO,releases:REPO+'/releases',source:REPO+'/tree/main',apache:'https://www.apache.org/licenses/LICENSE-2.0',agpl:'https://www.gnu.org/licenses/agpl-3.0.html',ffmpeg:'https://ffmpeg.org/legal.html',mupdf:'https://mupdf.com/releases/',ghostscript:'https://gitlab.com/wasmedia/wghostscript',jsquash:'https://github.com/jamsinclair/jSquash',electron:'https://www.electronjs.org/',squoosh:'https://github.com/GoogleChromeLabs/squoosh'};
const documents={application:'LICENSE',notices:'THIRD_PARTY_NOTICES.md',video:'docs/BUNDLED_FFMPEG.md',mozjpeg:'licenses/mozjpeg.md',webp:'licenses/webp.md',png:'licenses/png.md',avif:'licenses/libavif.txt',aom:'licenses/libaom.txt',patents:'licenses/libaom-PATENTS.txt',jsquashAvif:'licenses/jsquash-avif.txt'};
function aboutLink(key,version){if(key==='releaseSource'){if(!/^\d+\.\d+\.\d+(?:-beta\.[1-9]\d*)?$/.test(version))throw Error('Invalid release version.');return REPO+'/releases/tag/v'+version;}if(!Object.hasOwn(links,key))throw Error('Unknown project link.');return links[key];}
async function readAboutDocument(appPath,resources,key){
 let file;if(Object.hasOwn(documents,key))file=path.join(appPath,documents[key]);else if(key==='documentSource'){const candidates=[path.join(resources,'document-runtime','SOURCE.md'),path.join(appPath,'document-runtime','SOURCE.md')];file=candidates[0];try{await fs.access(file);}catch{file=candidates[1];}}
 else if(['mupdfLicense','ghostscriptLicense'].includes(key)){const name=key==='mupdfLicense'?'mupdf':'@wasmedia/wghostscript';const candidates=[path.join(resources,'document-runtime','node_modules',name),path.join(appPath,'vendor','document-runtime','node_modules',name)];for(const dir of candidates){try{const names=await fs.readdir(dir);const match=names.find(n=>/^licen[cs]e(?:\.(?:txt|md))?$/i.test(n));if(match){file=path.join(dir,match);break;}}catch{}}if(!file)throw Error('The local license text could not be found. See the upstream project or GNU AGPL link.');}
 else throw Error('Unknown license document.');
 const stat=await fs.stat(file);if(!stat.isFile()||stat.size>2*1024*1024)throw Error('License document is unavailable.');return fs.readFile(file,'utf8');
}
module.exports={aboutLink,readAboutDocument};
