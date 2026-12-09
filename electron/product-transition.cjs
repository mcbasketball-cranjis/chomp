'use strict';
// Future product transition protocol. Nothing is offered until a published release
// is 3.0 or newer and contains verified v1 installers for the requested products.
const {REPO,newer,channelAllowsVersion}=require('./update-utils.cjs');
const fs=require('node:fs'),fsp=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto');
const {pipeline}=require('node:stream/promises');
const MAX=1024*1024*1024;
const products=Object.freeze([{id:'converter',label:'Chomp Convert',stem:'Converter'},{id:'editor',label:'Chomp',stem:'Editor'}]);
const versionPattern=/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-(?:alpha|beta|rc)\.[1-9]\d*)?$/;
function assetName(product,version,platform,arch){if(!versionPattern.test(version)||!products.includes(product))return null;const base='Chomp-Split-v1-'+product.stem+'-'+version;if(platform==='darwin'&&['x64','arm64'].includes(arch))return base+'-mac-'+arch+'.pkg';if(platform==='win32'&&arch==='x64')return base+'-win-x64-Setup.exe';return null;}
function selectSplitRelease(releases,platform,arch,installedVersion,channel='stable',allowedIds=products.map(p=>p.id)){
 const allowed=products.filter(p=>allowedIds.includes(p.id));if(!allowed.length)return null;
 const eligible=(Array.isArray(releases)?releases:[]).filter(r=>{const v=String(r?.tag_name||'').slice(1);return r?.tag_name==='v'+v&&versionPattern.test(v)&&Number(v.split('.')[0])>=3&&r.draft===false&&r.prerelease===/-(?:alpha|beta|rc)\./.test(v)&&channelAllowsVersion(v,channel)&&newer(v,installedVersion);}).sort((a,b)=>newer(a.tag_name,b.tag_name)?-1:newer(b.tag_name,a.tag_name)?1:0);
 const r=eligible[0];if(!r)return null;const version=r.tag_name.slice(1),assets=Array.isArray(r.assets)?r.assets:[],names=allowed.map(p=>assetName(p,version,platform,arch));if(!names.every(Boolean))return null;
 if(!assets.some(a=>names.includes(a.name)))return null;
 const verified=allowed.map((p,i)=>{const name=names[i],matches=assets.filter(a=>a.name===name);if(matches.length!==1)return null;const a=matches[0],url='https://github.com/'+REPO+'/releases/download/'+encodeURIComponent(r.tag_name)+'/'+encodeURIComponent(name),hash=/^sha256:([a-f0-9]{64})$/i.exec(a.digest||'');if(!hash||a.browser_download_url!==url||a.state!=='uploaded'||!Number.isSafeInteger(a.size)||a.size<1||a.size>MAX)return null;return {id:p.id,label:p.label,name,url,sha256:hash[1].toLowerCase(),size:a.size};});
 if(verified.some(p=>!p))throw Error('The product transition release is incomplete or could not be verified.');return {version,products:verified};
}
function releasesForTrack(releases,track){if(!Array.isArray(releases))throw Error('Invalid releases response.');return track==='legacy'?releases.filter(r=>/^v2\.7\.\d+(?:-(?:beta|rc)\.\d+)?$/.test(r?.tag_name||'')):releases;}
function chooseProducts(offer,ids){if(!offer||!Array.isArray(ids)||ids.length<1||ids.length>2||new Set(ids).size!==ids.length||ids.some(id=>!offer.products.some(p=>p.id===id)))throw Error('Select one or both offered products.');return offer.products.filter(p=>ids.includes(p.id));}
async function verifyProductFile(file,asset){const stat=await fsp.lstat(file);if(!stat.isFile()||stat.isSymbolicLink()||stat.size!==asset.size)throw Error('Installer size does not match the release.');const hash=crypto.createHash('sha256');for await(const bytes of fs.createReadStream(file))hash.update(bytes);if(hash.digest('hex')!==asset.sha256)throw Error('Installer checksum does not match the release.');}
async function stageProduct(root,asset,openUrl,onProgress){if(path.basename(asset.name)!==asset.name||!/^Chomp-Split-v1-[A-Za-z0-9.-]+-(?:mac-(?:arm64|x64)\.pkg|win-x64-Setup\.exe)$/.test(asset.name))throw Error('Invalid product installer name.');const file=path.join(root,asset.name);let count=0;try{const response=await openUrl(asset.url);response.on('data',chunk=>{count+=chunk.length;if(count>asset.size){response.destroy(Error('Installer exceeds expected size.'));return;}onProgress?.(count);});await pipeline(response,fs.createWriteStream(file,{flags:'wx',mode:0o600}));await verifyProductFile(file,asset);return file;}catch(error){await fsp.rm(file,{force:true}).catch(()=>{});throw error;}}
module.exports={products,assetName,selectSplitRelease,releasesForTrack,chooseProducts,verifyProductFile,stageProduct};
