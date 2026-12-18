const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {makePlan,decodeHeic}=require('../electron/heic.cjs'),{supported}=require('../electron/files.cjs'),{scanFolder}=require('../electron/folders.cjs'),{createMediaService}=require('../electron/media-service.cjs');
const root=path.join(__dirname,'fixtures','heic');
test('HEIC/HEIF are still image inputs; wrong or excessive geometry is rejected',async()=>{
 assert.ok(supported.test('Photo.HEIC'));assert.ok(supported.test('Photo.HEIF'));
 assert.equal((await scanFolder(root)).images>=2,true);
 for(const s of [{width:8000,height:8100},{width:-1,height:20}])assert.throws(()=>makePlan({streams:[{index:0,codec_type:'video',codec_name:'hevc',...s}]}));
 assert.throws(()=>makePlan({streams:[{index:0,codec_type:'video',codec_name:'hevc',disposition:{dependent:1}},{index:1,codec_type:'video',codec_name:'hevc'}]}));
});
test('native decoder and media dialog/drop deliver a full primary still, preserve original metadata bytes and save a different file',{skip:!process.env.CHOMP_FFMPEG_BINARY},async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'chomp-heic-test-')),handlers={};
 try{
  for(const [name,w,h] of [['pattern.heic',770,510],['grid.heif',1520,500]]){
   const src=path.join(dir,name),original=await fs.readFile(path.join(root,name));await fs.writeFile(src,original);
   const dest=src+'.png';const dialog={showOpenDialog:async(_,opts)=>{assert.ok(opts.filters[0].extensions.includes('heic'));return {filePaths:[src]};},showSaveDialog:async()=>({filePath:dest})};
   const media=createMediaService({app:{isPackaged:false,getPath:()=>dir},dialog,getWindow:()=>null,shell:{},operations:{writes:0}});
   media.registerHandlers((key,fn)=>handlers[key]=fn);
   const picked=await handlers['pick-images'](false,false,true),dropped=await handlers['drop-images']([src],false,false,true);assert.equal(picked.files[0].kind,'image');assert.equal(dropped.files[0].kind,'image');
   const id=picked.files[0].id,raw=await handlers['read-image'](id,true);assert.deepEqual(Buffer.from(raw),original);
   const png=Buffer.from(await handlers['read-image'](id));assert.equal(png.readUInt32BE(0),0x89504e47);assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[w,h]);
   const batch=await handlers['begin-batch']({ids:[id],mode:'files',chooseDestination:true,singleFormat:'png'});await handlers['save-image']({id,batchId:batch.id,format:'png',bytes:png});assert.deepEqual(await fs.readFile(dest),png);assert.deepEqual(await fs.readFile(src),original);await media.dispose();
  }
  const bad=path.join(dir,'bad.heic');await fs.writeFile(bad,'not a photo');await assert.rejects(decodeHeic(bad,{executable:'not-run',probe:'not-run'}),/Invalid HEIC/);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
