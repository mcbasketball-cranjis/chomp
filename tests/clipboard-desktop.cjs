'use strict';
const {_electron:electron,expect}=require('@playwright/test'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs/promises'),os=require('node:os');
(async()=>{const dir=await fs.mkdtemp(path.join(os.tmpdir(),'chomp-clipboard-'));let app;try{
 const root=path.resolve(__dirname,'..'),env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
 const exe=process.env.CHOMP_TEST_EXECUTABLE;app=await electron.launch({...(exe?{executablePath:exe}:{}),args:[...(exe?[]:[root]),'--user-data-dir='+path.join(dir,'profile')],env});
 const page=await app.firstWindow();page.setDefaultTimeout(15000);await page.click('#studio-open');
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect x="4" y="4" width="24" height="24" fill="#ff0000"/></svg>',layers=page.locator('#s-layers button'),workspace=page.locator('#studio-workspace'),type=page.locator('#s-layer-type'),key=process.platform==='darwin'?'Meta':'Control';
 const press=async k=>{await workspace.focus();await page.keyboard.press(key+'+'+k);};
 const png=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=32;const x=c.getContext('2d');x.fillStyle='#ff0000';x.fillRect(0,0,16,32);x.fillStyle='#0000ff';x.fillRect(16,0,16,32);return c.toDataURL();});
 const external=async data=>app.evaluate(async({clipboard,ClipboardItem},data)=>{const representations={};if(data.text)representations['text/plain']=data.text;if(data.svg){const bytes=new Blob([data.svg],{type:'image/svg+xml'});representations['image/svg+xml']=bytes;representations['web image/svg+xml']=bytes;}if(data.png)representations['image/png']=new Blob([new Uint8Array(Buffer.from(data.png.split(',')[1],'base64'))],{type:'image/png'});await clipboard.write([new ClipboardItem(representations)]);},data);
 await external({png});await press('v');await expect(layers).toHaveCount(1);await expect(type).toHaveText('Image');
 await press('c');await press('v');await expect(layers).toHaveCount(2);await expect(type).toHaveText('Image');
 await page.click('[data-tool="wand"]');const canvas=page.locator('canvas[aria-label="Artwork canvas"]'),box=await canvas.boundingBox();await page.mouse.click(box.x+box.width*.65,box.y+box.height*.65);await expect(page.locator('#s-selection-count')).toContainText('px selected');await press('c');await press('v');await expect(layers).toHaveCount(3);await expect(type).toHaveText('Image');
 await external({text:svg});await press('v');await expect(layers).toHaveCount(4);await expect(type).toHaveText('Vector');
 await press('c');await press('v');await expect(layers).toHaveCount(5);await expect(type).toHaveText('Vector');
 await external({text:'Unrelated external text'});await press('v');await expect(page.locator('#s-status')).toContainText('Clipboard does not contain supported artwork');await expect(layers).toHaveCount(5);
 await press('c');await expect(page.locator('#s-status')).toContainText('Layer copied');const payload=await page.evaluate(()=>window.desktop.studioReadClipboard());assert.ok(payload.text||payload.svg);assert.ok(payload.png?.length);
 // New project tabs preserve clipboard ownership and the editable source.
 await page.click('#s-new');await page.locator('.studio-new-dialog [data-size="1080,1080"]').click();await page.click('#s-new-confirm');await press('v');await expect(type).toHaveText('Vector');
 // Native SVG data (not text) must take precedence over an accompanying PNG.
 const styled='<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="32pt" height="32pt" viewBox="0 0 32 32"><defs><path id="shape" d="M4 4L28 4L28 28L4 28Z"/></defs><use xlink:href="#shape" fill="#ff0000" stroke="#222222" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/></svg>';
 const count=await layers.count();
 await external({svg:styled,png});
 const native=await page.evaluate(()=>window.desktop.studioReadClipboard());
 if(!native?.svg){
  const formats=await app.evaluate(async({clipboard})=>{
   const result=[];
   for(const item of await clipboard.read()){
    for(const type of item.types){
     try{
      const blob=await item.getType(type);
      result.push({type,size:blob.size,prefix:type.includes('svg')?Buffer.from(await blob.arrayBuffer()).subarray(0,32).toString('hex'):undefined});
     }catch(error){result.push({type,error:error.message});}
    }
   }
   return result;
  });
  assert.fail('Native SVG bytes must survive the clipboard: '+JSON.stringify({error:native?.vectorError,formats}));
 }
 await press('v');await expect(layers).toHaveCount(count+1);await expect(type).toHaveText('Vector');
 await external({text:'data:image/svg+xml;base64,'+Buffer.from(svg).toString('base64'),png});await press('v');await expect(layers).toHaveCount(count+2);await expect(type).toHaveText('Vector');
 // Real PDF clipboard bytes contain vector drawing commands, not a traced screenshot.
 const stream='1 0 0 rg\n4 4 24 24 re f\n',objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 32 32] /Resources << >> /Contents 4 0 R >>','<< /Length '+Buffer.byteLength(stream)+' >>\nstream\n'+stream+'endstream'];
 let document='%PDF-1.4\n',offsets=[0];for(let i=0;i<objects.length;i++){offsets.push(Buffer.byteLength(document));document+=(i+1)+' 0 obj\n'+objects[i]+'\nendobj\n';}const xref=Buffer.byteLength(document);document+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
 const pdfFormat='electron application/osclipboard;format="'+(process.platform==='darwin'?'public.pdf':'application/pdf')+'"';
 await app.evaluate(async({clipboard,ClipboardItem},p)=>{await clipboard.write([new ClipboardItem({[p.format]:new Blob([p.pdf],{type:'application/pdf'}),'image/png':new Blob([new Uint8Array(Buffer.from(p.png.split(',')[1],'base64'))],{type:'image/png'})})]);},{format:pdfFormat,pdf:document,png});
 await press('v');await expect(layers).toHaveCount(count+3,{timeout:30000});await expect(type).toHaveText('Vector');
 // A raw application-specific flavor should be recognized by SVG signature,
 // without relying on an accompanying text or standard MIME representation.
 await app.evaluate(async({clipboard,ClipboardItem},source)=>{await clipboard.write([new ClipboardItem({'electron application/osclipboard;format="com.chomp.test.vector"':new Blob([source])})]);},svg);
 await press('v');await expect(layers).toHaveCount(count+4);await expect(type).toHaveText('Vector');
 // Unsupported opaque clipboard formats are identified, not exposed or pasted.
 await app.evaluate(async({clipboard,ClipboardItem})=>{await clipboard.write([new ClipboardItem({'electron application/osclipboard;format="com.chomp.test.opaque"':new Blob(['opaque fixture'])})]);});
 await press('v');await expect(page.locator('#s-status')).toContainText('com.chomp.test.opaque');await expect(layers).toHaveCount(count+4);
 // Browser clipboard events can supply SVG even if the native item is opaque.
 await workspace.evaluate((el,source)=>{const transfer=new DataTransfer();transfer.setData('image/svg+xml',source);el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:transfer,bubbles:true,cancelable:true}));},svg);
 await expect(layers).toHaveCount(count+5);await expect(type).toHaveText('Vector');
 console.log('Native Electron clipboard: external raster, native SVG, SVG URI, PDF artwork, editable layers, pixel selection, cross-project paste passed.');
 }finally{
  // Fixtures intentionally leave modified documents open. Accept the real
  // unsaved-changes confirmation ONLY inside this disposable test process.
  if(app){console.log('Closing clipboard test application…');await app.evaluate(({dialog})=>{dialog.showMessageBoxSync=()=>1;});await app.close();console.log('Clipboard test application closed.');}
  await fs.rm(dir,{recursive:true,force:true,maxRetries:8,retryDelay:150});
 }})().catch(e=>{console.error(e);process.exitCode=1;});
