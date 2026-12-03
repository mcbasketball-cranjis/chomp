const test = require('node:test');
const assert = require('node:assert/strict');
const load = () => import('../src/image-cleanup.js');
const image = (w,h,fn) => ({width:w,height:h,data:Uint8ClampedArray.from({length:w*h*4},(_,i)=>fn(Math.floor(i/4)%w,Math.floor(i/4/w),i%4))});
const mse = (im,ground) => im.data.reduce((n,v,i)=>n+(i%4===3?0:(v-ground)**2),0);
test('flat images, disabled cleanup and tiny images are unchanged',async()=>{
 const {cleanupImage}=await load();
 for(const [im,opts] of [[image(10,10,(x,y,c)=>c===3?255:100),{}],[image(9,9,(x,y,c)=>c===3?255:x*y),{strength:0}],[image(1,2,(x,y,c)=>c===3?255:y),{}]]){
 const before=im.data.slice();assert.equal(cleanupImage(im,opts).changedPixels,0);assert.deepEqual(im.data,before);}
});
test('mild synthetic photographic noise improves at a 40 dB fidelity floor',async()=>{
 const {cleanupImage}=await load();const im=image(32,32,(x,y,c)=>c===3?255:100+((x+y)%2?5:-5));
 const before=mse(im,100),result=cleanupImage(im,{strength:80});assert.ok(result.changedPixels>0);assert.ok(result.psnr>=40);assert.ok(mse(im,100)<before);assert.equal(im.width,32);assert.equal(im.height,32);
});
test('hard edges and transparency boundaries stay intact',async()=>{
 const {cleanupImage}=await load();const im=image(12,12,(x,y,c)=>c===3?(x<4?128:255):x<7?50:210);const before=im.data.slice();cleanupImage(im,{strength:100});assert.deepEqual(im.data,before);
});
test('repeat runs are deterministic and invalid options fail',async()=>{
 const {cleanupImage}=await load();const a=image(20,20,(x,y,c)=>c===3?255:100+((x+y)%3-1)*4);const b={...a,data:a.data.slice()};assert.deepEqual(cleanupImage(a),cleanupImage(b));assert.deepEqual(a.data,b.data);assert.throws(()=>cleanupImage(a,{strength:NaN}));assert.throws(()=>cleanupImage({width:2,height:2,data:new Uint8ClampedArray(2)}));
});

test('optional sensor spot correction restores isolated hot and dead pixels in a synthetic flat-field camera fixture',async()=>{
 const {cleanupImage}=await load();const clean=image(64,64,(x,y,c)=>c===3?255:100);
 const im={...clean,data:clean.data.slice()};const hot=(32*64+32)*4,dead=(20*64+20)*4;
 im.data[hot]=230;im.data[dead+1]=5;const original=im.data.slice();
 const baseline={...im,data:im.data.slice()};cleanupImage(baseline,{strength:100});
 assert.deepEqual(baseline.data,original);
 const report=cleanupImage(im,{strength:100,correctSensorSpots:true});
 assert.deepEqual(im.data,clean.data);assert.equal(report.changedPixels,2);assert.ok(report.psnr>=40);
});
test('sensor correction does not alter a hard edge, transparent pixels or a thin high-contrast line',async()=>{
 const {cleanupImage}=await load();
 const im=image(40,40,(x,y,c)=>c===3?(x<3?128:255):x===20?240:x<10?70:150);
 const original=im.data.slice();cleanupImage(im,{strength:100,correctSensorSpots:true});
 assert.deepEqual(im.data,original);
});
