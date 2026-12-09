'use strict';

const { app, shell } = require('electron');
const fs = require('node:fs');
const https = require('node:https');
const path = require('node:path');
const { REPO, API_URL, LIST_URL, verifiedRelease, verifiedMacRelease, selectChannelRelease, selectMacChannelRelease, selectWindowsChannelRelease, matchesWindowsUpdate } = require('./update-utils.cjs');
const { macInstallMode, stageMacUpdate, installMacUpdate, openVerifiedUrl } = require('./mac-update.cjs');
const {selectSplitRelease,chooseProducts,stageProduct,verifyProductFile}=require('./product-transition.cjs');
const os=require('node:os');
const { isStorePackage } = require('./store-package.cjs');

const CHECK_EVERY_MS = 30 * 60 * 1000;
const START_DELAY_MS = 1500;

function installedWindowsBuild() {
  if (process.platform !== 'win32' || !app.isPackaged || isStorePackage() || process.env.PORTABLE_EXECUTABLE_FILE || process.env.PORTABLE_EXECUTABLE_DIR) return false;
  // NSIS places an uninstaller next to Chomp.exe; ZIP and portable builds do not.
  return fs.existsSync(path.join(path.dirname(process.execPath), 'Uninstall Chomp.exe'));
}

function latestRelease(url=API_URL) {
  return new Promise((resolve, reject) => {
    const request = https.get(url, {
      headers: {
        'User-Agent': 'Chomp-Updater/' + app.getVersion(),
        'Accept': 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28'
      },
      timeout: 12000
    }, response => {
      let data = '';
      if (response.statusCode !== 200) {
        response.resume();
        reject(new Error('GitHub returned ' + response.statusCode));
        return;
      }
      response.setEncoding('utf8');
      response.on('data', chunk => {
        data += chunk;
        if (data.length > 8 * 1024 * 1024) response.destroy(new Error('Unexpected update response size'));
      });
      response.on('end', () => {
        try { resolve(JSON.parse(data)); }
        catch { reject(new Error('Invalid GitHub release response')); }
      });
      response.on('error', reject);
    });
    request.on('timeout', () => request.destroy(new Error('Update request timed out')));
    request.on('error', reject);
  });
}

function createUpdateService({ send, canRestart, initialChannel='stable' }) {
  const mode = !app.isPackaged ? 'unavailable' :
    isStorePackage() ? 'store' :
    process.platform === 'darwin' ? macInstallMode() :
    installedWindowsBuild() ? 'automatic' : 'manual';
  let channel=initialChannel==='beta'?'beta':'stable';
  const previewBuild=/-(?:beta|rc)\.\d+$/.test(app.getVersion());
  let state = {
    channel, manualChannelDownload:false,
    version: app.getVersion(),
    mode,
    status: mode === 'store' ? 'store' : mode === 'mac-move' ? 'move-required' : 'idle',
    availableVersion: null,
    progress: 0,
    error: null,
    downloadUrl: null
  };
  let checking = null;
  let updater = null;
  let pinnedWindows=null;
  let macInfo = null;
  let stagedMac = null;
  let splitOffer=null,splitRoot=null,splitFiles=new Map(),splitOpening=false;
  const skipFile=()=>path.join(app.getPath('userData'),'skipped-product-transition.json');
  const trackFile=path.join(app.getPath('userData'),'product-track.json');
  const tracks=['follow','legacy','editor','converter','both'];
  let track='follow';try{const saved=JSON.parse(fs.readFileSync(trackFile,'utf8'));if(tracks.includes(saved.track))track=saved.track;}catch{}
  state.productTrack=track;
  async function setProductTrack(next){
    if(!tracks.includes(next))throw Error('Unknown product track.');
    if(mode==='store')throw Error('Microsoft Store controls this installation.');
    if(checking||installing||splitOpening||['checking','downloading','ready','installing','split-downloading','split-ready'].includes(state.status))throw Error('Finish the current update before changing product track.');
    const temp=trackFile+'.tmp';
    await fs.promises.writeFile(temp,JSON.stringify({track:next}),{mode:0o600});
    await fs.promises.rename(temp,trackFile);
    track=next;splitOffer=null;return change({productTrack:track,status:'idle',availableVersion:null,products:[],progress:0,error:null});
  }
  let installing = false;
  let interval = null;
  let startup = null;

  function snapshot() { return { ...state, downloadUrl: undefined }; }
  function change(fields) {
    state = { ...state, ...fields };
    send(snapshot());
    return snapshot();
  }

  if (mode === 'automatic') {
    // Installed Windows NSIS builds use electron-updater. macOS uses its own
    // verified ZIP replacement until Developer ID signing becomes available.
    try {
      updater = require('electron-updater').autoUpdater;
      updater.autoDownload = false;
      updater.autoInstallOnAppQuit = false;
      updater.allowPrerelease = false;
      updater.allowDowngrade = false;
      updater.on('checking-for-update', () => change({ status: 'checking', error: null }));
      updater.on('update-available', info => {if(!pinnedWindows)change({ status: 'available', availableVersion: info.version, progress: 0, error: null });});
      updater.on('update-not-available', () => change({ status: 'current', error: null, availableVersion: null }));
      updater.on('download-progress', progress => change({ status: 'downloading', progress: Math.min(100, Math.max(0, Math.round(progress.percent || 0))) }));
      updater.on('update-downloaded', info => change({ status: 'ready', progress: 100, availableVersion: info.version }));
      updater.on('error', error => {
        console.error('Chomp update error:', error);
        change({ status: 'error', error: 'Update check failed. Try again.' });
      });
    } catch (error) {
      console.error('Could not initialize Windows updater:', error);
      change({ status: 'error', error: 'Updater unavailable.' });
    }
  }

  async function check() {
    if (mode === 'unavailable' || mode === 'store') return change({ status: mode });
    if (mode === 'mac-move') return change({ status: 'move-required', error: null });
    if (['downloading','ready','split-downloading','split-ready'].includes(state.status)||splitOpening) return snapshot();
    if (checking) return checking;
    checking = (async () => {
      change({ status: 'checking', error: null });
      try {
        const payload=await latestRelease(LIST_URL);
        const all=Array.isArray(payload)?payload:[payload];
        const legacy=track==='legacy';
        const releases=legacy?all.filter(r=>/^v2\.7\.\d+(?:-(?:beta|rc)\.\d+)?$/.test(r?.tag_name||'')):all;
        splitOffer=legacy?null:selectSplitRelease(releases,process.platform,process.arch,app.getVersion(),channel);
        if(splitOffer){let skipped=null;try{skipped=JSON.parse(await fs.promises.readFile(skipFile(),'utf8')).version;}catch{}if(skipped===splitOffer.version){change({status:'split-skipped',availableVersion:splitOffer.version,products:[],error:null});return snapshot();}change({status:'split-offer',availableVersion:splitOffer.version,products:splitOffer.products.map(({id,label,size})=>({id,label,size})),progress:0,error:null});return snapshot();}
        change({products:[]});
        if(channel==='beta'||previewBuild||legacy||track!=='follow'){
          const current={status:'current',availableVersion:null,downloadUrl:null,manualChannelDownload:false,error:null};
          if(mode==='automatic'){
            if(!updater)throw Error('Windows updater not available');
            pinnedWindows=selectWindowsChannelRelease(releases,process.arch,app.getVersion(),channel);
            if(!pinnedWindows){change(current);return snapshot();}
            updater.setFeedURL({provider:'generic',url:pinnedWindows.feed,channel:pinnedWindows.channel});
            updater.channel=pinnedWindows.channel;
            updater.allowPrerelease=channel==='beta';updater.allowDowngrade=false;
            const result=await updater.checkForUpdates();
            if(!result?.isUpdateAvailable||!matchesWindowsUpdate(result.updateInfo,pinnedWindows))throw Error('Update manifest does not match the verified release.');
            change({status:'available',availableVersion:pinnedWindows.version,downloadUrl:null,manualChannelDownload:false,progress:0,error:null});
          }else if(mode==='mac'){
            macInfo=selectMacChannelRelease(releases,process.arch,app.getVersion(),channel);
            if(!macInfo){change(current);return snapshot();}
            change({status:'available',availableVersion:macInfo.version,downloadUrl:null,manualChannelDownload:false,error:null});
            download().catch(error=>change({status:'error',error:error.message||'Update download failed.'}));
          }else{
            const found=selectChannelRelease(releases,process.platform,process.arch,app.getVersion(),channel);
            change(found?{status:'available',availableVersion:found.version,downloadUrl:found.url,manualChannelDownload:true,error:null}:current);
          }
        } else if (mode === 'automatic') {
          if (!updater) throw new Error('Windows updater not available');
          if(pinnedWindows){updater.setFeedURL({provider:'github',owner:REPO.split('/')[0],repo:REPO.split('/')[1]});updater.channel='latest';pinnedWindows=null;}
          updater.allowPrerelease=false;updater.allowDowngrade=false;
          await updater.checkForUpdates();
        } else {
          const release = releases.find(r=>r?.draft===false&&r.prerelease===false);
          const available = process.platform === 'darwin'
            ? verifiedMacRelease(release, process.arch, app.getVersion())
            : verifiedRelease(release, process.platform, process.arch, app.getVersion());
          macInfo = process.platform === 'darwin' ? available : null;
          change(available
            ? { status: 'available', availableVersion: available.version, downloadUrl: available.url, error: null }
            : { status: 'current', availableVersion: null, downloadUrl: null, error: null });
          // Download Mac updates in the background; don't open a browser.
          if (available && mode === 'mac') download().catch(error => {
            console.error('Chomp Mac automatic download:', error);
            change({ status: 'error', error: 'Update download failed. Check for updates to retry.' });
          });
        }
      } catch (error) {
        console.error('Chomp update check:', error);
        change({ status: 'error', error: 'Could not check for updates.' });
      } finally {
        checking = null;
      }
      return snapshot();
    })();
    return checking;
  }

  async function download() {
    if (state.status !== 'available' && !(mode === 'mac-move' && state.status === 'move-required')) return snapshot();
    if(state.manualChannelDownload){if(!state.downloadUrl)throw Error('No verified release download.');await shell.openExternal(state.downloadUrl);return snapshot();}
    if (mode === 'automatic') {
      if (!updater) throw new Error('Updater unavailable');
      change({ status: 'downloading', progress: 0 });
      try { await updater.downloadUpdate(); }
      catch (error) {
        console.error('Chomp update download:', error);
        change({ status: 'error', error: 'Download failed. Try again.' });
      }
    } else if (mode === 'mac-move') {
      // Electron performs the one-time move from a mounted DMG and relaunches.
      // Thereafter Chomp can update its installed bundle in-place.
      try {
        const success = app.moveToApplicationsFolder();
        if (!success) change({ status: 'error', error: 'Move to Applications was cancelled.' });
      } catch (error) {
        console.error('Chomp move to Applications:', error);
        change({ status: 'error', error: 'Could not move Chomp to Applications.' });
      }
    } else if (mode === 'mac') {
      if (!macInfo) throw new Error('No verified Mac release information.');
      change({ status: 'downloading', progress: 0, error: null });
      try {
        stagedMac = await stageMacUpdate(macInfo, percent => {
          change({ status: 'downloading', progress: percent });
        });
        change({ status: 'ready', progress: 100, availableVersion: macInfo.version });
      } catch (error) {
        console.error('Chomp Mac update download:', error);
        change({ status: 'error', error: error.message || 'Unable to verify the Mac update.' });
      }
    } else if (mode === 'manual') {
      if (!state.downloadUrl) throw new Error('No verified update download');
      await shell.openExternal(state.downloadUrl);
    }
    return snapshot();
  }

  async function install() {
    if (installing) return { started: false };
    if (state.status !== 'ready') throw new Error('No update is ready to install.');
    if (!canRestart()) throw new Error('Finish the current batch before restarting.');
    installing = true;
    change({ status: 'installing', error: null });
    try {
      if (mode === 'mac') {
        if (!stagedMac) throw new Error('No verified Mac update has been staged.');
        await installMacUpdate(stagedMac);
        // The helper owns a protected, verified copy of the ZIP. Delete the
        // original temporary download before quitting to conserve disk space.
        await fs.promises.rm(stagedMac.root, { recursive: true, force: true })
          .catch(error => console.warn('Mac update staging cleanup:', error));
        app.quit();
        return { started: true };
      }
      if (mode !== 'automatic' || !updater) throw new Error('Unsupported update installation.');
      updater.quitAndInstall(true, true);
      return { started: true };
    } catch (error) {
      installing = false;
      change({ status: 'ready', error: error.message });
      throw error;
    }
  }

  function setChannel(next){
    if(!['stable','beta'].includes(next))throw Error('Invalid update channel.');
    if(mode==='store')throw Error('Microsoft Store controls updates for this installation.');
    if(next===channel)return snapshot();
    if(checking||installing||splitOpening||['checking','downloading','ready','installing','split-downloading','split-ready'].includes(state.status))throw Error('Finish the current update before switching channels.');
    if(updater&&pinnedWindows){updater.setFeedURL({provider:'github',owner:REPO.split('/')[0],repo:REPO.split('/')[1]});updater.channel='latest';updater.allowPrerelease=false;updater.allowDowngrade=false;pinnedWindows=null;}
    splitOffer=null;channel=next;return change({products:[],channel,status:mode==='mac-move'?'move-required':mode==='unavailable'?'unavailable':'idle',availableVersion:null,downloadUrl:null,manualChannelDownload:false,progress:0,error:null});
  }
  async function downloadSplit(ids){if(state.status!=='split-offer'||checking||splitOpening)throw Error('No product transition is available.');const choices=chooseProducts(splitOffer,ids);change({status:'split-downloading',progress:0,error:null});try{splitRoot=await fs.promises.mkdtemp(path.join(os.tmpdir(),'chomp-product-transition-'));splitFiles=new Map();const total=choices.reduce((n,a)=>n+a.size,0);let done=0;for(const asset of choices){const file=await stageProduct(splitRoot,asset,openVerifiedUrl,n=>change({progress:Math.min(100,Math.round((done+n)/total*100))}));splitFiles.set(asset.id,{asset,file});done+=asset.size;}return change({status:'split-ready',progress:100,products:choices.map(({id,label,size})=>({id,label,size,opened:false})),error:null});}catch(error){if(splitRoot)await fs.promises.rm(splitRoot,{recursive:true,force:true}).catch(()=>{});splitRoot=null;splitFiles.clear();return change({status:'split-offer',progress:0,error:error.message});}}
  async function openSplitProduct(id){if(state.status!=='split-ready'||splitOpening||!splitFiles.has(id))throw Error('This installer is not ready.');if(!canRestart())throw Error('Save your Studio projects and finish active processing before starting an installer.');const entry=splitFiles.get(id);splitOpening=true;try{await verifyProductFile(entry.file,entry.asset);const error=await shell.openPath(entry.file);if(error)throw Error(error);return change({products:state.products.map(p=>p.id===id?{...p,opened:true}:p),error:null});}finally{splitOpening=false;}}
  async function skipSplit(){if(!splitOffer||checking||splitOpening||!['split-offer','split-ready'].includes(state.status))throw Error('No product transition can be skipped now.');await fs.promises.writeFile(skipFile(),JSON.stringify({version:splitOffer.version}));if(splitRoot&&!state.products?.some(p=>p.opened))await fs.promises.rm(splitRoot,{recursive:true,force:true}).catch(()=>{});splitRoot=null;splitFiles.clear();return change({status:'split-skipped',products:[],progress:0,error:null});}
  let lastCheck=0;const onFocus=()=>{if(Date.now()-lastCheck>=5*60*1000){lastCheck=Date.now();check().catch(error=>console.error(error));}};
  function start() {
    dispose();if (process.env.CI || mode === 'unavailable' || mode === 'store') return;
    app.on('browser-window-focus',onFocus);startup = setTimeout(() => {lastCheck=Date.now();check().catch(error => console.error(error)); }, START_DELAY_MS);
    startup.unref?.();
    interval = setInterval(() => {lastCheck=Date.now();check().catch(error => console.error(error)); }, CHECK_EVERY_MS);
    interval.unref?.();
  }

  function dispose() {
    if (startup) clearTimeout(startup);
    if (interval) clearInterval(interval);startup=null;interval=null;app.removeListener('browser-window-focus',onFocus);
  }

  return { getState: snapshot, setChannel, setProductTrack, check, download, install, downloadSplit, openSplitProduct, skipSplit, start, dispose };
}

module.exports = { createUpdateService, installedWindowsBuild };
