const {test}=require('node:test'),assert=require('node:assert/strict');
test('cropped circle effects expand into transparent padding without a rectangular cutoff',async()=>{
 const {effectSurfaceSize}=await import('../src/studio-effect-bounds.js'),{applyEffects}=await import('../src/studio-color-tools.js');
 const cases=[['gaussian',8],['box',8],['motion',24],['lens',10],['zoom',80],['bloom',100],['soften',8]];
 for(const [kind,amount] of cases){
  const stack=[{kind,amount,enabled:true,...(kind==='bloom'?{radius:8,threshold:180}:{})}],{w,h,pad,width,height,scale}=effectSurfaceSize(32,32,stack),data=new Uint8ClampedArray(width*height*4);
  assert.ok(pad>2,kind);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(Math.hypot(x+0.5-w/2,y+0.5-h/2)<=16){const i=((y+pad)*width+x+pad)*4;data.fill(255,i,i+4);}
  applyEffects(data,width,height,stack,scale,{x:pad,y:pad,w,h});
  const alpha=(x,y)=>data[(y*width+x)*4+3];
  assert.ok(alpha(pad-2,pad+16)>0,kind+' left overflow');assert.ok(alpha(pad+w+1,pad+16)>0,kind+' right overflow');
  assert.equal(alpha(0,0),0,kind+' no distant alpha');assert.ok(alpha(pad+16,pad+16)>0,kind+' retains center');
 }
});
test('effect bounds accumulate, skip disabled effects and enforce allocation budget',async()=>{
 const {effectPadding,effectSurfaceSize}=await import('../src/studio-effect-bounds.js');
 const blur={kind:'gaussian',amount:64,enabled:true},box={kind:'box',amount:64,enabled:true};
 assert.equal(effectPadding([blur,box],128,128),258);assert.equal(effectPadding([{...blur,enabled:false}],128,128),0);
 const big=effectSurfaceSize(4096,4096,Array.from({length:8},()=>({kind:'zoom',amount:100,enabled:true})),1);
 assert.ok(big.width*big.height<=20_000_000);assert.ok(big.width<=16384&&big.height<=16384);assert.ok(big.scale>0);
});
test('tilt, rotation and displacement retain the original layer coordinate domain',async()=>{
 const {effectPadding}=await import('../src/studio-effect-bounds.js');
 for(const e of [{kind:'tilt',amount:10},{kind:'spin',amount:80},{kind:'bulge',amount:80},{kind:'pinch',amount:80},{kind:'twirl',amount:90},{kind:'bend',amount:80},{kind:'ripple',amount:80}])assert.ok(effectPadding([{...e,enabled:true}],64,32)>0,e.kind);
});