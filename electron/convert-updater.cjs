'use strict';
const fs=require('node:fs'),fsp=require('node:fs/promises'),path=require('node:path'),os=require('node:os'),https=require('node:https'),crypto=require('node:crypto');
const {pipeline}=require('node:stream/promises');
const {REPO,LIST_URL}=require('./update-utils.cjs');
const MAX=512*1024*1024,MIN=1024*1024;
function alphaVersion(value){
  const m=/^3\.(0|[1-9]\d*)\.(0|[1-9]\d*)-alpha\.([1-9]\d*)$/.exec(String(value));
  if(!m)return null;const n=m.slice(1).map(Number);return n.every(Number.isSafeInteger)?n:null;
}
function compare(a,b){for(let i=0;i<3;i++)if(a[i]!==b[i])return a[i]>b[i]?1:-1;return 0;}
function selectConvertRelease(releases,platform,arch,current){
  if(!Array.isArray(releases))throw Error('Invalid release response.');
  const local=alphaVersion(current);if(!local)return null;
  const suffix=platform==='darwin'&&['arm64','x64'].includes(arch)?'mac-'+arch+'.zip':platform==='win32'&&arch==='x64'?'win-x64-Setup.exe':null;
  if(!suffix)return null;
  const candidates=[];
  for(const r of releases){
    const version=String(r?.tag_name||'').slice(1),v=alphaVersion(version);
    if(!v||r.tag_name!=='v'+version||r.draft!==false||r.prerelease!==true||compare(v,local)<=0)continue;
    const filename='Chomp-Convert-'+version+'-'+suffix;
    const matches=Array.isArray(r.assets)?r.assets.filter(a=>a.name===filename):[];
    if(matches.length!==1)continue;
    const a=matches[0],url='https://github.com/'+REPO+'/releases/download/v'+version+'/'+filename;
    const hash=/^sha256:([a-f0-9]{64})$/i.exec(a.digest||'');
    if(!hash||a.state!=='uploaded'||a.browser_download_url!==url||!Number.isSafeInteger(a.size)||a.size<MIN||a.size>MAX)continue;
    candidates.push({version,filename,url,size:a.size,sha256:hash[1].toLowerCase(),arch});
  }
  return candidates.sort((a,b)=>compare(alphaVersion(b.version),alphaVersion(a.version)))[0]||null;
}
function fetchReleases(version){
  return new Promise((resolve,reject)=>{
    const req=https.get(LIST_URL,{headers:{'User-Agent':'Chomp-Convert/'+version,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'}},res=>{
      if(res.statusCode!==200){res.resume();reject(Error('Update server returned HTTP '+res.statusCode+'.'));return;}
      let data='';res.setEncoding('utf8');res.on('data',chunk=>{data+=chunk;if(data.length>8*1024*1024)res.destroy(Error('Release response too large.'));});
      res.on('error',reject);res.on('end',()=>{try{resolve(JSON.parse(data));}catch(e){reject(Error('Invalid release response.'));}});
    });req.setTimeout(15000,()=>req.destroy(Error('Update check timed out.')));req.on('error',reject);
  });
}
async function verifyFile(file,info){
  const stat=await fsp.lstat(file);if(!stat.isFile()||stat.isSymbolicLink()||stat.size!==info.size)throw Error('Update installer size mismatch.');
  const hash=crypto.createHash('sha256');for await(const chunk of fs.createReadStream(file))hash.update(chunk);
  if(hash.digest('hex')!==info.sha256)throw Error('Update installer checksum mismatch.');
}
async function stageWindows(info,openUrl,onProgress){
  const root=await fsp.mkdtemp(path.join(os.tmpdir(),'chomp-convert-update-'));
  const file=path.join(root,info.filename);
  try{const response=await openUrl(info.url);let n=0;response.on('data',chunk=>{n+=chunk.length;if(n>info.size){response.destroy(Error('Update exceeds expected size.'));return;}onProgress(Math.floor(n/info.size*100));});await pipeline(response,fs.createWriteStream(file,{flags:'wx',mode:0o600}));await verifyFile(file,info);return {root,file};}
  catch(e){await fsp.rm(root,{recursive:true,force:true}).catch(()=>{});throw e;}
}
function createUpdateService({send=()=>{},canRestart=()=>true,deps}={}){
  const {app,shell}=deps||require('electron');
  const mac=deps?.mac||require('./convert-mac-update.cjs');
  const platform=deps?.platform||process.platform,arch=deps?.arch||process.arch,version=app.getVersion();
  const mode=deps?.mode||(!app.isPackaged?'unavailable':require('./store-package.cjs').isStorePackage()?'store':platform==='darwin'?mac.macInstallMode():platform==='win32'&&arch==='x64'?(process.env.PORTABLE_EXECUTABLE_FILE||process.env.PORTABLE_EXECUTABLE_DIR||!fs.existsSync(path.join(path.dirname(process.execPath),'Uninstall Chomp Convert.exe'))?'manual':'automatic'):'unavailable');
  const initial=mode==='mac-move'?'move-required':mode==='store'?'store':mode==='unavailable'?'unavailable':'idle';
  let state={product:'converter',channel:'alpha',mode,status:initial,version,availableVersion:null,progress:0,error:null,products:[]},offer=null,stage=null,first=null,timer=null,checking=null;
  const snapshot=()=>({...state});
  const change=patch=>{state={...state,...patch};send(snapshot());return snapshot();};
  const enabled=()=>['mac','automatic','manual'].includes(mode);
  function check(){
    if(!enabled()||['downloading','ready','installing'].includes(state.status))return Promise.resolve(snapshot());
    if(checking)return checking;
    change({status:'checking',error:null,availableVersion:null,progress:0});
    checking=(async()=>{try{offer=selectConvertRelease(await (deps?.fetchReleases||fetchReleases)(version),platform,arch,version);return change({status:offer?'available':'current',availableVersion:offer?.version||null});}catch(e){return change({status:'error',error:e.message||'Could not check for updates.'});}finally{checking=null;}})();
    return checking;
  }
  async function download(){
    if(state.status!=='available'||!offer)return snapshot();
    change({status:'downloading',progress:0,error:null});
    try{const progress=n=>change({progress:Math.max(0,Math.min(100,n))});stage=platform==='darwin'?await mac.stageMacUpdate(offer,progress):await (deps?.stageWindows||stageWindows)(offer,mac.openVerifiedUrl,progress);return change({status:'ready',progress:100});}
    catch(e){stage=null;return change({status:'available',error:e.message||'Update download failed.',progress:0});}
  }
  async function install(){
    if(state.status!=='ready'||!stage||!offer)throw Error('No verified update is ready.');
    if(!canRestart())throw Error('Finish the current batch before installing the update.');
    change({status:'installing',error:null});
    try{
      if(platform==='darwin'){await mac.installMacUpdate(stage);app.quit();}
      else{await (deps?.verifyFile||verifyFile)(stage.file,offer);const error=await shell.openPath(stage.file);if(error)throw Error(error);app.quit();}
      return snapshot();
    }catch(e){change({status:'ready',error:e.message||'Could not install the update.'});throw e;}
  }
  function dispose(){if(first)clearTimeout(first);if(timer)clearInterval(timer);first=timer=null;}
  function start(){dispose();if(!enabled()||process.env.CI)return;first=setTimeout(()=>{void check();},1500);timer=setInterval(()=>{void check();},30*60*1000);first.unref?.();timer.unref?.();}
  const noMigration=()=>{throw Error('This installation updates Chomp Convert only.');};
  return {getState:snapshot,check,download,install,start,dispose,setChannel:v=>{if(v!=='alpha')throw Error('Only the Alpha channel is available in this build.');return snapshot();},setProductTrack:noMigration,downloadSplit:noMigration,openSplitProduct:noMigration,skipSplit:noMigration};
}
module.exports={createUpdateService,selectConvertRelease,verifyFile,stageWindows};
