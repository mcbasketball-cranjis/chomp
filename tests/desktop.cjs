const { _electron: electron, expect } = require('@playwright/test');
const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const work = path.join(root, 'test-results');
(async () => {
  await fs.mkdir(work, { recursive: true });
  const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
  const executablePath = process.env.CHOMP_TEST_EXECUTABLE;
  const app = await electron.launch({ ...(executablePath ? { executablePath } : {}), args: [...(executablePath ? [] : [root]), `--user-data-dir=${path.join(work, 'profile')}`], env });
  try {
    const page = await app.firstWindow({timeout:30000}); page.setDefaultTimeout(15000); await page.waitForSelector('#compress');
    console.log('Desktop regression: app ready');
    const errors = []; page.on('pageerror', e => {errors.push(e.stack||e.message);console.error('Uncaught renderer error:',e.stack||e.message);});
    const updateState = await page.evaluate(() => window.desktop.getUpdateState());
    assert.equal(updateState.version, require('../package.json').version);
    assert.ok(['manual', 'automatic', 'unavailable', 'mac', 'mac-move'].includes(updateState.mode));
    await page.click('#updates-open');
    if(process.platform==='darwin'){
      await expect(page.locator('dialog.mac-settings-overlay')).toBeVisible();
      await expect(page.locator('#processing-workspace')).toBeVisible();
      await page.click('[data-settings-section="guides"]');
      await expect(page.locator('#pref-view-host')).toBeVisible();
      await page.click('[data-settings-section="toolbar"]');
      await expect(page.locator('#pref-toolbar-current')).toBeVisible();
    }
    await page.click('[data-settings-section="about"]');
    await expect(page.locator('#about-version')).toContainText(require('../package.json').version);
    await expect(page.locator('[data-settings-page="about"]')).toContainText('AGPL-3.0-or-later');
    await page.locator('[data-about-document="application"]').first().click();await expect(page.locator('#about-reader-text')).toContainText('Apache License');await page.click('#about-reader-close');
    await page.click('[data-settings-section="feedback"]');
    await page.locator('#feedback-status').evaluate(el=>{el.hidden=false;el.textContent='Feedback received. Thank you! Reference: inq-example1234567890123456789';});
    const receipt=await page.locator('#feedback-status').boundingBox(),send=await page.locator('#feedback-send').boundingBox();assert.ok(receipt.width>180&&receipt.height<150&&send.y>=receipt.y+receipt.height,'Feedback receipt must have a readable full-width row');
    await page.click('[data-settings-section="updates"]');
    await expect(page.locator('#updates-modal')).toBeVisible();
    await expect(page.locator('#updates-version')).toContainText(require('../package.json').version);
    await expect(page.locator('#product-track-panel')).toBeHidden();await expect(page.locator('#product-track')).toBeDisabled();await expect(page.locator('#updates-channel-panel')).toBeVisible();
    await page.click('#settings-back');
    await expect(page.locator('#updates-modal')).toBeHidden();
    await page.screenshot({ path: path.join(root, 'test-results', 'Chomp-preview.png') });
    // Studio uses the real sandbox bridge and native save dialog for ICO/SVG exports.
    await page.click('#studio-open');
    await expect(page.locator('#s-image-metadata')).toHaveCount(0);
    if(process.platform==='darwin'){await expect.poll(()=>app.evaluate(({Menu})=>{const image=Menu.getApplicationMenu().items.find(item=>item.label==='Image');return image?.submenu.items.some(item=>item.id==='studio-image-metadata'&&item.enabled)??false;})).toBe(true);await app.evaluate(({Menu,BrowserWindow})=>{const item=Menu.getApplicationMenu().getMenuItemById('studio-image-metadata');item.click(item,BrowserWindow.getAllWindows()[0]);});}else{await page.locator('.studio-menu-bar').getByRole('menuitem',{name:'Image',exact:true}).click();await page.locator('.studio-menu-popup [data-studio-command="image-metadata"]').click();}
    await expect(page.locator('.studio-metadata-dialog')).toBeVisible();await expect(page.locator('.studio-metadata-dialog [data-pick]')).toBeEnabled();await expect(page.locator('.studio-metadata-dialog [data-save]')).toBeDisabled();await page.locator('.studio-metadata-dialog [data-close]').click();
    await expect(page.locator('.studio-workspace')).toBeVisible();await expect(page.locator('.studio-new-tab')).toHaveCount(0);await expect(page.locator('.studio-canvas-size')).toHaveCount(0);if(process.platform!=='darwin'){await expect(page.locator('.studio-menu-bar')).toBeVisible();await page.locator('.studio-menu-bar').getByRole('menuitem',{name:'Image',exact:true}).click();await expect(page.locator('.studio-menu-popup [data-studio-command="canvas-size"]')).toBeVisible();await page.keyboard.press('Escape');}
    await expect(page.locator('#processing-workspace')).toBeHidden();
    await expect(page.locator('#studio-open')).toHaveAttribute('aria-current','page');
    await expect(page.locator('.studio-tool-grid button[data-tool]')).toHaveCount(17);await expect(page.locator('[data-tool="eraser"]')).toBeVisible();await expect(page.locator('[data-toolbar-command="mesh-warp"]')).toBeVisible();await expect(page.locator('.studio-ruler-top')).toBeVisible();await page.mouse.move(2,2);await page.locator('[data-tool="move"]').hover();await expect(page.locator('.studio-toolbar-tooltip')).toBeVisible();await expect(page.locator('.studio-toolbar-tooltip')).toContainText('Select / Move');await expect(page.locator('.studio-welcome')).toBeVisible();await page.click('#s-new');await expect(page.locator('.studio-new-dialog')).toBeVisible();await page.locator('.studio-new-dialog [data-size="1080,1080"]').click();await expect(page.locator('#s-new-meta')).toContainText('1,080 × 1,080');await page.selectOption('#s-new-unit','in');await expect(page.locator('#s-new-width')).toHaveValue('11.25');await page.selectOption('#s-new-unit','px');await expect(page.locator('#s-new-width')).toHaveValue('1080');await page.click('#s-new-save-preset');await page.fill('#s-new-preset-name','Regression square');await page.click('#s-new-preset-commit');await expect(page.locator('.studio-new-presets')).toContainText('Regression square');await page.click('#s-new-remove-preset');await expect(page.locator('.studio-new-presets')).not.toContainText('Regression square');await page.click('#s-new-confirm');await expect(page.locator('#s-canvas-info')).toHaveText('1080 × 1080 px');await page.click('#s-undo');await expect(page.locator('#s-canvas-info')).toHaveText('1200 × 800 px');await page.click('#s-zoom-in');await page.click('#s-fit');await expect(page.locator('#s-snap')).toBeChecked();
    await expect(page.locator('#s-undo svg')).toHaveCount(1);const layoutCommand=async id=>{await page.locator('#studio-workspace').focus();await page.keyboard.press(process.platform==='darwin'?'Meta+Shift+P':'Control+Shift+P');await page.locator('.studio-command-dialog [data-studio-command="'+id+'"]').click();};await expect(page.locator('#s-focus')).toHaveCount(0);await page.locator('.studio-panel-close[aria-label="Close Inspector"]').click();await expect(page.locator('.studio-inspector')).toBeHidden();await expect(page.locator('.studio-layers-panel')).toBeVisible();await layoutCommand('focus');await expect(page.locator('.studio-inspector')).toBeVisible();await page.locator('.studio-panel-close[aria-label="Close Layers panel"]').click();await expect(page.locator('.studio-layers-panel')).toBeHidden();await expect(page.locator('.studio-inspector')).toBeVisible();await layoutCommand('layers-toggle');await expect(page.locator('.studio-layers-panel')).toBeVisible();
    await page.locator('[data-tool="shape"]').click();await expect(page.locator('#s-shape-flyout')).toHaveCount(0);const toolSizes=await page.locator('.studio-tool-grid').evaluate(el=>{const a=el.querySelector('[data-tool="shape"]').getBoundingClientRect(),b=el.querySelector('[data-tool="brush"]').getBoundingClientRect();return {width:Math.abs(a.width-b.width)<1,height:Math.abs(a.height-b.height)<1};});assert.deepEqual(toolSizes,{width:true,height:true});await page.locator('[data-tool="shape"]').click({button:'right'});await expect(page.locator('#s-shape-menu button')).toHaveCount(10);await page.click('[data-shape-kind="rect"]');
    const canvas=page.locator('canvas[aria-label="Artwork canvas"]');
    // Drag a guide from the ruler, then undo without changing artwork.
    const guideCanvas=await canvas.boundingBox(),guideRuler=await page.locator('.studio-ruler-top').boundingBox();const gx=guideCanvas.x+guideCanvas.width/2,gy=guideCanvas.y+guideCanvas.height/2;await page.mouse.move(gx,guideRuler.y+10);await page.mouse.down();await page.mouse.move(gx,gy,{steps:6});await page.mouse.up();await expect(page.locator('.studio-reference-guides .studio-guide-line.y')).toHaveCount(1);await page.click('#s-undo');await expect(page.locator('.studio-reference-guides .studio-guide-line')).toHaveCount(0);await page.locator('.studio-ruler-top').click({button:'right'});await page.locator('.studio-guide-menu').getByRole('menuitem',{name:'Quarters · 25%, 50%, 75%'}).click();await expect(page.locator('.studio-guide-line.x')).toHaveCount(3);await page.click('#s-undo');await expect(page.locator('.studio-guide-line.x')).toHaveCount(0);await page.locator('#s-zoom').evaluate(el=>{el.value=el.max;el.dispatchEvent(new Event('change',{bubbles:true}));});await expect(page.locator('.studio-pixel-grid')).toBeVisible();
    // The real native viewport must expose every document corner, including
    // the left/top ruler clearance and the right/bottom scroll limits.
    const zoomBoard=page.locator('.studio-board');
    for(const [sx,sy] of [[0,0],[1,0],[0,1],[1,1]]){
      await zoomBoard.evaluate((el,[x,y])=>{el.scrollLeft=x*(el.scrollWidth-el.clientWidth);el.scrollTop=y*(el.scrollHeight-el.clientHeight);},[sx,sy]);
      await expect.poll(()=>canvas.evaluate((el,[x,y])=>{const r=el.getBoundingClientRect(),px=x?r.right-2:r.left+2,py=y?r.bottom-2:r.top+2;const hit=document.elementFromPoint(px,py);return hit===el?'canvas':JSON.stringify({hit:hit?.outerHTML.slice(0,180),canvas:{x:r.x,y:r.y,w:r.width,h:r.height},p:[px,py],board:{scrollLeft:el.closest('.studio-board').scrollLeft,scrollTop:el.closest('.studio-board').scrollTop,rect:el.closest('.studio-board').getBoundingClientRect().toJSON()},stage:el.closest('.studio-stage').getBoundingClientRect().toJSON()});},[sx,sy]),{message:'Canvas corner must remain reachable: '+sx+','+sy}).toBe('canvas');
    }
    await page.click('#s-actual');await expect(page.locator('#s-zoom')).toHaveValue('100');
    await expect.poll(()=>canvas.evaluate(el=>Math.abs(el.getBoundingClientRect().width-el.width))).toBeLessThan(1);
    await page.fill('#s-zoom','400');await page.locator('#s-zoom').press('Enter');await expect(page.locator('#s-zoom')).toHaveValue('400');
    await zoomBoard.evaluate(el=>{el.scrollLeft=(el.scrollWidth-el.clientWidth)/2;el.scrollTop=(el.scrollHeight-el.clientHeight)/2;});
    const unobstructedViewport=()=>zoomBoard.evaluate(el=>{const r=el.getBoundingClientRect(),style=getComputedStyle(el),left=parseFloat(style.getPropertyValue('--studio-overlay-left'))||0,right=parseFloat(style.getPropertyValue('--studio-overlay-right'))||0;return {x:r.x+left,y:r.y,width:el.clientWidth-left-right,height:el.clientHeight};});
    const viewportBox=await unobstructedViewport(),anchorX=viewportBox.x+viewportBox.width*.6,anchorY=viewportBox.y+viewportBox.height*.6;
    const anchor=()=>canvas.evaluate((el,[x,y])=>{const r=el.getBoundingClientRect();return [(x-r.left)*el.width/r.width,(y-r.top)*el.height/r.height];},[anchorX,anchorY]);
    const beforeAnchor=await anchor();await page.mouse.move(anchorX,anchorY);await page.keyboard.down('Alt');await page.mouse.wheel(0,-80);await page.keyboard.up('Alt');await expect.poll(async()=>Number(await page.locator('#s-zoom').inputValue())).toBeGreaterThan(400);
    const afterAnchor=await anchor();assert.ok(Math.hypot(afterAnchor[0]-beforeAnchor[0],afterAnchor[1]-beforeAnchor[1])<1,'Wheel zoom must keep the document point under the pointer');
    const currentZoom=await page.locator('#s-zoom').inputValue();await layoutCommand('focus');await expect(page.locator('#s-zoom')).toHaveValue(currentZoom);await layoutCommand('focus');await expect(page.locator('#s-zoom')).toHaveValue(currentZoom);
    const panBox=await unobstructedViewport(),scrollBefore=await zoomBoard.evaluate(el=>el.scrollLeft);await page.mouse.move(panBox.x+panBox.width*.65,panBox.y+panBox.height*.6);await page.mouse.down({button:'middle'});await page.mouse.move(panBox.x+panBox.width*.65-60,panBox.y+panBox.height*.6,{steps:6});await page.mouse.up({button:'middle'});await expect.poll(()=>zoomBoard.evaluate(el=>el.scrollLeft)).toBeGreaterThan(scrollBefore+30);
    await page.click('#s-fit');await expect(page.locator('.studio-pixel-grid')).toBeHidden();await expect(page.locator('#s-fit')).toHaveAttribute('aria-pressed','true');await expect.poll(()=>zoomBoard.evaluate(el=>Math.max(el.scrollWidth-el.clientWidth,el.scrollHeight-el.clientHeight))).toBeLessThan(2);
    // Contextual options wrap differently on native platforms. Recompute and
    // verify hit targets after every tool switch, not just after opening Studio.
    async function canvasPoint(x,y){
      await canvas.scrollIntoViewIfNeeded();
      await expect.poll(()=>canvas.evaluate((el,[x,y])=>{const r=el.getBoundingClientRect();return document.elementFromPoint(r.left+r.width*x,r.top+r.height*y)===el;},[x,y]),{message:'Drawing coordinates must hit the actual canvas'}).toBe(true);
      const r=await canvas.boundingBox();assert.ok(r&&r.width>0&&r.height>0);
      return {x:r.x+r.width*x,y:r.y+r.height*y};
    }
    async function canvasClick(x,y){const p=await canvasPoint(x,y);await page.mouse.click(p.x,p.y);}
    async function canvasDrag(x1,y1,x2,y2){
      const a=await canvasPoint(x1,y1),b=await canvasPoint(x2,y2);
      await page.mouse.move(a.x,a.y);await page.mouse.down();
      await page.mouse.move(b.x,b.y,{steps:8});await page.mouse.up();
    }
    const start=await canvasPoint(.2,.2),end=await canvasPoint(.6,.6);await page.mouse.move(start.x,start.y);await page.mouse.down();await page.mouse.move(end.x,end.y,{steps:5});await page.keyboard.down('Shift');await page.mouse.up();await page.keyboard.up('Shift');assert.ok(Math.abs(Number(await page.locator('#s-w').inputValue())-Number(await page.locator('#s-h').inputValue()))<=1,'Shift creates a square');
    await expect(page.locator('#s-layers button')).toHaveCount(1);
    await page.click('#s-lock');await expect(page.locator('#s-lock')).toHaveAttribute('aria-pressed','true');await page.click('#s-lock');await expect(page.locator('#s-lock')).toHaveAttribute('aria-pressed','false');
    await page.locator('[data-tool="move"]').click();await expect(page.locator('#s-handles rect')).toHaveCount(4);const beforeWidth=Number(await page.locator('#s-w').inputValue());const corner=await canvas.evaluate(el=>{const r=el.getBoundingClientRect(),s=document.querySelector('#s-selection').getBoundingClientRect();return [(s.right-r.left)/r.width,(s.bottom-r.top)/r.height];});await canvasDrag(corner[0],corner[1],Math.min(.95,corner[0]+.12),Math.min(.95,corner[1]+.12));assert.ok(Number(await page.locator('#s-w').inputValue())>beforeWidth,'dragging a corner resizes the selected layer');
    const context=page.locator('.studio-layer-menu');
    const layerRow=i=>page.locator('#s-layers [data-layer-index="'+i+'"]');
    await layerRow(0).click({button:'right'});await expect(context).toBeVisible();await expect(context.locator('[data-studio-command="rename-layer"]')).toBeEnabled();await expect(context.locator('[data-layer-submenu="Vector"]')).toBeVisible();await expect(context.locator('[data-layer-submenu="Adjustments"]')).toHaveCount(0);
    await context.locator('[data-studio-command="duplicate"]').click();await expect(page.locator('#s-layers button')).toHaveCount(2);await expect(context).toBeHidden();await page.fill('#s-layer-search','not-a-layer');await expect(page.locator('#s-layer-empty')).toHaveText('No matching layers.');await page.fill('#s-layer-search','');await expect(page.locator('#s-layers button')).toHaveCount(2);
    await page.click('#s-undo');await expect(page.locator('#s-layers button')).toHaveCount(1);
    await page.click('#s-redo');await expect(page.locator('#s-layers button')).toHaveCount(2);await page.locator('#studio-workspace').focus();await page.keyboard.press(process.platform==='darwin'?'Meta+z':'Control+z');await expect(page.locator('#s-layers button')).toHaveCount(1);await page.click('#s-redo');await expect(page.locator('#s-layers button')).toHaveCount(2);
    // Right-clicking a non-selected layer must target that layer, not the previous active one.
    await layerRow(0).click({button:'right'});await expect(layerRow(0)).toHaveAttribute('aria-pressed','true');await context.locator('[data-studio-command="lock"]').click();await expect(page.locator('#s-lock')).toHaveAttribute('aria-pressed','true');
    await layerRow(0).click({button:'right'});await expect(context.locator('[data-studio-command="delete"]')).toBeDisabled();await expect(context.locator('[data-studio-command="lock"]')).toHaveText('Unlock Layer');await context.locator('[data-studio-command="lock"]').click();await expect(page.locator('#s-lock')).toHaveAttribute('aria-pressed','false');
    await layerRow(0).focus();await layerRow(0).press('Shift+F10');await expect(context).toBeVisible();await context.locator('[data-layer-submenu="Arrange"]').click();await expect(context.locator('[data-studio-command="layer-top"]')).toBeEnabled();await expect(context.locator('[data-studio-command="layer-bottom"]')).toBeDisabled();await page.keyboard.press('Escape');await page.keyboard.press('Escape');await expect(context).toBeHidden();await expect(layerRow(0)).toBeFocused();
    await layerRow(0).click({button:'right'});await context.locator('[data-studio-command="rename-layer"]').click();await expect(page.locator('.studio-rename-layer-dialog')).toBeVisible();await page.locator('.studio-rename-layer-dialog [data-close]').click();await layerRow(1).click();
    // Real on-canvas text editing: multiline entry, commit, reopen, cancel, undo.
    await page.locator('[data-tool="text"]').click();await canvasClick(.1,.1);const textEditor=page.locator('.studio-inline-text');await expect(textEditor).toBeFocused();await textEditor.fill('Hello');await page.keyboard.press('Enter');await page.keyboard.type('World');await expect(textEditor).toHaveText('Hello\nWorld',{useInnerText:true});await textEditor.evaluate(el=>{const range=document.createRange();range.setStart(el.firstChild.firstChild,0);range.setEnd(el.firstChild.firstChild,5);const sel=window.getSelection();sel.removeAllRanges();sel.addRange(range);});await page.click('#s-type-bold');await expect(textEditor.locator('span').first()).toHaveCSS('font-weight','700');await expect(textEditor.locator('span').last()).toHaveCSS('font-weight','400');await page.selectOption('#s-type-font','Georgia');await expect(textEditor.locator('span').first()).toHaveCSS('font-family',/Georgia/);await expect(textEditor.locator('span').last()).not.toHaveCSS('font-family',/Georgia/);const grip=page.locator('.studio-text-grip');await expect(grip).toBeVisible();const before=await textEditor.boundingBox(),gb=await grip.boundingBox();await page.mouse.move(gb.x+gb.width/2,gb.y+gb.height/2);await page.mouse.down();await page.mouse.move(gb.x+gb.width/2+20,gb.y+gb.height/2+15,{steps:5});await page.mouse.up();const after=await textEditor.boundingBox();assert.ok(after.x>before.x+5&&after.y>before.y+5);await page.keyboard.press(process.platform==='darwin'?'Meta+Enter':'Control+Enter');await expect(textEditor).toBeHidden();await expect(page.locator('#s-layers button')).toHaveCount(3);await expect(page.locator('#s-layer-text')).toHaveValue('Hello\nWorld');await page.locator('#studio-workspace').focus();await page.keyboard.press('Enter');await expect(textEditor).toBeFocused();await textEditor.fill('Cancelled');await page.keyboard.press('Escape');await expect(page.locator('#s-layer-text')).toHaveValue('Hello\nWorld');await advancedCommand('text-track-circle');await expect(page.locator('.studio-canvas-edit-panel[open]')).toBeVisible();await expect(page.locator('#s-track-preview')).toHaveCount(0);await expect(page.locator('#s-track-kind')).toHaveValue('circle');await page.locator('#s-track-text').fill('Circle text');await page.locator('.studio-canvas-edit-panel[open] [data-apply]').click();await expect(page.locator('#s-layer-text')).toHaveValue('Circle text');await page.click('#s-undo');await expect(page.locator('#s-layer-text')).toHaveValue('Hello\nWorld');await page.click('#s-undo');await expect(page.locator('#s-layers button')).toHaveCount(2);
    const targetIco=path.join(work,'studio-'+Date.now()+'.ico');
    await app.evaluate(({dialog},file)=>{dialog.showSaveDialog=async()=>({canceled:false,filePath:file});},targetIco);
    await page.click('#s-export');await page.selectOption('#s-preset','icon');await page.click('#s-save');
    await expect(page.locator('.studio-export-dialog')).toBeHidden({timeout:15000});
    const {icoFrames}=await import('../src/ico.js');const frames=icoFrames(new Uint8Array(await fs.readFile(targetIco)));
    assert.deepEqual(frames.map(f=>f.width),[16,24,32,48,64,128,256]);assert.ok(frames.every(f=>f.png));
    const targetSvg=path.join(work,'studio-'+Date.now()+'.svg');
    await app.evaluate(({dialog},file)=>{dialog.showSaveDialog=async()=>({canceled:false,filePath:file});},targetSvg);
    await page.click('#s-export');await page.selectOption('#s-preset','vector');await page.click('#s-save');
    await expect(page.locator('.studio-export-dialog')).toBeHidden({timeout:15000});
    assert.match(await fs.readFile(targetSvg,'utf8'),/<rect /);
    const project=path.join(work,'studio-'+Date.now()+'.chomp');
    await app.evaluate(({dialog},file)=>{dialog.showSaveDialog=async()=>({canceled:false,filePath:file});},project);
    await page.click('#s-project-save');await expect(page.locator('#s-status')).toContainText('Editable project saved.');
    const savedProject=JSON.parse(await fs.readFile(project,'utf8'));assert.equal(savedProject.layers.length,2);
    await page.locator('#s-project-file').setInputFiles(project);await expect(page.locator('#s-status')).toContainText('Editable project opened.');
    // Add a small editable SVG, use the pen and paint a reversible mask.
    const svgInput=path.join(work,'studio-editable.svg');await fs.writeFile(svgInput,'<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><path d="M10 10L90 10L90 90Z" fill="#123456"/></svg>');
    await page.locator('#s-file').setInputFiles(svgInput);
    await expect(page.locator('#s-status')).toContainText('Editable vector placed');
    await page.locator('[data-tool="nodes"]').click();await expect(page.locator('#s-handles circle').first()).toBeVisible();
    await page.locator('[data-tool="pen"]').click();await canvasClick(.2,.2);await canvasClick(.8,.2);await canvasClick(.8,.8);
    await page.click('#s-pen-close');await expect(page.locator('#s-layers button')).toHaveCount(2);
    await page.locator('[data-tool="mask"]').click();await canvasClick(.6,.4);await expect(page.locator('#s-clear-mask')).toBeVisible();
    await page.click('#s-clear-mask');await expect(page.locator('#s-clear-mask')).toBeHidden();
    await page.locator('button[data-tool="brush"]').click();await expect(canvas).toHaveAttribute('data-cursor-tool','brush');
    await page.selectOption('#s-brush-preset','soft');await expect(page.locator('#s-brush-hardness')).toHaveValue('15');
    await canvasDrag(.25,.3,.65,.5);
    await expect(page.locator('#s-layers button')).toHaveCount(3);
    const editedProject=path.join(work,'studio-edited-'+Date.now()+'.chomp');
    await app.evaluate(({dialog},file)=>{dialog.showSaveDialog=async()=>({canceled:false,filePath:file});},editedProject);
    await page.click('#s-project-save');await expect(page.locator('#s-status')).toContainText('Editable project saved.');
    const edited=JSON.parse(await fs.readFile(editedProject,'utf8'));assert.equal(edited.layers[1].type,'path');assert.equal(edited.layers[2].type,'brush');assert.equal(edited.layers[2].hardness,15);assert.equal(edited.layers[2].opacity,.65);
    if(process.platform==='darwin'&&await page.locator('#app-sidebar').isHidden())await page.click('#s-nav-toggle');
    await page.click('button[data-workspace="compress"]');
    await expect(page.locator('.studio-workspace')).toBeHidden();await page.click('#studio-open');await expect(page.locator('#s-layers button')).toHaveCount(3);
    const rasterFixture=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=32;c.height=32;const x=c.getContext('2d');x.fillStyle='#ff0000';x.fillRect(0,0,16,32);x.fillStyle='#0000ff';x.fillRect(16,0,16,32);return c.toDataURL('image/png').split(',')[1];});
    await page.locator('#s-file').setInputFiles({name:'selection-test.png',mimeType:'image/png',buffer:Buffer.from(rasterFixture,'base64')});await expect(page.locator('#s-status')).toContainText('Image loaded');
    // Switching tabs preserves the other artwork and its layers.
    await expect(page.locator('.studio-viewport > .studio-document-dock')).toBeVisible();await expect(page.locator('.studio-viewport > .studio-document-dock + .studio-board')).toBeVisible();await expect(page.locator('.studio-document-tab.is-active .studio-tab-preview img')).toHaveAttribute('src',/^data:image\/png;base64,/);const tabCount=await page.locator('.studio-document-tabs [role="tab"]').count();assert.ok(tabCount>=3);await page.locator('.studio-document-tabs [role="tab"]').nth(tabCount-2).click();await expect(page.locator('#s-layers button')).toHaveCount(3);await page.locator('.studio-document-tabs [role="tab"]').last().click();await expect(page.locator('#s-layers button')).toHaveCount(1);const activeTab=page.locator('.studio-document-tab.is-active [role="tab"]');await activeTab.focus();await activeTab.press('Alt+Shift+ArrowLeft');await expect(page.locator('.studio-document-tab.is-active')).toHaveAttribute('data-tab-index',String(tabCount-2));await expect(page.locator('#s-layers button')).toHaveCount(1);await page.locator('.studio-document-tab.is-active [role="tab"]').press('Alt+Shift+ArrowRight');await expect(page.locator('.studio-document-tab.is-active')).toHaveAttribute('data-tab-index',String(tabCount-1));
    // The actual tab strip rearranges before pointer release; dragging vertically
    // cannot detach a tab or change its vertical position.
    const tabStrip=page.locator('.studio-document-tabs'),tabRows=tabStrip.locator('.studio-document-tab'),draggedTab=tabStrip.locator('.is-active .studio-tab-select');
    await draggedTab.scrollIntoViewIfNeeded();const dragBox=await draggedTab.boundingBox(),neighborBox=await tabRows.nth(tabCount-2).boundingBox();assert.ok(dragBox&&neighborBox);const dragX=dragBox.x+dragBox.width/2,dragY=dragBox.y+dragBox.height/2;
    const originalRowY=(await tabRows.last().boundingBox()).y;
    await page.mouse.move(dragX,dragY);await page.mouse.down();await page.mouse.move(neighborBox.x+5,dragY+85,{steps:10});
    await expect(tabStrip).toHaveClass(/is-reordering/);await expect(tabStrip).toHaveAttribute('data-drag-index',String(tabCount-2));await expect(tabRows.nth(tabCount-2)).toHaveClass(/tab-dragging/);assert.ok(Math.abs((await tabRows.nth(tabCount-2).boundingBox()).y-originalRowY)<1,'Drag must stay horizontal');
    await page.mouse.up();await expect(tabStrip).not.toHaveClass(/is-reordering/);await expect(tabStrip.locator('.is-active')).toHaveAttribute('data-tab-index',String(tabCount-2));await expect(page.locator('#s-layers button')).toHaveCount(1);
    // Escape rolls the live ordering back without switching projects.
    const dragAgain=await tabStrip.locator('.is-active .studio-tab-select').boundingBox(),rightNeighbor=await tabRows.last().boundingBox();await page.mouse.move(dragAgain.x+dragAgain.width/2,dragAgain.y+dragAgain.height/2);await page.mouse.down();await page.mouse.move(rightNeighbor.x+rightNeighbor.width-5,dragAgain.y+dragAgain.height/2,{steps:10});await expect(tabStrip).toHaveAttribute('data-drag-index',String(tabCount-1));await page.keyboard.press('Escape');await page.mouse.up();await expect(tabStrip).not.toHaveClass(/is-reordering/);await expect(tabStrip.locator('.is-active')).toHaveAttribute('data-tab-index',String(tabCount-2));
    await tabStrip.locator('.is-active [role="tab"]').press('Alt+Shift+ArrowRight');await expect(tabStrip.locator('.is-active')).toHaveAttribute('data-tab-index',String(tabCount-1));
    // Cmd/Ctrl wheel changes diameter; Alt/Option wheel zooms; Alt/Option alone samples without drawing.
    await page.locator('[data-tool="brush"]').click();await page.fill('#s-size','24');const beforeZoom=await page.locator('#s-zoom').inputValue();let sample=await canvasPoint(.75,.5);await page.mouse.move(sample.x,sample.y);const sizeKey=process.platform==='darwin'?'Meta':'Control';await page.keyboard.down(sizeKey);await page.mouse.wheel(0,-80);await expect.poll(async()=>Number(await page.locator('#s-size').inputValue())).toBeGreaterThan(24);await page.mouse.wheel(0,80);await expect.poll(async()=>Number(await page.locator('#s-size').inputValue())).toBeLessThan(39);await page.keyboard.up(sizeKey);assert.equal(await page.locator('#s-zoom').inputValue(),beforeZoom);const diameterBeforeZoom=await page.locator('#s-size').inputValue();await page.keyboard.down('Alt');await page.mouse.wheel(0,-80);await expect.poll(()=>page.locator('#s-zoom').inputValue()).not.toBe(beforeZoom);assert.equal(await page.locator('#s-size').inputValue(),diameterBeforeZoom);await page.mouse.wheel(0,80);await expect.poll(()=>page.locator('#s-zoom').inputValue()).toBe(beforeZoom);sample=await canvasPoint(.75,.5);await page.mouse.move(sample.x,sample.y);await expect(page.locator('.studio-color-loupe')).toBeVisible();await expect(page.locator('.studio-color-loupe')).toHaveAttribute('data-sample','#0000ff');await expect(page.locator('.studio-color-loupe')).toHaveAttribute('data-active',await page.locator('#s-color').inputValue());await page.mouse.click(sample.x,sample.y);await page.keyboard.up('Alt');await expect(page.locator('.studio-color-loupe')).toBeHidden();await expect(page.locator('#s-color')).toHaveValue('#0000ff');await expect(canvas).toHaveAttribute('data-cursor-tool','brush');await expect(page.locator('#s-layers button')).toHaveCount(1);assert.equal(await page.locator('#s-zoom').inputValue(),beforeZoom);await page.locator('[data-tool="eyedropper"]').click();const redSample=await canvasPoint(.25,.5);await page.mouse.move(redSample.x,redSample.y);await expect(page.locator('.studio-color-loupe')).toHaveAttribute('data-sample','#ff0000');await expect(page.locator('.studio-color-loupe')).toHaveAttribute('data-active','#0000ff');await page.mouse.click(redSample.x,redSample.y);await expect(page.locator('.studio-color-loupe')).toBeHidden();await expect(page.locator('#s-color')).toHaveValue('#ff0000');
    // Searchable commands use the same dispatcher as native Mac menus.
    async function advancedCommand(id){await page.locator('#studio-workspace').focus();await page.keyboard.press(process.platform==='darwin'?'Meta+Shift+P':'Control+Shift+P');await page.locator('.studio-command-dialog [data-studio-command="'+id+'"]').click();}
    await advancedCommand('adjustments');await expect(page.locator('.studio-canvas-edit-panel[open]')).toBeVisible();await expect(page.locator('#s-adjust-preview')).toBeHidden();await page.locator('#s-adjust-fields details[data-category="Effects"] summary').click();await page.locator('#s-adjust-invert').evaluate(el=>{el.value='100';el.dispatchEvent(new Event('input',{bubbles:true}));});await page.click('#s-adjust-apply');await expect.poll(()=>canvas.evaluate(c=>[...c.getContext('2d').getImageData(4,4,1,1).data])).toEqual([0,255,255,255]);await page.click('#s-undo');await expect.poll(()=>canvas.evaluate(c=>[...c.getContext('2d').getImageData(4,4,1,1).data])).toEqual([255,0,0,255]);await advancedCommand('rotate-cw');await expect.poll(()=>canvas.evaluate(c=>[...c.getContext('2d').getImageData(4,24,1,1).data])).toEqual([0,0,255,255]);await page.click('#s-undo');
    // Whole-layer effects do not silently inherit pixel selection bounds.
    await page.locator('[data-tool="select"]').click();await page.click('#s-select-all');await expect(page.locator('#s-selection-indicator')).toContainText('px selected');const originalEffectPixels=await canvas.evaluate(c=>c.toDataURL());await advancedCommand('effect-gaussian');await expect(page.locator('.studio-canvas-edit-panel[open] .studio-effect-scope')).toContainText('entire layer');await expect(page.locator('.studio-canvas-edit-panel[open] .studio-effect-scope')).toContainText('selection is preserved');await expect(page.locator('#s-pixel-overlay')).toBeVisible();await expect.poll(()=>canvas.evaluate(c=>c.toDataURL())).not.toBe(originalEffectPixels);await page.locator('.studio-canvas-edit-panel[open] [data-apply]').click();await expect(page.locator('.studio-canvas-edit-panel[open]')).toHaveCount(0);await page.click('#s-undo');await expect.poll(()=>canvas.evaluate(c=>c.toDataURL())).toBe(originalEffectPixels);await expect(page.locator('#s-selection-indicator')).toBeHidden();
    await page.locator('[data-toolbar-command="mesh-warp"]').click();await expect(page.locator('.studio-warp-bar')).toBeVisible();await expect(page.locator('#s-handles [data-warp-handle]')).toHaveCount(9);await page.selectOption('#s-warp-grid','5');await expect(page.locator('#s-warp-grid')).toHaveValue('5');await expect(page.locator('#s-handles [data-warp-handle]')).toHaveCount(25);await expect(page.locator('dialog[open]')).toHaveCount(0);await page.locator('.studio-warp-bar [data-cancel]').click();await expect(page.locator('.studio-warp-bar')).toBeHidden();await advancedCommand('liquify');await expect(page.locator('.studio-liquify-bar')).toBeVisible();await expect(page.locator('dialog[open]')).toHaveCount(0);const liquifyOriginalPixels=await canvas.evaluate(c=>c.toDataURL());await page.selectOption('#s-liquify-brush','freeze');await expect(page.locator('#s-liquify-mask')).toBeChecked();await canvasClick(.5,.5);await expect(page.locator('.studio-liquify-protection')).toBeVisible();await page.click('#s-liquify-undo');await expect(page.locator('.studio-liquify-protection')).toBeHidden();await page.click('#s-liquify-redo');await expect(page.locator('.studio-liquify-protection')).toBeVisible();await page.locator('.studio-liquify-bar [data-reset]').click();await page.selectOption('#s-liquify-brush','push');await page.locator('#s-liquify-strength').evaluate(e=>{e.value=100;e.dispatchEvent(new Event('input'));});await canvasDrag(.42,.5,.68,.5);await expect.poll(()=>canvas.evaluate(c=>c.toDataURL())).not.toBe(liquifyOriginalPixels);await page.check('#s-liquify-before');await expect.poll(()=>canvas.evaluate(c=>c.toDataURL())).toBe(liquifyOriginalPixels);await page.uncheck('#s-liquify-before');await page.locator('.studio-liquify-bar [data-cancel]').click();await expect(page.locator('.studio-liquify-bar')).toBeHidden();await expect.poll(()=>canvas.evaluate(c=>c.toDataURL())).toBe(liquifyOriginalPixels);await advancedCommand('liquify');await page.selectOption('#s-liquify-brush','push');await canvasDrag(.42,.5,.68,.5);await expect.poll(()=>canvas.evaluate(c=>c.toDataURL())).not.toBe(liquifyOriginalPixels);await page.locator('.studio-liquify-bar [data-apply]').click();await expect(page.locator('.studio-liquify-bar')).toBeHidden();await expect.poll(()=>canvas.evaluate(c=>c.toDataURL())).not.toBe(liquifyOriginalPixels);await page.click('#s-undo');await expect.poll(()=>canvas.evaluate(c=>c.toDataURL())).toBe(liquifyOriginalPixels);
    await page.locator('[data-tool="select"]').click({button:'right'});await expect(page.locator('.studio-selection-picker')).toBeVisible();await page.locator('.studio-selection-picker [data-kind="ellipse"]').click();await expect(page.locator('#s-select-kind')).toHaveValue('ellipse');await page.locator('[data-tool="select"]').click({button:'right'});await page.locator('.studio-selection-picker [data-kind="rect"]').click();await expect(page.locator('#s-select-kind')).toHaveValue('rect');await page.locator('[data-tool="wand"]').click();await page.fill('#s-raster-tolerance','0');const wandStart=await canvasPoint(.25,.5);await page.mouse.move(wandStart.x,wandStart.y);await page.mouse.down();await page.mouse.move(wandStart.x+230,wandStart.y,{steps:4});await expect(page.locator('#s-selection-count')).toContainText('1,024');await page.mouse.move(wandStart.x,wandStart.y,{steps:4});await page.mouse.up();await expect(page.locator('#s-selection-count')).toContainText('512');await canvasClick(.25,.5);await expect(page.locator('#s-selection-count')).toContainText('512');await page.click('[data-select-mode="add"]');await canvasClick(.75,.5);await expect(page.locator('#s-selection-count')).toContainText('1,024');await page.click('[data-select-mode="subtract"]');await canvasClick(.75,.5);await expect(page.locator('#s-selection-count')).toContainText('512');
    await page.locator('[data-tool="fill"]').click();await page.locator('#s-color').evaluate(el=>{el.value='#00ff00';el.dispatchEvent(new Event('input',{bubbles:true}));});await canvasClick(.25,.5);await expect(page.locator('#s-status')).toContainText('Pixels updated');assert.deepEqual(await canvas.evaluate(c=>[...c.getContext('2d').getImageData(4,4,1,1).data]),[0,255,0,255]);assert.deepEqual(await canvas.evaluate(c=>[...c.getContext('2d').getImageData(24,4,1,1).data]),[0,0,255,255]);await page.selectOption('#s-blend','soft-light');await expect(page.locator('#s-blend')).toHaveValue('soft-light');
    await page.click('#s-select-clear');await page.locator('[data-tool="eraser"]').click();await page.fill('#s-eraser-size','4');await canvasClick(.75,.5);await expect(page.locator('#s-status')).toContainText('Pixels updated');assert.equal(await canvas.evaluate(c=>c.getContext('2d').getImageData(24,16,1,1).data[3]),0);await page.click('#s-undo');assert.equal(await canvas.evaluate(c=>c.getContext('2d').getImageData(24,16,1,1).data[3]),255);await page.locator('[data-tool="clone"]').click();await page.fill('#s-clone-size','4');await page.click('#s-clone-source');await canvasClick(.25,.5);await canvasClick(.75,.5);await expect(page.locator('#s-status')).toContainText('Pixels updated');assert.deepEqual(await canvas.evaluate(c=>[...c.getContext('2d').getImageData(24,16,1,1).data]),[0,255,0,255]);await page.locator('[data-tool="heal"]').click();await expect(page.locator('#s-heal-mode')).toHaveValue('auto');await expect(page.locator('#s-heal-strength')).toHaveValue('100');await page.fill('#s-heal-size','4');await canvasClick(.75,.5);await expect.poll(()=>canvas.evaluate(c=>[...c.getContext('2d').getImageData(24,16,1,1).data]),{timeout:30000}).toEqual([0,0,255,255]);await expect(page.locator('.studio-heal-progress')).toBeHidden({timeout:30000});await page.click('#s-undo');await expect.poll(()=>canvas.evaluate(c=>[...c.getContext('2d').getImageData(24,16,1,1).data])).toEqual([0,255,0,255]);await page.click('#s-redo');await expect.poll(()=>canvas.evaluate(c=>[...c.getContext('2d').getImageData(24,16,1,1).data])).toEqual([0,0,255,255]);await page.selectOption('#s-heal-mode','sampled');await expect(page.locator('#s-heal-source')).toBeVisible();await page.click('#s-heal-reset');await expect(page.locator('#s-heal-mode')).toHaveValue('auto');
    await page.locator('[data-tool="curve"]').click();await canvasDrag(.15,.2,.85,.8);await expect(page.locator('[data-curve-nub]')).toHaveCount(4);await page.click('#s-curve-add');await canvasClick(.5,.2);await expect(page.locator('[data-curve-nub]')).toHaveCount(5);await page.click('#s-curve-finish');await expect(page.locator('#s-layers button')).toHaveCount(2);
    // Paste SVG text into the existing photo composition without flattening it.
    const pastedSvg='<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><path d="M2 2L14 2L14 14L2 14Z" fill="#ff00ff"/></svg>';
    await page.locator('#studio-workspace').focus();await page.evaluate(svg=>{const data=new DataTransfer();data.setData('text/plain',svg);document.querySelector('#studio-workspace').dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}));},pastedSvg);await expect(page.locator('#s-status')).toContainText('Editable vector placed');await expect(page.locator('#s-layers button')).toHaveCount(3);await expect(page.locator('#s-layer-type')).toHaveText('Vector');await advancedCommand('rasterize-copy');await expect(page.locator('#s-status')).toContainText('editable original retained');await expect(page.locator('#s-layers button')).toHaveCount(4);await expect(page.locator('#s-layer-type')).toHaveText('Image');await page.click('#s-undo');await expect(page.locator('#s-layers button')).toHaveCount(3);await expect(page.locator('#s-layer-type')).toHaveText('Vector');await page.click('#s-undo');await expect(page.locator('#s-layers button')).toHaveCount(2);


    if(process.platform==='darwin'&&await page.locator('#app-sidebar').isHidden())await page.click('#s-nav-toggle');
    await page.click('button[data-workspace="compress"]');
    const fixture = await page.evaluate(() => {
      const c = document.createElement('canvas'); c.width = 600; c.height = 400; const ctx = c.getContext('2d');
      const gradient = ctx.createLinearGradient(0, 0, 600, 400); gradient.addColorStop(0, '#f2cb78'); gradient.addColorStop(1, '#176953'); ctx.fillStyle = gradient; ctx.fillRect(0, 0, 600, 400);
      ctx.fillStyle = '#ffffffaa'; ctx.fillRect(100, 100, 250, 150);
      return c.toDataURL('image/png').split(',')[1];
    });
    const source = path.join(work, 'landscape.png'); await fs.writeFile(source, Buffer.from(fixture, 'base64'));
    const broken = path.join(work, 'broken.png'); await fs.writeFile(broken, 'not an image');
    const sourceBefore = await fs.readFile(source);
    const select = async paths => {
      await app.evaluate(({ dialog }, paths) => { dialog.showOpenDialog = async (_win, options) => ({ canceled: false, filePaths: options.properties.includes('openDirectory') ? [paths.output] : paths.files }); }, { files: paths, output: work });
    };
    // New Video tab, and mixed media queue, without requiring real HandBrake in CI.
    const testVideo=path.join(work,'synthetic-video.mov');
    await fs.writeFile(testVideo,Buffer.from('synthetic non-media test fixture'));
    await select([source,testVideo]);await page.click('#add');
    await expect(page.locator('.image-row')).toHaveCount(2);
    await page.locator('[data-workspace="video"]').click();
    await expect(page.locator('#video-controls')).toBeVisible();
    await expect(page.locator('#image-format-controls')).toBeHidden();
    await page.locator('.image-row').filter({hasText:'synthetic-video.mov'}).click();
    await expect(page.locator('#video-preview')).toBeVisible();
    await expect(page.locator('#video-preview-info')).toContainText('MOV');
    await expect(page.locator('#video-preview')).not.toContainText('HandBrake');
    await expect(page.locator('#video-engine-state')).toHaveCount(0);
    await expect(page.locator('#cancel')).toHaveText('Stop');

    await page.locator('[data-workspace="compress"]').click();
    await expect(page.locator('#video-controls')).toBeVisible();
    await expect(page.locator('#image-format-controls')).toBeVisible();
    await page.click('#clear');
    await select([source, broken]); await page.click('#add'); await expect(page.locator('.image-row')).toHaveCount(2);
    await page.click('#folder'); await page.click('#resize'); await page.fill('#max-size', '300'); await page.click('#compress');
    await expect(page.locator('#summary')).toBeVisible({ timeout: 60000 });
    await expect(page.locator('#summary')).toContainText('1 saved'); await expect(page.locator('#summary')).toContainText('1 failed');
    await expect(page.locator('.status.done')).toHaveCount(1); await expect(page.locator('.status.error')).toHaveCount(1);
    const filename = await page.locator('.image-row').first().getAttribute('title');
    const webp = await fs.readFile(path.join(work, filename.replace('Saved as ', ''))); assert.equal(webp.subarray(0, 4).toString(), 'RIFF');
    const dimensions = await page.evaluate(async data => { const b = await createImageBitmap(new Blob([new Uint8Array(data)])); return [b.width, b.height]; }, [...webp]); assert.deepEqual(dimensions, [300, 200]);
    for (const [format, extension] of [['jpg', 'jpg'], ['png', 'png'], ['webp', 'webp']]) {
      await page.click('#clear'); await select([source]); await page.click('#add'); await page.selectOption('#format', format); await page.click('#compress');
      await expect(page.locator('#summary')).toBeVisible({ timeout: 60000 }); await expect(page.locator('#summary')).toContainText('1 saved');
      const savedName = (await page.locator('.image-row').first().getAttribute('title')).replace('Saved as ', '');
      assert.equal(path.extname(savedName), `.${extension}`);
      assert.ok((await fs.readFile(path.join(work, savedName))).length > 50);
    }
    assert.deepEqual(await fs.readFile(source), sourceBefore);
    await page.click('#compress'); await expect(page.locator('#summary')).toBeVisible({ timeout: 60000 }); await expect(page.locator('#summary')).toContainText('1 saved');
    const beforeStop = await page.locator('.image-row').first().getAttribute('title'); assert.ok(beforeStop.includes('('), 'Recompression receives a unique filename');
    // Use a real multi-image workload: a two-item batch may finish before
    // Playwright's stable-element click can reach the transient Stop button.
    const stopInputs = [source, broken];
    for (let n = 0; n < 16; n++) {
      const copy = path.join(work, `stop-fixture-${n}.png`);
      await fs.copyFile(source, copy);
      stopInputs.push(copy);
    }
    await page.click('#clear'); await select(stopInputs); await page.click('#add');
    await expect(page.locator('.image-row')).toHaveCount(stopInputs.length);
    await page.click('#compress');
    await expect(page.locator('#cancel')).toBeVisible({ timeout: 5000 });
    // A direct DOM click avoids the automatic 2-frame stability wait; cancellation
    // itself is still processed by the real app's button handler.
    await page.locator('#cancel').evaluate(el => { if (el.disabled) throw new Error('Stop button unexpectedly disabled.'); el.click(); });
    await expect(page.locator('#summary')).toBeVisible({ timeout: 60000 });
    await expect(page.locator('#summary')).toContainText('Batch stopped');
    await page.screenshot({ path: path.join(work, 'completed.png') });
    assert.deepEqual(errors, []); console.log('PASS: Native dialogs, sandbox bridge, real WASM exports (WebP/JPEG/PNG), resize, corrupt image recovery, filename collisions, source preservation, and cancellation.');
  } catch(error) { console.error('Desktop regression failed:',error); const page=await app.firstWindow({timeout:5000}).catch(()=>null); if(page)await page.screenshot({path:path.join(work,'desktop-regression-failure.png')}).catch(()=>{}); throw error; } finally { await app.evaluate(({dialog})=>{dialog.showMessageBoxSync=()=>1;}).catch(()=>{}); await app.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
