const { test } = require('node:test');
const assert = require('node:assert/strict');

const vector = import('../src/vectorize.js');

function image(width, height, fill = [0, 0, 0, 0]) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) data.set(fill, i * 4);
  return { width, height, data };
}
function pixel(img, x, y, rgba) { img.data.set(rgba, (y * img.width + x) * 4); }
function alpha(img, x, y) { return img.data[(y * img.width + x) * 4 + 3]; }

test('traces transparent PNG pixels into paths without a backdrop or embedded raster', async () => {
  const { traceImageData } = await vector;
  const img = image(10, 10);
  for (let y = 2; y < 8; y++) for (let x = 2; x < 8; x++) pixel(img, x, y, [240, 40, 20, 255]);
  const svg = traceImageData(img, { detail: 'balanced', outputWidth: 100, outputHeight: 100 });
  assert.match(svg, /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" width="100" height="100" viewBox="0 0 10 10">/);
  assert.match(svg, /<path fill="#f02814"/);
  assert.ok(!/<image\b|<rect\b|<filter\b|fill="#ffffff"/i.test(svg));
  assert.match(svg, /fill-rule="evenodd"/);
  assert.ok(svg.endsWith('</svg>'));
});

test('fully transparent images produce empty transparent SVG artwork', async () => {
  const { traceImageData } = await vector;
  const svg = traceImageData(image(8, 8));
  assert.ok(svg.startsWith('<svg '));
  assert.ok(svg.endsWith('></svg>'));
  assert.ok(!svg.includes('<path'));
});

test('semi-transparent artwork keeps opacity when traced', async () => {
  const { traceImageData } = await vector;
  const img = image(8, 8);
  for (let y = 1; y < 7; y++) for (let x = 1; x < 7; x++) pixel(img, x, y, [20, 60, 210, 128]);
  const svg = traceImageData(img);
  assert.match(svg, /fill-opacity="0\.502"/);
  assert.ok(!svg.includes('fill="#ffffff"'));
});

test('background removal removes only matching edge-connected pixels', async () => {
  const { removeConnectedBackground } = await vector;
  const img = image(10, 10, [255, 255, 255, 255]);
  // Enclosed white center must survive removal of a white exterior.
  for (let y = 3; y <= 6; y++) for (let x = 3; x <= 6; x++) {
    if (x === 3 || x === 6 || y === 3 || y === 6) pixel(img, x, y, [10, 60, 200, 255]);
  }
  assert.equal(removeConnectedBackground(img, 28), 84);
  assert.equal(alpha(img, 0, 0), 0);
  assert.equal(alpha(img, 4, 4), 255);
  assert.equal(alpha(img, 3, 3), 255);
  const { traceImageData } = await vector;
  const svg = traceImageData(img);
  assert.ok(svg.includes('#0a3cc8'));
  assert.match(svg, /<path fill="#ffffff"/, 'the enclosed white center remains a vector shape');
});

test('already-transparent edges and unrelated corner colors are left alone', async () => {
  const { removeConnectedBackground } = await vector;
  const transparent = image(8, 8);
  pixel(transparent, 3, 3, [12, 30, 200, 255]);
  assert.equal(removeConnectedBackground(transparent), 0);
  assert.equal(alpha(transparent, 3, 3), 255);
  const mixed = image(2, 2);
  [[255, 0, 0, 255], [0, 255, 0, 255], [0, 0, 255, 255], [255, 255, 0, 255]]
    .forEach((p, i) => mixed.data.set(p, i * 4));
  assert.equal(removeConnectedBackground(mixed, 20), 0);
});

test('everywhere mode clears enclosed O-shaped holes on white or black backgrounds', async () => {
  const { removeBackgroundColor } = await vector;
  for (const shade of [255, 0]) {
    const background = [shade, shade, shade, 255];
    const original = image(12, 12, background);
    // Simulate a solid red O with a 4x4 background-colored counter (letter hole).
    for (let y = 2; y < 10; y++) for (let x = 2; x < 10; x++) {
      if (x < 4 || x >= 8 || y < 4 || y >= 8) pixel(original, x, y, [240, 60, 20, 255]);
    }
    const outside = { ...original, data: new Uint8ClampedArray(original.data) };
    const everywhere = { ...original, data: new Uint8ClampedArray(original.data) };
    assert.equal(removeBackgroundColor(outside, 28, 'edges'), 80);
    assert.equal(alpha(outside, 0, 0), 0);
    assert.equal(alpha(outside, 5, 5), 255, 'edge-only mode must protect enclosed pixels');
    assert.equal(alpha(outside, 3, 3), 255, 'edge-only mode must preserve the red O');
    assert.equal(removeBackgroundColor(everywhere, 28, 'all'), 96);
    assert.equal(alpha(everywhere, 0, 0), 0);
    assert.equal(alpha(everywhere, 5, 5), 0, 'everywhere mode must clear the letter hole');
    assert.equal(alpha(everywhere, 3, 3), 255, 'everywhere mode must preserve the red O');
    assert.equal(alpha(original, 5, 5), 255, 'source image is unchanged');
  }
});

test('everywhere mode preserves different-colored details and existing transparency', async () => {
  const { removeBackgroundColor } = await vector;
  const img = image(8, 8, [255, 255, 255, 255]);
  pixel(img, 3, 3, [0, 0, 0, 255]);
  pixel(img, 4, 4, [255, 255, 255, 0]);
  assert.equal(removeBackgroundColor(img, 28, 'all'), 62);
  assert.equal(alpha(img, 3, 3), 255);
  assert.equal(alpha(img, 4, 4), 0);
  assert.throws(() => removeBackgroundColor(img, 28, 'unexpected'), /Invalid background removal mode/);
});


test('circular logos use smooth Bézier curves without pixel-staircase paths', async () => {
  const { traceImageData } = await vector;
  const disc = image(72, 72);
  for (let y = 0; y < 72; y++) for (let x = 0; x < 72; x++) {
    if (Math.hypot(x - 35.5, y - 35.5) <= 26) pixel(disc, x, y, [42, 105, 180, 255]);
  }
  const svg = traceImageData(disc, { detail: 'balanced' });
  assert.match(svg, /<path fill="#2a69b4"/);
  assert.match(svg, /C[\d.]+ [\d.]+ [\d.]+ [\d.]+ [\d.]+ [\d.]+/, 'curves are real SVG cubic Béziers');
  assert.ok((svg.match(/L/g) || []).length < 16, 'curved contours should not follow each pixel');
  assert.ok(!svg.includes('<image'));
});

test('hard rectangular logo corners remain straight and editable', async () => {
  const { traceImageData } = await vector;
  const square = image(60, 60);
  for (let y = 12; y < 48; y++) for (let x = 12; x < 48; x++) pixel(square, x, y, [20, 40, 80, 255]);
  const svg = traceImageData(square);
  assert.match(svg, /<path fill="#142850"/);
  assert.ok(!svg.includes('C'), 'straight logo outlines should not be needlessly rounded');
});

test('smooth vector counters keep true transparency in letters and rings', async () => {
  const { traceImageData } = await vector;
  const ring = image(64, 64);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const radius = Math.hypot(x - 31.5, y - 31.5);
    if (radius < 23 && radius > 11) pixel(ring, x, y, [15, 100, 210, 255]);
  }
  const svg = traceImageData(ring);
  assert.equal((svg.match(/<path /g) || []).length, 1);
  assert.equal((svg.match(/M[\d.]+/g) || []).length, 2, 'outer contour and transparent hole both survive');
  assert.match(svg, /fill-rule="evenodd"/);
});

test('antialiased edges do not get split into opaque pixel-color bands', async () => {
  const { traceImageData } = await vector;
  const disc = image(48, 48);
  for (let y = 0; y < 48; y++) for (let x = 0; x < 48; x++) {
    const coverage = Math.max(0, Math.min(255, Math.round(255 * (18.5 - Math.hypot(x - 24, y - 24)))));
    pixel(disc, x, y, [240, 40, 80, coverage]);
  }
  const svg = traceImageData(disc);
  assert.equal((svg.match(/<path /g) || []).length, 1);
  assert.match(svg, /C[\d.]+/);
});


test('JPEG-like white-background logos produce two solid inks, not hundreds of edge shades', async () => {
  const { traceImageData } = await vector;
  const { flatLogoLayers } = await import('../src/logo-trace.js');
  const logo = image(520, 140);
  for (let y = 0; y < logo.height; y++) for (let x = 0; x < logo.width; x++) {
    const noise = (x * 29 + y * 31 + x * y * 3) % 9 - 4;
    const gold = x >= 26 && x < 111 && y >= 29 && y < 109;
    const text = x >= 156 && x < 489 && y >= 61 && y < 93 &&
      (x % 21 < 4 || (y % 15 < 3 && x % 21 < 17));
    const rgb = gold ? [201, 136, 19] : text ? [106, 115, 137] : [251, 251, 250];
    pixel(logo, x, y, [...rgb.map(c => Math.min(255, Math.max(0, c + noise))), 255]);
  }
  const layers = flatLogoLayers(logo);
  assert.ok(layers, 'should detect a flat wordmark on a matte');
  assert.equal(layers.colors.length, 2, 'JPEG-colored pixels should not spawn additional inks');
  const svg = traceImageData(logo);
  assert.equal((svg.match(/<path /g) || []).length, 3, 'a backdrop and two solid ink layers');
  assert.ok(svg.length < 12000, 'SVG must not be dominated by pixel-edge fragments');
  assert.ok(!svg.includes('<image'), 'export remains editable vector paths');
  assert.ok(layers.colors.some(c => c[0] > c[2] + 70), 'gold symbol color preserved');
  assert.ok(layers.colors.some(c => c[2] > c[0]), 'cool gray type color preserved');

  const clean = { width: logo.width, height: logo.height, data: new Uint8ClampedArray(logo.data) };
  const { removeBackgroundColor } = await vector;
  assert.ok(removeBackgroundColor(clean, 28, 'all') > 50000);
  const withoutMatte = flatLogoLayers(clean);
  assert.ok(withoutMatte, 'removed JPEG matte should still use the logo tracer');
  assert.equal(withoutMatte.colors.length, 2, 'removed backdrop must not become a third fringe color');
  const transparentSvg = traceImageData(clean);
  assert.equal((transparentSvg.match(/<path /g) || []).length, 2);
  assert.ok(transparentSvg.length < 12000);
});

test('photo-like gradient content is not flattened into an arbitrary logo palette', async () => {
  const { flatLogoLayers } = await import('../src/logo-trace.js');
  const img = image(160, 100, [255,255,255,255]);
  for (let y = 20; y < 80; y++) for (let x = 10; x < 150; x++) {
    pixel(img, x, y, [Math.round(255*x/160), Math.round(255*y/100), Math.round(200-100*x/160), 255]);
  }
  assert.equal(flatLogoLayers(img), null);
});


test('antialiased lettering retains fractional stroke contours instead of pixel-center steps', async () => {
  const { smoothCoverageContours } = await import('../src/smooth-contours.js');
  const width=32, height=24, alpha = new Uint8Array(width*height);
  // A narrow glyph stem with uneven antialiased edge coverage; many source
  // pixels are only partly covered (typical screenshot/JPEG typography).
  for(let y=4;y<20;y++) for(let x=0;x<width;x++){
    const horizontal = Math.max(0, Math.min(1, x-8.15, 12.72-x));
    const vertical = Math.max(0, Math.min(1, y-3.8, 19.25-y));
    alpha[y*width+x]=Math.round(255*Math.min(horizontal,vertical));
  }
  const path = smoothCoverageContours(alpha,width,height,.25,.5);
  assert.ok(path.startsWith('M') && path.endsWith('Z'));
  assert.match(path, /\d+\.\d+/, 'outline should contain interpolated fractional coordinates');
  assert.ok(path.length < 1400, 'a thin glyph must not become hundreds of stair-step nodes');
});

test('subpixel glyph tracing preserves O counters and separates adjacent letters', async () => {
  const { smoothCoverageContours } = await import('../src/smooth-contours.js');
  const width=90, height=48, field = new Uint8Array(width*height);
  for(let y=0;y<height;y++) for(let x=0;x<width;x++){
    let coverage=0;
    for(const centerX of [23,66]){
      const radius = Math.hypot(x-centerX,y-24);
      const outside = Math.max(0,Math.min(1,15.45-radius));
      const inside = Math.max(0,Math.min(1,radius-7.65));
      coverage=Math.max(coverage,Math.min(outside,inside));
    }
    field[y*width+x]=Math.round(255*coverage);
  }
  const path=smoothCoverageContours(field,width,height,.28,.5);
  assert.equal((path.match(/M/g)||[]).length,4,
    'two distinct letter outlines and two transparent counters must survive');
  assert.ok(path.length<7000);
});

test('flat JPEG-logo detection keeps measured coverage for lighter thin strokes', async () => {
  const { flatLogoLayers } = await import('../src/logo-trace.js');
  const img=image(180,70,[250,250,249,255]);
  for(let y=10;y<60;y++) for(let x=17;x<42;x++) pixel(img,x,y,[204,143,15,255]);
  for(let y=20;y<51;y++) for(let x=60;x<158;x++){
    const edge = x===60||x===157 ? 0.63 : 1;
    const hairline = y===32 ? .48 : (y===33||y===34 ? 1 : y===35 ? .35 : 0);
    if(!hairline)continue;
    const coverage=edge*hairline;
    const ink=[108,119,142];
    pixel(img,x,y,[...ink.map(c=>Math.round(250*(1-coverage)+c*coverage)),255]);
  }
  const logo=flatLogoLayers(img,'detailed');
  assert.ok(logo,'flat, two-ink wordmark should use the logo tracer');
  assert.ok(Array.isArray(logo.coverage) && logo.coverage.length>=2);
  const grayIndex=logo.colors.findIndex(color=>color[2]>color[0]);
  assert.ok(grayIndex>=0, 'gray lettering must retain its own color');
  const weak=logo.coverage[grayIndex][32*180+100];
  const core=logo.coverage[grayIndex][33*180+100];
  assert.ok(weak>0&&weak<core,
    'a partly covered hairline pixel must be retained rather than discarded');
});


test('opaque-background high-detail tracing keeps the solid logo rectangle sharp', async () => {
  const { traceImageData } = await vector;
  const logo=image(96,76,[255,255,255,255]);
  for(let y=15;y<59;y++) for(let x=12;x<74;x++) pixel(logo,x,y,[205,142,20,255]);
  const svg=traceImageData(logo,{detail:'detailed'});
  const gold=svg.match(/<path fill="#cd8e14"[^>]* d="([^"]+)"/);
  assert.ok(gold,'solid rectangular artwork must be identified as its own ink');
  assert.ok(!gold[1].includes('C'), 'sharp rectangular corners must not be rounded by the text tracer');
  assert.ok(gold[1].length < 450,'solid rectangle should remain a compact editable path');
});

test('small transparent antialiased artwork uses measured alpha and preserves color, opacity and holes',async()=>{
 const {flatLogoLayers}=await import('../src/logo-trace.js'),{traceImageData}=await vector;
 const img=image(24,24);
 for(let y=0;y<24;y++)for(let x=0;x<24;x++){const r=Math.hypot(x+.5-12,y+.5-12),a=Math.max(0,Math.min(1,8.8-r,r-4.1));pixel(img,x,y,[30,90,180,Math.round(a*180)]);}
 const logo=flatLogoLayers(img,'detailed');assert.ok(logo?.coverage?.[0],'transparent antialias coverage is not a binary mask');assert.ok(logo.coverage[0].some(v=>v>0&&v<128));assert.equal(Math.max(...logo.coverage[0]),255);
 const svg=traceImageData(img,{detail:'detailed',outputWidth:240,outputHeight:240});assert.match(svg,/fill-opacity="0\.706"/);assert.equal((svg.match(/<path /g)||[]).length,1);assert.equal((svg.match(/M[\d.]+/g)||[]).length,2);assert.match(svg,/C[\d.]+/);
});
test('coverage coordinates use pixel centers rather than shifting fractional contours half a pixel',async()=>{
 const {smoothCoverageContours}=await import('../src/smooth-contours.js');const w=8,h=8,a=new Uint8Array(w*h);for(let y=2;y<6;y++)for(let x=2;x<6;x++)a[y*w+x]=255;
 const path=smoothCoverageContours(a,w,h,.1,.1);const {parseVectorPath}=await import('../src/vector-path.js');const endpoints=parseVectorPath(path).filter(c=>c.values.length>=2).flatMap(c=>c.values.slice(-2));assert.ok(endpoints.every(n=>n>=1.99&&n<=6.01),'measured endpoints remain within the expected pixel edges');assert.equal(Math.min(...endpoints),2);assert.equal(Math.max(...endpoints),6);
});

test('transparent smooth multistop artwork uses one true gradient rather than color bands and survives shape editing',async()=>{
 const {traceImageData}=await vector;const {openVectorDocument,serializeVectorDocument,modifyVectorShape,undoVectorEdit}=await import('../src/vector-editor.js');
 const img=image(180,180);
 for(let y=10;y<170;y++)for(let x=15;x<165;x++){if(Math.abs(x-90)<6||Math.abs(y-90)<6)continue;const f=y/180;pixel(img,x,y,[Math.round(250*(1-f)),Math.round(30+60*f),Math.round(110+130*f),255]);}
 const svg=traceImageData(img,{traceOptions:{mode:'logo'},editable:true});
 assert.match(svg,/<linearGradient id="chomp-gradient"/);assert.match(svg,/fill="url\(#chomp-gradient\)"/);assert.ok(!svg.includes('<image'));
 const doc=openVectorDocument(svg);assert.ok(doc.gradient);assert.ok(doc.shapes.every(s=>s.gradient));assert.match(serializeVectorDocument(doc),/<linearGradient/);
 const id=doc.shapes[0].id;modifyVectorShape(doc,id,{fill:'#ffffff'});assert.equal(doc.shapes[0].gradient,false);undoVectorEdit(doc);assert.equal(doc.shapes[0].gradient,true);
 assert.ok(traceImageData(img,{traceOptions:{mode:'logo',colors:4}}).includes('<linearGradient'),'palette size must not disable gradient reconstruction');
});

test('opaque multistop gradients remain native vectors across every tracing mode and explicit palette limits',async()=>{
 const {traceImageData}=await vector;
 const img=image(120,80);
 for(let y=0;y<80;y++)for(let x=0;x<120;x++){const f=Math.abs(x-59.5)/59.5;pixel(img,x,y,[Math.round(45+190*f),Math.round(30+80*f),Math.round(240-190*f),255]);}
 for(const mode of ['auto','logo','artwork','lineart','photo']){
   const svg=traceImageData(img,{traceOptions:{mode,colors:4},editable:true});
   assert.match(svg,/<linearGradient/);assert.doesNotMatch(svg,/<image/);
 }
});
test('radial paint is retained in editable SVG and survives geometry editing',async()=>{
 const {traceImageData}=await vector,{openVectorDocument,serializeVectorDocument,modifyVectorShape}=await import('../src/vector-editor.js');
 const img=image(128,128);
 for(let y=0;y<128;y++)for(let x=0;x<128;x++){const r=Math.hypot(x-63.5,y-63.5),f=Math.min(1,r/53);if(r<54)pixel(img,x,y,[Math.round(250-190*f),Math.round(180-120*f),Math.round(50+180*f),255]);}
 const svg=traceImageData(img,{traceOptions:{colors:3},editable:true});
 assert.match(svg,/<radialGradient/);const doc=openVectorDocument(svg);
 assert.equal(doc.gradient.type,'radial');assert.ok(doc.shapes.every(s=>s.gradient));
 modifyVectorShape(doc,doc.shapes[0].id,{hidden:true});assert.doesNotMatch(serializeVectorDocument(doc),/<radialGradient/);
});
test('supported circles reconstruct four cubic spans rather than pixel stair steps',async()=>{
 const {smoothColorContours}=await import('../src/smooth-contours.js');
 const w=96,h=96,indices=new Int16Array(w*h).fill(-1);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(Math.hypot(x+.5-48,y+.5-48)<32)indices[y*w+x]=0;
 const path=smoothColorContours(indices,w,h,0,1.15,.5);
 assert.equal((path.match(/C/g)||[]).length,4);
});
test('coverage cleanup removes weak isolated artifacts but protects thin connected strokes',async()=>{
 const {cleanTraceCoverage}=await import('../src/trace-segmentation.js');
 const w=32,h=32,a=new Uint8Array(w*h);a[4*w+4]=160;a[8*w+8]=255;
 for(let y=10;y<25;y++)a[y*w+20]=200;
 const result=cleanTraceCoverage(a,w,h,50);assert.equal(result[4*w+4],0);assert.equal(result[8*w+8],255);assert.equal(result[15*w+20],200);assert.equal(a[4*w+4],160);
});

test('mixed artwork preserves independent gradients and a flat shape through editing and export',async()=>{
 const {traceImageData}=await vector,{openVectorDocument,serializeVectorDocument,modifyVectorShape,undoVectorEdit}=await import('../src/vector-editor.js');
 const img=image(200,100);
 for(let y=10;y<90;y++)for(let x=8;x<68;x++){const t=(x-8)/59;pixel(img,x,y,[Math.round(250-190*t),50,Math.round(20+200*t),255]);}
 for(let y=10;y<90;y++)for(let x=85;x<145;x++){const t=(y-10)/79;pixel(img,x,y,[40,Math.round(50+190*t),Math.round(240-180*t),255]);}
 for(let y=30;y<70;y++)for(let x=160;x<190;x++)pixel(img,x,y,[240,160,30,255]);
 const svg=traceImageData(img,{traceOptions:{mode:'artwork',colors:4},editable:true}),doc=openVectorDocument(svg);
 assert.equal(Object.keys(doc.gradients).length,2);
 assert.ok(doc.shapes.some(s=>!s.gradient));
 const id=doc.shapes.find(s=>s.gradient).id,original=doc.shapes.find(s=>s.id===id).gradientId;
 modifyVectorShape(doc,id,{fill:'#ffffff'});undoVectorEdit(doc);
 const reopened=openVectorDocument(serializeVectorDocument(doc));
 assert.equal(reopened.shapes.find(s=>s.id===id).gradientId,original);
 assert.equal(Object.keys(reopened.gradients).length,2);
});
