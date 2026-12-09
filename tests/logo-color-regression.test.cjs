const {test}=require('node:test');
const assert=require('node:assert/strict');
test('matte-aware tracing retains distinct solid inks even when collinear with the matte',async()=>{
  const {flatLogoLayers}=await import('../src/logo-trace.js');
  const {removeBackgroundColor,traceImageData}=await import('../src/vectorize.js');
  const width=120,height=120,data=new Uint8ClampedArray(width*height*4);
  const inks=[[195,75,75],[225,165,165],[130,155,95],[110,145,180]];
  const centers=[[30,30],[90,30],[30,90],[90,90]];
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const index=centers.findIndex(([cx,cy])=>(x-cx)**2+(y-cy)**2<20**2);
    data.set([...(index<0?[255,255,255]:inks[index]),255],(y*width+x)*4);
  }
  const image={width,height,data};
  removeBackgroundColor(image,12,'edges');
  const layers=flatLogoLayers(image,'balanced',[255,255,255]);
  assert.ok(layers);
  centers.forEach(([x,y],i)=>{
    const index=layers.indices[y*width+x];
    assert.deepEqual(layers.colors[index]?.slice(0,3),inks[i]);
    assert.ok(layers.coverage[index][y*width+x]>=245);
  });
  const svg=traceImageData(image,{matteColor:[255,255,255]});
  for(const ink of inks)assert.ok(svg.includes('#'+ink.map(v=>v.toString(16).padStart(2,'0')).join('')));
  assert.ok(!svg.includes('fill="#ffffff"'));
});
