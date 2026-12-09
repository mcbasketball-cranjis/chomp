'use strict';
const {_electron:electron,expect}=require('@playwright/test'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs/promises'),os=require('node:os');
(async()=>{const dir=await fs.mkdtemp(path.join(os.tmpdir(),'chomp-clipboard-'));let app;try{
 const root=path.resolve(__dirname,'..'),env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
 const exe=process.env.CHOMP_TEST_EXECUTABLE;app=await electron.launch({...(exe?{executablePath:exe}:{}),args:[...(exe?[]:[root]),'--user-data-dir='+path.join(dir,'profile')],env});
 const page=await app.firstWindow();page.setDefaultTimeout(15000);await page.click('#studio-open');
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect x="4" y="4" width="24" height="24" fill="#ff0000"/></svg>',layers=page.locator('#s-layers button'),workspace=page.locator('#studio-workspace'),type=page.locator('#s-layer-type'),key=process.platform==='darwin'?'Meta':'Control';
 const press=async k=>{await workspace.focus();await page.keyboard.press(key+'+'+k);};
 const png=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=32;const x=c.getContext('2d');x.fillStyle='#ff0000';x.fillRect(0,0,16,32);x.fillStyle='#0000ff';x.fillRect(16,0,16,32);return c.toDataURL();});
 const external=async data=>app.evaluate(async({clipboard,ClipboardItem},data)=>{const representations={};if(data.text)representations['text/plain']=data.text;if(data.svg)representations['image/svg+xml']=new Blob([data.svg],{type:'image/svg+xml'});if(data.png)representations['image/png']=new Blob([new Uint8Array(Buffer.from(data.png.split(',')[1],'base64'))],{type:'image/png'});await clipboard.write([new ClipboardItem(representations)]);},data);
 await external({png});await press('v');await expect(layers).toHaveCount(1);await expect(type).toHaveText('Image');
 await press('c');await press('v');await expect(layers).toHaveCount(2);await expect(type).toHaveText('Image');
 await page.click('[data-tool="wand"]');const canvas=page.locator('canvas[aria-label="Artwork canvas"]'),box=await canvas.boundingBox();await page.mouse.click(box.x+box.width*.65,box.y+box.height*.65);await expect(page.locator('#s-selection-count')).toContainText('px selected');await press('c');await press('v');await expect(layers).toHaveCount(3);await expect(type).toHaveText('Image');
 await external({text:svg});await press('v');await expect(layers).toHaveCount(4);await expect(type).toHaveText('Vector');
 await press('c');await press('v');await expect(layers).toHaveCount(5);await expect(type).toHaveText('Vector');
 await external({text:'Unrelated external text'});await press('v');await expect(page.locator('#s-status')).toContainText('Clipboard does not contain supported artwork');await expect(layers).toHaveCount(5);
 await press('c');await expect(page.locator('#s-status')).toContainText('Layer copied');const payload=await page.evaluate(()=>window.desktop.studioReadClipboard());assert.ok(payload.text||payload.svg);assert.ok(payload.png?.length);
 // New project tabs preserve clipboard ownership and the editable source.
 await page.click('#s-new');await page.locator('.studio-new-dialog [data-size="1080,1080"]').click();await page.click('#s-new-confirm');await press('v');await expect(type).toHaveText('Vector');
 console.log('Native Electron clipboard: external raster/SVG, editable layers, pixel selection, cross-project paste passed.');
 }finally{
  // Fixtures intentionally leave modified documents open. Accept the real
  // unsaved-changes confirmation ONLY inside this disposable test process.
  if(app){console.log('Closing clipboard test application…');await app.evaluate(({dialog})=>{dialog.showMessageBoxSync=()=>1;});await app.close();console.log('Clipboard test application closed.');}
  await fs.rm(dir,{recursive:true,force:true,maxRetries:8,retryDelay:150});
 }})().catch(e=>{console.error(e);process.exitCode=1;});
