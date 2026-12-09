'use strict';

const REPO = 'mcbasketball-cranjis/chomp';
const API_URL = 'https://api.github.com/repos/' + REPO + '/releases/latest';
const RELEASE_BASE = 'https://github.com/' + REPO + '/releases/download/';

const LIST_URL='https://api.github.com/repos/'+REPO+'/releases?per_page=100';
function parts(value){
  const m=/^(?:v)?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-(alpha|beta|rc)\.([1-9]\d*))?$/.exec(String(value));
  if(!m)return null;const numbers=m.slice(1,4).map(Number),stage=m[4]||null,beta=m[5]===undefined?null:Number(m[5]);if(!numbers.every(Number.isSafeInteger)||beta!==null&&!Number.isSafeInteger(beta))return null;
  return {numbers,beta,stage,label:numbers.join('.')+(beta===null?'':'-'+stage+'.'+beta)};
}
function compare(a,b){for(let i=0;i<3;i++)if(a.numbers[i]!==b.numbers[i])return a.numbers[i]>b.numbers[i]?1:-1;if(a.stage!==b.stage){const rank={alpha:0,beta:1,rc:2};return (a.stage===null?3:rank[a.stage])>(b.stage===null?3:rank[b.stage])?1:-1;}if(a.beta===b.beta)return 0;return a.beta>b.beta?1:-1;}
function normalizeChannel(value){return ['stable','beta','alpha'].includes(value)?value:'stable';}
function channelAllowsVersion(version,channel='stable'){const v=parts(version);return !!v&&(v.stage===null||channel==='alpha'||(channel==='beta'&&v.stage!=='alpha'));}
function newer(remote,local){const a=parts(remote),b=parts(local);return !!(a&&b&&compare(a,b)>0);}
function expectedAsset(platform,arch,version){const v=parts(version);if(!v||!['arm64','x64'].includes(arch))return null;if(platform==='darwin')return 'Chomp-'+v.label+'-mac-'+arch+'.dmg';if(platform==='win32'&&arch==='x64')return 'Chomp-'+v.label+'-win-x64-Setup.exe';return null;}
function verifiedChannelRelease(release,platform,arch,currentVersion,channel='stable'){
  const v=parts(release?.tag_name);if(!v||release.tag_name!=='v'+v.label||release.draft!==false||release.prerelease!==(v.beta!==null)||!channelAllowsVersion(v.label,channel)||!newer(v.label,currentVersion))return null;
  const filename=expectedAsset(platform,arch,v.label);if(!filename)return null;
  const asset=Array.isArray(release.assets)?release.assets.find(a=>a.name===filename):null;
  const url=RELEASE_BASE+encodeURIComponent(release.tag_name)+'/'+encodeURIComponent(filename);
  if(!asset||asset.browser_download_url!==url||!Number.isSafeInteger(asset.size)||asset.size<1||!/^sha256:[a-f0-9]{64}$/i.test(asset.digest||''))return null;
  return {version:v.label,url,filename,prerelease:v.beta!==null};
}
function selectChannelRelease(releases,platform,arch,currentVersion,channel='stable'){
  if(!Array.isArray(releases))throw Error('Invalid GitHub releases response.');
  return releases.map(r=>verifiedChannelRelease(r,platform,arch,currentVersion,channel)).filter(Boolean).sort((a,b)=>compare(parts(b.version),parts(a.version)))[0]||null;
}
function verifiedRelease(release, platform, arch, currentVersion) {
  if (!release || release.draft || release.prerelease || parts(release.tag_name)?.beta!==null || !newer(release.tag_name, currentVersion)) return null;
  const version = release.tag_name.replace(/^v/, '');
  const filename = expectedAsset(platform, arch, version);
  if (!filename) return null;
  const asset = Array.isArray(release.assets) ? release.assets.find(item => item.name === filename) : null;
  const url = RELEASE_BASE + encodeURIComponent(release.tag_name) + '/' + encodeURIComponent(filename);
  if (!asset || asset.browser_download_url !== url || !(asset.size > 0)) return null;
  return { version, url, filename };
}

// macOS currently uses a custom verified ZIP installer instead of Squirrel.Mac:
// ad-hoc signatures cannot establish a stable Apple Team ID for Squirrel updates.
function verifiedMacRelease(release, arch, currentVersion, channel='stable') {
  const v=parts(release?.tag_name);
  if(!v||release.tag_name!=='v'+v.label||release.draft!==false||release.prerelease!==(v.beta!==null)||!channelAllowsVersion(v.label,channel)||!newer(v.label,currentVersion))return null;
  if (!['x64','arm64'].includes(arch)) return null;
  const version = release.tag_name.replace(/^v/, '');
  const filename = `Chomp-${version}-mac-${arch}.zip`;
  const url = RELEASE_BASE + encodeURIComponent(release.tag_name) + '/' + encodeURIComponent(filename);
  const asset = Array.isArray(release.assets) ? release.assets.find(x => x.name === filename) : null;
  const hash = /^sha256:([0-9a-f]{64})$/i.exec(asset?.digest || '');
  if (!asset || !hash || asset.browser_download_url !== url ||
      !Number.isSafeInteger(asset.size) || asset.size < 1024*1024 || asset.size > 512*1024*1024) return null;
  return { version, filename, url, sha256: hash[1].toLowerCase(), size: asset.size, arch };
}
function selectMacChannelRelease(releases,arch,currentVersion,channel='stable'){
  return releases.map(r=>verifiedMacRelease(r,arch,currentVersion,channel)).filter(Boolean).sort((a,b)=>compare(parts(b.version),parts(a.version)))[0]||null;
}
function selectWindowsChannelRelease(releases,arch,currentVersion,channel='stable'){
  if(arch!=='x64')return null;
  const candidates=[];
  for(const release of releases){
    const found=verifiedChannelRelease(release,'win32',arch,currentVersion,channel);if(!found)continue;
    const feedChannel=parts(found.version).stage==='alpha'?'alpha':found.prerelease?'beta':'latest';
    const manifest=feedChannel+'.yml',base=RELEASE_BASE+encodeURIComponent(release.tag_name)+'/';
    const asset=release.assets.find(a=>a.name===manifest);
    if(!asset||asset.browser_download_url!==base+manifest||!Number.isSafeInteger(asset.size)||asset.size<1||asset.size>65536||!/^sha256:[a-f0-9]{64}$/i.test(asset.digest||''))continue;
    candidates.push({...found,feed:base,channel:feedChannel});
  }
  return candidates.sort((a,b)=>compare(parts(b.version),parts(a.version)))[0]||null;
}
function matchesWindowsUpdate(info,expected){
  if(!expected||info?.version!==expected.version||!Array.isArray(info.files)||info.files.length!==1)return false;
  const file=info.files[0];return file.url===expected.filename&&typeof file.sha512==='string'&&/^[A-Za-z0-9+/]{86}==$/.test(file.sha512);
}
module.exports = { REPO, API_URL, LIST_URL, normalizeChannel, channelAllowsVersion, newer, expectedAsset, verifiedRelease, verifiedMacRelease, selectChannelRelease, selectMacChannelRelease, selectWindowsChannelRelease, matchesWindowsUpdate };
