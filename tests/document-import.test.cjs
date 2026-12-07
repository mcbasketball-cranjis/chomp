const {test}=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs/promises');const os=require('node:os');const path=require('node:path');
const {createDocumentImporter,parseImageList}=require('../electron/document-import.cjs');
test('PDF preflight separates image masks and rejects oversized pictures',()=>{
  const rows=parseImageList('  1  0 image 100 200 rgb 3 8 image no 1 0\n  1  1 smask 100 200 gray 1 8 image no 2 0');
  assert.deepEqual(rows.map(r=>r.type),['image','smask']);
  assert.throws(()=>parseImageList('1 0 image 100000 100000 rgb'),/megapixel/);
});
test('document importer registers only extracted pictures and cleans staging',async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'chomp-doc-test-'));
  const input=path.join(dir,'sample.pdf');await fs.writeFile(input,'synthetic');
  const importer=createDocumentImporter({execute:async(tool,args)=>{
    assert.equal(tool,'pdfimages');
    if(args[0]==='-list')return{stdout:'1 0 image 10 10 rgb\n1 1 smask 10 10 gray'};
    await fs.writeFile(args[2]+'-000.png','image');await fs.writeFile(args[2]+'-001.png','mask');return{};
  }});
  try{const outputs=await importer.convert(input);assert.equal(outputs.length,1);assert.match(outputs[0],/-000\.png$/);assert.equal(await fs.readFile(input,'utf8'),'synthetic');await importer.clear();await assert.rejects(fs.stat(outputs[0]),{code:'ENOENT'});}finally{importer.dispose();await fs.rm(dir,{recursive:true,force:true});}
});
