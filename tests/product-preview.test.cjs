'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {registerEditorMetadata}=require('../electron/editor-metadata.cjs');
test('editor metadata uses independent, revocable source identifiers and shares native metadata actions',async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'chomp-editor-metadata-'));
 const first=path.join(root,'a.png'),second=path.join(root,'b.png'),dest=path.join(root,'b.xmp');await fs.writeFile(first,Buffer.from([1,2,3]));await fs.writeFile(second,Buffer.from([4,5,6]));
 let chosen=first,busy=false;const handlers=new Map(),operations={writes:0};
 const dialog={showOpenDialog:async()=>({canceled:false,filePaths:[chosen]}),showSaveDialog:async()=>({canceled:false,filePath:dest})};
 try{registerEditorMetadata((id,fn)=>{assert.ok(!handlers.has(id));handlers.set(id,fn);},{dialog,getWindow:()=>null,operations,isBusy:()=>busy});
 const pick=handlers.get('editor-metadata-pick'),read=handlers.get('editor-metadata-read');
 busy=true;await assert.rejects(pick(),/Finish the current operation/);busy=false;
 const a=await pick();assert.equal(a.name,'a.png');assert.equal(a.format,'png');assert.deepEqual(await read(a.id),Uint8Array.of(1,2,3));
 chosen=second;const b=await pick();await assert.rejects(read(a.id),/Choose an image/);
 assert.deepEqual(await read(b.id),Uint8Array.of(4,5,6));assert.equal(await handlers.get('editor-metadata-save-metadata-sidecar')({id:b.id,fields:{title:'Test title'}}).then(x=>x.filename),'b.xmp');
 assert.match(await fs.readFile(dest,'utf8'),/Test title/);assert.deepEqual(await fs.readFile(second),Buffer.from([4,5,6]));
 await fs.writeFile(second,Buffer.from([0,0,0,0]));await assert.rejects(read(b.id),/Source changed/);assert.equal(operations.writes,0);
 }finally{await fs.rm(root,{recursive:true,force:true});}
});
test('preview build profiles never replace the unified production build',async()=>{
 const {productProfiles,buildProfile}=await import('../scripts/product-profiles.mjs');
 assert.equal(buildProfile('production').entry,'index.html');assert.equal(buildProfile('production').outDir,'dist');
 assert.equal(buildProfile('editor-preview').distribution,'store-only-planned');assert.equal(buildProfile('converter-preview').distribution,'direct-planned');
 assert.equal(new Set(Object.values(productProfiles).map(p=>p.outDir)).size,3);
 const pkg=require('../package.json');assert.equal(pkg.build.appId,'io.github.mcbasketballcranjis.chomp');assert.ok(pkg.build.files.includes('dist/**/*'));assert.ok(!pkg.build.files.some(p=>p.includes('dist-preview')));
});
