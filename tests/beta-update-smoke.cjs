const {_electron:electron,expect}=require('@playwright/test');
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
if(!process.env.GITHUB_ACTIONS||!['win32','darwin'].includes(process.platform))throw Error('Run only on a disposable release CI runner.');
(async()=>{
 const work=await fs.mkdtemp(path.join(os.tmpdir(),'chomp-beta-smoke-'));
 const exe=process.env.CHOMP_TEST_EXECUTABLE||path.resolve('release/mac/Chomp.app/Contents/MacOS/Chomp');
 const env={...process.env,CI:'true'};delete env.ELECTRON_RUN_AS_NODE;
 const app=await electron.launch({executablePath:exe,args:['--user-data-dir='+work],env});
 try{
  const page=await app.firstWindow();await page.waitForSelector('#updates-open');
  const read=()=>page.evaluate(()=>window.desktop.getUpdateState());
  const initial=await read();assert.equal(initial.version,'2.5.2');assert.equal(initial.channel,'stable');assert.equal(initial.mode,process.platform==='darwin'?'mac':'automatic');
  const stable=await page.evaluate(()=>window.desktop.checkForUpdates());assert.notEqual(stable.availableVersion,'2.6.0-beta.1');
  await page.evaluate(()=>window.desktop.setUpdateChannel('beta'));
  const selected=await page.evaluate(()=>window.desktop.checkForUpdates());
  assert.match(selected.availableVersion||'',/^2\.6\.0-beta\.\d+$/);
  assert.equal(selected.manualChannelDownload,false,'Installed beta updates must not open a browser.');
  if(selected.status==='available')await page.evaluate(()=>window.desktop.downloadUpdate());
  await expect.poll(async()=>{const s=await read();if(s.status==='error')throw Error(s.error);return s.status;},{timeout:240000,intervals:[1000,3000,5000]}).toBe('ready');
  await page.click('#updates-open');await expect(page.locator('#updates-action')).toHaveText('Restart & install');
  console.log('PASS: actual published beta downloaded and verified in-app; restart/install offered.');
 }finally{await app.close();await fs.rm(work,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
