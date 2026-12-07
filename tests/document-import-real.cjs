const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {createDocumentImporter}=require('../electron/document-import.cjs');
function fixturePdf(){
 const stream='q 100 0 0 100 0 0 cm /Im0 Do Q\n';
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 100 100] /Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R >>','<< /Length '+Buffer.byteLength(stream)+' >>\nstream\n'+stream+'endstream','<< /Type /XObject /Subtype /Image /Width 2 /Height 2 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Length 12 >>\nstream\n'+Buffer.from([255,0,0,0,255,0,0,0,255,255,255,255]).toString('latin1')+'\nendstream'];
 let text='%PDF-1.4\n',offsets=[0];objects.forEach((obj,i)=>{offsets.push(Buffer.byteLength(text,'latin1'));text+=(i+1)+' 0 obj\n'+obj+'\nendobj\n';});
 const xref=Buffer.byteLength(text,'latin1');text+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';return Buffer.from(text,'latin1');
}
module.exports={fixturePdf};
if(require.main===module)(async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'chomp-real-document-')),importer=createDocumentImporter();
 try{
  const pdf=path.join(dir,'sample.pdf'),eps=path.join(dir,'sample.eps'),data=fixturePdf();await fs.writeFile(pdf,data);
  const images=await importer.convert(pdf);assert.equal(images.length,1);const image=await fs.readFile(images[0]);assert.equal(image.subarray(1,4).toString(),'PNG');assert.equal(image.readUInt32BE(16),2);assert.equal(image.readUInt32BE(20),2);assert.deepEqual(await fs.readFile(pdf),data);
  const source='%!PS-Adobe-3.0 EPSF-3.0\n%%BoundingBox: 0 0 100 100\n1 0 0 setrgbcolor\n10 10 moveto 90 10 lineto 90 90 lineto closepath fill\nshowpage\n%%EOF\n';
  await fs.writeFile(eps,source);const result=await importer.convert(eps);assert.equal(result.length,1);const svg=await fs.readFile(result[0],'utf8');assert.match(svg,/<svg[\s>]/);assert.match(svg,/<(?:path|polygon|rect)\b/);assert.match(svg,/viewBox="0(?:\.0+)? 0(?:\.0+)? 100(?:\.0+)? 100(?:\.0+)?"|width="100(?:\.0+)?(?:pt|px)?"/);assert.equal(await fs.readFile(eps,'utf8'),source);
  await importer.clear();await assert.rejects(fs.stat(images[0]),{code:'ENOENT'});console.log('PASS: actual standalone bundled PDF extraction and EPS vector conversion.');
 }finally{importer.dispose();await fs.rm(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
