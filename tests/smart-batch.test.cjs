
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

test('smart trace recommendations adapt to classified artwork without changing output policy',async()=>{
 const {recommendedTraceValues,traceRecommendationLabel,quickRecipe,jobFromRecipe}=await import('../src/smart-batch.js');
 const logo={kind:'image',format:'png',batchGroup:'logo',sourceWidth:1800,sourceHeight:400};
 const photo={kind:'image',format:'jpg',batchGroup:'photo'};
 const unknown={kind:'image',format:'png'};
 assert.equal(recommendedTraceValues(logo)['trace-resolution'],'high');
 assert.equal(recommendedTraceValues(logo)['trace-detail'],'detailed');
 assert.equal(recommendedTraceValues(photo)['trace-mode'],'photo');
 assert.equal(recommendedTraceValues(unknown)['trace-mode'],'auto');
 assert.match(traceRecommendationLabel(logo),/Logo/);
 const job=jobFromRecipe(quickRecipe('vector',logo));
 assert.equal(job.settings.removeBackground,false);
 assert.equal(job.settings.maxSize,null);
 assert.equal(job.settings.traceOptions.colors,0);
 assert.equal(job.settings.traceOptions.corners,70);
});
test('trace preview statistics report actual SVG paints rather than quantization colors',async()=>{
 const {summarizeTraceSvg}=await import('../src/smart-batch.js');
 assert.deepEqual(summarizeTraceSvg('<svg><defs><linearGradient id="g"></linearGradient><radialGradient id="h"></radialGradient></defs><path d="M0 0L2 2Z M1 1L2 1Z"/><path d="M0 0Z"/></svg>'),{shapes:2,gradients:2,regions:3});
 assert.equal(summarizeTraceSvg(null),null);
});

test('direct format conversion uses a different image format and never stages video conversion',async()=>{
 const {quickRecipe,jobFromRecipe}=await import('../src/smart-batch.js');
 const png={kind:'image',format:'png'},jpg={kind:'image',format:'jpg'};
 assert.equal(jobFromRecipe(quickRecipe('convert',png)).settings.format,'webp');
 assert.equal(jobFromRecipe(quickRecipe('convert',jpg)).settings.format,'png');
 assert.equal(quickRecipe('convert',{kind:'video',format:'mp4'}),null);
 assert.equal(quickRecipe('unknown',png),null);
});
test('partial workflows resolve fresh defaults instead of inheriting previous operations',async()=>{
 const {resolveRecipeValues}=await import('../src/processing-presets.js'),{jobFromRecipe}=await import('../src/smart-batch.js');
 const p={id:'partial',name:'PNG',workspace:'convert',media:{images:true,videos:false},bgMode:'edges',values:{format:'png'}};
 const values=resolveRecipeValues(p);
 assert.equal(values['remove-bg'],false);assert.equal(values['resize-mode'],'edge');assert.equal(values['trace-mode'],'auto');
 const job=jobFromRecipe(p);
 assert.equal(job.settings.quality,80);assert.equal(job.settings.maxSize,null);assert.equal(job.settings.maxBytes,null);
 assert.equal(job.video.format,'mp4');assert.equal(job.recipe.values['bg-tolerance'],'28');
});

test('format recommendations distinguish flat artwork and photography without changing jobs',async()=>{
 const {recommendedImageFormat,quickRecipe}=await import('../src/smart-batch.js');
 const logo={kind:'image',format:'jpg',batchGroup:'logo'},photo={kind:'image',format:'jpg',batchGroup:'photo'};
 assert.equal(recommendedImageFormat(logo).format,'png');
 assert.equal(recommendedImageFormat(photo).format,'webp');
 assert.equal(recommendedImageFormat({kind:'image',format:'svg'}),null);
 assert.equal(recommendedImageFormat({kind:'video',format:'mp4'}),null);
 assert.equal(quickRecipe('optimize',logo).values.format,'original');
});

test('compression advice protects detail, distinguishes already compressed photos and warns about alpha',async()=>{
 const {recommendedCompression}=await import('../src/smart-batch.js');
 const logo={kind:'image',format:'png',batchGroup:'logo',sourceHasAlpha:true};
 assert.equal(recommendedCompression(logo,'png'),null);
 assert.deepEqual(recommendedCompression(logo,'jpg'),{quality:92,reason:'Preserve fine lettering and sharp edges',alphaWarning:true});
 assert.equal(recommendedCompression({kind:'image',format:'jpg',batchGroup:'photo',size:100000,sourceWidth:2000,sourceHeight:1500},'webp').quality,90);
 assert.equal(recommendedCompression({kind:'image',format:'jpg',batchGroup:'photo'},'webp').quality,82);
 assert.equal(recommendedCompression({kind:'video',format:'mp4'},'webp'),null);
});

test('direct SVG export is offered for imported Illustrator or EPS vectors without tracing raster fallbacks',async()=>{
 const {importedVector,quickRecipe,jobFromRecipe}=await import('../src/smart-batch.js');
 for(const source of ['ai','eps']){const item={kind:'image',format:'svg',documentSource:source};assert.equal(importedVector(item),true);const job=jobFromRecipe(quickRecipe('export-svg',item));assert.equal(job.settings.format,'svg');assert.equal(job.settings.resizeRecipe,null);assert.equal(job.settings.maxSize,null);assert.equal(job.settings.removeBackground,false);}
 assert.equal(quickRecipe('export-svg',{kind:'image',format:'png',documentSource:'ai'}),null);
 assert.equal(quickRecipe('export-svg',{kind:'image',format:'svg'}),null);
});
