const test=require('node:test');const assert=require('node:assert/strict');
const load=()=>import('../src/metadata-inspect.js');
test('recognizes common JPEG, PNG and WebP metadata containers',async()=>{const {inspectMetadata}=await load();
const png=Uint8Array.from([137,80,78,71,13,10,26,10,0,0,0,0,101,88,73,102,0,0,0,0,0,0,0,0,73,69,78,68,0,0,0,0]);
const jpeg=Uint8Array.from([255,216,255,225,0,8,69,120,105,102,0,0,255,218]);
const webp=Uint8Array.from([82,73,70,70,12,0,0,0,87,69,66,80,88,77,80,32,0,0,0,0]);
for(const [b,k] of [[png,'EXIF'],[jpeg,'EXIF'],[webp,'XMP']])assert.deepEqual(inspectMetadata(b),{supported:true,complete:true,kinds:[k],possibleProvenance:false});
});
test('unverified provenance and unsupported or malformed data are not treated as clean',async()=>{const {inspectMetadata}=await load();assert.equal(inspectMetadata(Uint8Array.from([255,216,255,235,0,4,74,80,255,218])).possibleProvenance,true);assert.equal(inspectMetadata(Uint8Array.from([255,216,255,225,0,50])).complete,false);assert.equal(inspectMetadata(new Uint8Array()).supported,false);});
