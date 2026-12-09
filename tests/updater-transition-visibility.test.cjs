'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),vm=require('node:vm'),{EventEmitter}=require('node:events');
const {products,assetName}=require('../electron/product-transition.cjs'),{REPO}=require('../electron/update-utils.cjs');
const source=fs.readFileSync(path.join(__dirname,'../electron/updater.cjs'),'utf8');
const release=(version='3.0.0',arch='arm64')=>{const name=assetName(products[0],version,'darwin',arch);return {tag_name:'v'+version,draft:false,prerelease:/-(?:alpha|beta|rc)\./.test(version),assets:[{name,state:'uploaded',size:123,digest:'sha256:'+'a'.repeat(64),browser_download_url:'https://github.com/'+REPO+'/releases/download/v'+version+'/'+name}]};};
test('updater exposes transition only after compatible published 3.x discovery, and clears it on channel changes or failed checks',async()=>{
 const root=await fsp.mkdtemp(path.join(os.tmpdir(),'chomp-updater-gate-'));
 let payload=[],statusCode=200;const events=[];
 const app={isPackaged:true,getVersion:()=> '2.7.0-beta.2',getPath:()=>root};
 const https={get(url,options,callback){const request=new EventEmitter();queueMicrotask(()=>{const response=new EventEmitter();response.statusCode=statusCode;response.setEncoding=()=>{};response.resume=()=>{};callback(response);if(statusCode===200){response.emit('data',JSON.stringify(payload));response.emit('end');}});return request;}};
 const mod={exports:{}};const load=id=>id==='electron'?{app,shell:{}}:id==='node:https'?https:id==='./mac-update.cjs'?{macInstallMode:()=> 'manual'}:id==='./store-package.cjs'?{isStorePackage:()=>false}:id.startsWith('./')?require('../electron/'+id.slice(2)):require(id);
 vm.runInNewContext(source,{module:mod,require:load,process:{platform:'darwin',arch:'arm64',env:{}},console:{warn(){},error(){}}});
 const service=mod.exports.createUpdateService({send:s=>events.push(s),canRestart:()=>true});
 try{
  assert.equal(service.getState().productTransitionVersion,null);
  await assert.rejects(service.setProductTrack('legacy'),/No verified/);
  for(const invalid of [release('2.7.1'),release('3.0.0','x64'),{...release(),draft:true},release('3.0.0-beta.1'),{...release(),assets:[]}]){
   payload=[invalid];const state=await service.check();assert.equal(state.productTransitionVersion,null);assert.equal(state.status,'current');
  }
  const bad=release();bad.assets[0].digest='';payload=[bad];assert.equal((await service.check()).productTransitionVersion,null);
  payload=[release()];let state=await service.check();assert.equal(state.productTransitionVersion,'3.0.0');assert.equal(state.status,'split-offer');assert.equal(state.products[0].id,'converter');assert.equal(state.products.length,1);
  await service.setProductTrack('legacy');assert.equal(service.getState().productTransitionVersion,null);state=await service.check();assert.equal(state.productTransitionVersion,'3.0.0');assert.equal(state.status,'current');
  await service.setProductTrack('follow');await service.check();service.setChannel('beta');assert.equal(service.getState().productTransitionVersion,null);await assert.rejects(service.setProductTrack('legacy'),/No verified/);
  payload=[release('3.0.0-beta.1')];assert.equal((await service.check()).productTransitionVersion,'3.0.0-beta.1');payload=[release('3.0.0-alpha.1')];assert.equal((await service.check()).productTransitionVersion,null);service.setChannel('alpha');assert.equal(service.getState().channel,'alpha');assert.equal((await service.check()).productTransitionVersion,'3.0.0-alpha.1');service.setChannel('beta');assert.equal((await service.check()).productTransitionVersion,null);service.setChannel('alpha');assert.equal((await service.check()).productTransitionVersion,'3.0.0-alpha.1');statusCode=503;state=await service.check();assert.equal(state.productTransitionVersion,null);assert.equal(state.status,'error');await assert.rejects(service.setProductTrack('converter'),/No verified/);
 }finally{await fsp.rm(root,{recursive:true,force:true});}
});
