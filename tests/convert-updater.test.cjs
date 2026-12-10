const test=require('node:test'),assert=require('node:assert/strict'),{selectConvertRelease,createUpdateService,verifyFile}=require('../electron/convert-updater.cjs');
const crypto=require('node:crypto'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const release=(v,stem='Chomp-Convert',suffix='mac-arm64.zip')=>{const name=stem+'-'+v+'-'+suffix;return {tag_name:'v'+v,draft:false,prerelease:true,assets:[{name,state:'uploaded',size:2000000,digest:'sha256:'+'a'.repeat(64),browser_download_url:'https://github.com/mcbasketball-cranjis/chomp/releases/download/v'+v+'/'+name}]}};
test('selects the newest verified converter alpha for the current OS and architecture only',()=>{
 const valid=release('3.0.0-alpha.10'),wrongProduct=release('3.0.0-alpha.99','Chomp'),wrongArch=release('3.0.0-alpha.11','Chomp-Convert','mac-x64.zip');
 assert.equal(selectConvertRelease([valid,wrongProduct,wrongArch,release('3.0.0-alpha.2')],'darwin','arm64','3.0.0-alpha.3').version,'3.0.0-alpha.10');
 assert.equal(selectConvertRelease([valid],'win32','x64','3.0.0-alpha.3'),null);
 assert.equal(selectConvertRelease([valid],'darwin','arm64','3.0.0-alpha.10'),null);
});
test('rejects drafts, stable/editor releases, unverified or ambiguous downloads',()=>{
 for(const alter of [r=>r.draft=true,r=>r.prerelease=false,r=>r.assets[0].digest='',r=>r.assets[0].state='new',r=>r.assets[0].browser_download_url='https://example.org/file',r=>r.assets.push(r.assets[0])]){
  const r=release('3.0.0-alpha.4');alter(r);assert.equal(selectConvertRelease([r],'darwin','arm64','3.0.0-alpha.3'),null);
 }
});
test('installed updater exposes check, download, install and refuses restart during a batch',async()=>{
 let busy=true,quit=0,installed=0;const app={isPackaged:true,getVersion:()=> '3.0.0-alpha.3',quit:()=>quit++};
 const service=createUpdateService({canRestart:()=>!busy,deps:{app,shell:{},platform:'darwin',arch:'arm64',mode:'mac',fetchReleases:async()=>[release('3.0.0-alpha.4')],mac:{stageMacUpdate:async(info,progress)=>{progress(50);return {version:info.version};},installMacUpdate:async()=>installed++}}});
 assert.equal(service.getState().status,'idle');assert.equal((await service.check()).status,'available');assert.equal((await service.download()).status,'ready');
 await assert.rejects(service.install(),/Finish the current batch/);assert.equal(quit,0);busy=false;await service.install();assert.equal(quit,1);assert.equal(installed,1);
});
test('installer integrity is verified before use',async()=>{const root=await fs.mkdtemp(path.join(os.tmpdir(),'chomp-update-test-'));try{const file=path.join(root,'setup.exe'),bytes=Buffer.from('test');await fs.writeFile(file,bytes);await verifyFile(file,{size:bytes.length,sha256:crypto.createHash('sha256').update(bytes).digest('hex')});await assert.rejects(verifyFile(file,{size:bytes.length,sha256:'0'.repeat(64)}),/checksum/);}finally{await fs.rm(root,{recursive:true,force:true});}});
