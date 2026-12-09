const {test}=require('node:test');const assert=require('node:assert/strict');
test('ICO pack and parse preserves directory, dimensions and PNG bytes',async()=>{
 const {packIco,icoFrames}=await import('../src/ico.js');
 const png=Uint8Array.from([137,80,78,71,13,10,26,10,1,2,3]);
 const bytes=packIco([16,32,256].map(size=>({width:size,height:size,data:png})));
 assert.deepEqual(icoFrames(bytes).map(f=>[f.width,f.height,f.png]),[[16,16,true],[32,32,true],[256,256,true]]);
 assert.deepEqual(icoFrames(bytes)[2].data,png);assert.throws(()=>icoFrames(bytes.slice(0,20)),/directory/);
 const broken=bytes.slice();new DataView(broken.buffer).setUint32(18,99999,true);assert.throws(()=>icoFrames(broken),/frame/);
});
test('export presets preserve web aspect ratio and SVG escapes text',async()=>{
 const {exportDimensions,vectorSvg}=await import('../src/studio-export.js');
 assert.deepEqual(exportDimensions({edge:1600},3200,1200),[1600,600]);
 assert.deepEqual(exportDimensions({width:1080,height:1920},1200,800),[1080,1920]);
 const l={type:'text',x:0,y:0,w:100,h:30,size:24,color:'#ff0000',opacity:1,text:'<script>&'};
 const svg=vectorSvg([l],120,80);assert.match(svg,/&lt;script&gt;&amp;/);assert.doesNotMatch(svg,/<script>/);assert.throws(()=>vectorSvg([{type:'image'}],120,80),/shape/);
});

test('SVG exports reversible vector masks and blend styles',async()=>{
 const {vectorSvg}=await import('../src/studio-export.js');
 const s=vectorSvg([{type:'path',x:0,y:0,w:100,h:100,originalW:100,originalH:100,d:'M0 0L100 0L100 100Z',color:'#ff0000',opacity:1,blend:'multiply',mask:[{size:.2,points:[[.1,.1],[.5,.5]],restore:false}]}],100,100);
 assert.match(s,/<mask id="chomp-mask-0"/);assert.match(s,/mask="url\(#chomp-mask-0\)"/);assert.match(s,/mix-blend-mode:multiply/);assert.match(s,/stroke="black"/);
});
