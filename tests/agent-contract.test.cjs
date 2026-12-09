'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),os=require('node:os');
const {validateRequest,validateJob}=require('../electron/agent-contract.cjs');
const root=path.resolve(os.tmpdir(),'chomp-test'),input=path.join(root,'image.png'),output=path.join(root,'image.webp');
test('agent contract has deterministic web defaults and rejects unsafe or ambiguous jobs',()=>{
 const j=validateJob({op:'web',input,output});assert.equal(j.format,'webp');assert.equal(j.quality,82);assert.equal(j.maxEdge,1600);
 for(const bad of [{op:'convert',format:'chomp',input,output:path.join(root,'image.chomp')},{op:'web',input,output:input},{op:'web',input:'relative.png',output},{op:'web',input,output,maxEdge:9000},{op:'web',input,output,script:'anything'},{op:'web',input,output,quality:0},{op:'studio.inspect',input:path.join(root,'a.chomp'),output}]){
  assert.throws(()=>validateJob(bad));
 }
 assert.throws(()=>validateRequest({version:1,jobs:[{op:'web',input,output},{op:'web',input,output}]}),/Duplicate output/);
 assert.throws(()=>validateRequest({version:2,jobs:[{op:'web',input,output}]}));
 assert.throws(()=>validateJob({op:'studio.edit',input:path.join(root,'a.chomp'),output:path.join(root,'b.chomp'),edits:[{layer:0,set:{image:4}}]}),/Unsupported layer property/);
});

test('agent video and raster export validate requested formats and dimensions',()=>{const video={op:'video',input:path.join(root,'in.mov'),output:path.join(root,'out.webm'),format:'webm',codec:'vp9'};assert.equal(validateJob(video).preset,'balanced');assert.throws(()=>validateJob({...video,codec:'h264'}));assert.throws(()=>validateJob({...video,output:path.join(root,'out.mp4')}));const raster={op:'studio.export-raster',input:path.join(root,'a.chomp'),output:path.join(root,'a.png')};assert.equal(validateJob(raster).format,'png');assert.throws(()=>validateJob({...raster,width:200}));assert.throws(()=>validateJob({...raster,width:4097,height:1}));});
