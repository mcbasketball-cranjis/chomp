const {test}=require('node:test');const assert=require('node:assert/strict');
test('SVG path import normalizes relative and shorthand curves',async()=>{
 const {normalizePath}=await import('../src/studio-svg.js');
 assert.equal(normalizePath('m10,10 h20 v20 h-20 z'),'M10 10L30 10L30 30L10 30Z');
 assert.match(normalizePath('M0 0 Q15 30 30 0 T60 0'),/^M0 0C10 20 20 20 30 0C40 -20 50 -20 60 0$/);
 assert.match(normalizePath('M0 0 A10 10 0 0 1 10 10'),/^M0 0C.*10 10$/);
 assert.throws(()=>normalizePath('M0 0 A10 10 0 2 1 10 10'),/not supported/);
});

test('open SVG subpaths remain separate editable contours',async()=>{const {normalizePath}=await import('../src/studio-svg.js');assert.equal(normalizePath('M1 2L3 4M5 6L7 8'),'M1 2L3 4M5 6L7 8');});
