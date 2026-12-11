
const {test}=require('node:test'),assert=require('node:assert/strict');
test('local classifier distinguishes flat transparent marks and uncertain images',async()=>{
 const {classifyPixels,initialGroup}=await import('../src/smart-batch.js');
 const pixels=new Uint8ClampedArray(64*64*4);
 for(let i=0;i<pixels.length/4;i++){pixels[i*4]=255;pixels[i*4+3]=i%2?255:0;}
 assert.equal(classifyPixels(pixels,'mark.png'),'logo');
 assert.equal(classifyPixels(new Uint8ClampedArray(16),'image.png'),'graphic');
 assert.equal(initialGroup({kind:'video',format:'mp4'}),'video');
 assert.equal(initialGroup({format:'svg'}),'vector');
});
test('independent image and video operations and custom size limits',async()=>{
 const {quickRecipe,jobFromRecipe,canStage}=await import('../src/smart-batch.js');
 const photo={kind:'image',format:'jpg'},logo={kind:'image',format:'png',batchGroup:'logo'},video={kind:'video',format:'mp4'};
 const web=jobFromRecipe(quickRecipe('web',photo)),trace=jobFromRecipe(quickRecipe('vector',logo)),movie=jobFromRecipe(quickRecipe('video',video));
 assert.equal(web.settings.format,'webp');assert.equal(web.settings.maxSize,1920);
 assert.equal(trace.settings.format,'svg');assert.equal(trace.settings.traceOptions.mode,'logo');
 assert.equal(movie.video.codec,'h264');assert.equal(canStage(video,trace),false);assert.equal(canStage(logo,trace),true);
 const custom=quickRecipe('optimize',photo);custom.values['limit-size']=true;custom.values['max-bytes']='200';
 assert.equal(jobFromRecipe(custom).settings.maxBytes,204800);
 custom.values['max-bytes']='0';assert.throws(()=>jobFromRecipe(custom),/file size/);
});

test('artwork classification uses folder context and ignores dominant matte backgrounds',async()=>{
 const {classifyPixels}=await import('../src/smart-batch.js');
 const w=128,h=42,a=new Uint8ClampedArray(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4,on=y>9&&y<32&&x>9&&x<118&&x%15<10;a[i]=on?15:255;a[i+1]=on?30:255;a[i+2]=on?80:255;a[i+3]=255;}
 assert.equal(classifyPixels(a,'Logos/brand.png',w,h),'logo');
 const g=new Uint8ClampedArray(128*128*4);let seed=19;for(let i=0;i<g.length;i+=4){seed=(Math.imul(seed,1664525)+1013904223)>>>0;g[i]=seed&255;g[i+1]=(seed>>>8)&255;g[i+2]=(seed>>>16)&255;g[i+3]=255;}
 assert.notEqual(classifyPixels(g,'Logos/uncertain.png',128,128),'logo');
});
