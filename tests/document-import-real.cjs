const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {createDocumentImporter}=require('../electron/document-import.cjs');
function fixturePdf(vector=false){
 const stream=vector?'0 0.6 0.3 rg 12 12 76 76 re f\n':'q 100 0 0 100 0 0 cm /Im0 Do Q\n';
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 100 100] /Resources '+(vector?'<< >>':'<< /XObject << /Im0 5 0 R >> >>')+' /Contents 4 0 R >>','<< /Length '+Buffer.byteLength(stream)+' >>\nstream\n'+stream+'endstream','<< /Type /XObject /Subtype /Image /Width 2 /Height 2 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Length 12 >>\nstream\n'+Buffer.from([255,0,0,0,255,0,0,0,255,255,255,255]).toString('latin1')+'\nendstream'];
 if(vector)objects.pop();let text='%PDF-1.4\n',offsets=[0];objects.forEach((obj,i)=>{offsets.push(Buffer.byteLength(text,'latin1'));text+=(i+1)+' 0 obj\n'+obj+'\nendobj\n';});
 const xref=Buffer.byteLength(text,'latin1');text+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';return Buffer.from(text,'latin1');
}
module.exports={fixturePdf};
if(require.main===module)(async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'chomp-real-document-')),importer=createDocumentImporter();
 try{
  const pdf=path.join(dir,'sample.pdf'),eps=path.join(dir,'sample.eps'),data=fixturePdf();await fs.writeFile(pdf,data);
  const images=await importer.convert(pdf);assert.equal(images.length,1);const image=await fs.readFile(images[0]);assert.equal(image.subarray(1,4).toString(),'PNG');assert.equal(image.readUInt32BE(16),2);assert.equal(image.readUInt32BE(20),2);const sharp=require('sharp');const rgba=await sharp(image).ensureAlpha().raw().toBuffer();assert.ok(rgba.some((v,i)=>i%4===3&&v>0),'PDF extraction must contain visible pixels');assert.ok(rgba.some((v,i)=>i%4===0&&v>100),'PDF picture must retain color');assert.deepEqual(await fs.readFile(pdf),data);
  const vector=path.join(dir,'vector-logo.pdf');await fs.writeFile(vector,fixturePdf(true));const pages=await importer.convert(vector);assert.equal(pages.length,1);assert.match(pages[0],/page-001\.svg$/);const pagePixels=await sharp(pages[0]).ensureAlpha().raw().toBuffer();assert.ok(pagePixels.some((v,i)=>i%4===3&&v>0),'Vector-only PDF must produce visible artwork');
  const source='%!PS-Adobe-3.0 EPSF-3.0\n%%BoundingBox: 0 0 100 100\n1 0 0 setrgbcolor\n10 10 moveto 90 10 lineto 90 90 lineto closepath fill\nshowpage\n%%EOF\n';
  await fs.writeFile(eps,source);const result=await importer.convert(eps);assert.equal(result.length,1);const svg=await fs.readFile(result[0],'utf8');assert.match(svg,/<svg[\s>]/);assert.match(svg,/<(?:path|polygon|rect)\b/);assert.match(svg,/viewBox="0(?:\.0+)? 0(?:\.0+)? 100(?:\.0+)? 100(?:\.0+)?"|width="100(?:\.0+)?(?:pt|px)?"/);assert.equal(await fs.readFile(eps,'utf8'),source);const raster=await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer();assert.ok(raster.some((v,i)=>i%4===3&&v>0),'EPS must render visible artwork');const epsNoPage=path.join(dir,'no-showpage.eps');await fs.writeFile(epsNoPage,source.replace('showpage\n',''));const noPage=await importer.convert(epsNoPage);const pix=await sharp(noPage[0]).ensureAlpha().raw().toBuffer();assert.ok(pix.some((v,i)=>i%4===3&&v>0),'EPS without showpage must retain artwork');
  // Offset, negative and trailer bounds with CMYK paths; exercise the actual bundled engine.
  for(const [name,bounds] of [['offset',[200,300,300,400]],['negative',[-150,-60,-50,40]],['large-offset',[1200,1300,1300,1400]]]){
   const [x,y,X,Y]=bounds,source='%!PS-Adobe-3.0 EPSF-3.0\n%%BoundingBox: (atend)\n%%EndComments\n0 1 1 0 setcmykcolor\n'+(x+10)+' '+(y+10)+' moveto '+(X-10)+' '+(y+10)+' lineto '+(X-10)+' '+(Y-10)+' lineto closepath fill\n%%Trailer\n%%BoundingBox: '+bounds.join(' ')+'\n%%EOF\n';
   const file=path.join(dir,name+'.eps');await fs.writeFile(file,source);
   const [out]=await importer.convert(file),info=await sharp(out).metadata(),pixels=await sharp(out).ensureAlpha().raw().toBuffer();
   assert.equal(info.width,100);assert.equal(info.height,100);assert.ok(pixels.some((v,i)=>i%4===3&&v>0),name+' must retain visible artwork');assert.equal(await fs.readFile(file,'utf8'),source);
  }
  const ai=path.join(dir,'illustrator.ai');await fs.writeFile(ai,fixturePdf(true));const [aiOut]=await importer.convert(ai);assert.match(aiOut,/illustrator-page-001\.svg$/);assert.ok((await sharp(aiOut).ensureAlpha().raw().toBuffer()).some((v,i)=>i%4===3&&v>0));
  const mixedAi=path.join(dir,'illustrator-image.ai');await fs.writeFile(mixedAi,fixturePdf());const [mixedOut]=await importer.convert(mixedAi);assert.match(mixedOut,/illustrator-image-page-001\.(?:svg|png)$/);
  const unsupportedAi=path.join(dir,'private.ai');await fs.writeFile(unsupportedAi,'unrecognized private Illustrator data');await assert.rejects(importer.convert(unsupportedAi),/PDF Compatible File/);
  await importer.clear();await assert.rejects(fs.stat(images[0]),{code:'ENOENT'});console.log('PASS: actual standalone bundled PDF extraction and EPS vector conversion.');
 }finally{importer.dispose();await fs.rm(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
