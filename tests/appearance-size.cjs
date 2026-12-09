const { _electron: electron, expect } = require('@playwright/test');
const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
(async () => {
  await fs.mkdir(path.join(root, 'test-results'), { recursive: true });
  const work = await fs.mkdtemp(path.join(root, 'test-results', 'appearance-'));
  const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
  const executablePath = process.env.CHOMP_TEST_EXECUTABLE;
  const options = { ...(executablePath ? { executablePath } : {}), args: [...(executablePath ? [] : [root]), `--user-data-dir=${path.join(work, 'profile')}`], env };
  let app = await electron.launch(options);
  try {
    let page = await app.firstWindow({timeout:30000}); page.setDefaultTimeout(15000); await page.waitForSelector('.brand'); const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.click('#sidebar-toggle');await expect(page.locator('html')).toHaveAttribute('data-sidebar','collapsed');if(process.platform==='darwin')await expect(page.locator('#app-sidebar')).toBeHidden();else await expect(page.locator('#studio-open')).toBeVisible();await expect(page.locator('#queue')).toBeHidden();await page.click('#sidebar-toggle');await expect(page.locator('html')).toHaveAttribute('data-sidebar','expanded');await page.click('#updates-open');await expect(page.locator('#settings-workspace')).toBeVisible();await page.click('[data-settings-section="processing"]');await page.evaluate(()=>window.desktop.setPreference('defaultQuality',76));await page.click('[data-settings-section="updates"]');
    await expect(page.locator('#updates-channel')).toHaveValue('stable');
    await page.evaluate(()=>window.desktop.setUpdateChannel('beta'));
    assert.equal((await page.evaluate(()=>window.desktop.getPreferences())).updateChannel,'beta');
    await page.click(process.platform==='darwin'?'[data-settings-section="toolbar"]':'[data-settings-section="studio"]');assert.ok(await page.locator('.studio-toolbar-config').evaluate(el=>el.scrollWidth<=el.clientWidth+1));assert.equal(await page.locator('html').evaluate(el=>getComputedStyle(el).getPropertyValue('--accent').trim()),(await page.locator('html').getAttribute('data-theme'))==='dark'?'#35d2b6':'#00aa91');await expect(page.locator('#pref-toolbar-current')).toContainText('Mesh Warp');if(process.platform==='darwin'){await page.click('[data-settings-section="guides"]');await expect(page.locator('#pref-view-rulers')).toBeChecked();await page.click('[data-settings-section="toolbar"]');}else await expect(page.locator('#pref-view-rulers')).toBeChecked();await page.fill('#pref-toolbar-search','Perspective Transform');await expect(page.locator('#pref-toolbar-available')).toContainText('Perspective Transform');await page.locator('#pref-toolbar-available button').first().click();await expect(page.locator('#pref-toolbar-current')).toContainText('Perspective Transform');await page.click('#pref-toolbar-reset');await expect(page.locator('#pref-toolbar-current')).not.toContainText('Perspective Transform');await page.click('[data-settings-section="about"]');await expect(page.locator('.about-origin')).toHaveText('Made with ❤️ in Florida 🌴');await expect(page.locator('.about-origin')).toBeVisible();await page.click('#settings-back');
    for (const theme of ['dark', 'light']) {
      await page.evaluate(async theme => window.desktop.setAppearance(theme), theme); await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      assert.equal(await app.evaluate(({ nativeTheme }) => nativeTheme.themeSource), theme);
      const appearance=await page.evaluate(()=>window.desktop.getAppearance());await expect(page.locator('html')).toHaveAttribute('data-glass',appearance.glass);if(appearance.glass==='native'){assert.equal(process.platform,'darwin');await expect.poll(()=>page.locator('.sidebar').evaluate(el=>getComputedStyle(el).backgroundColor)).not.toBe(theme==='dark'?'rgb(24, 40, 44)':'rgb(255, 255, 255)');}else assert.equal((await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getBackgroundColor())).toLowerCase(), theme === 'dark' ? '#101e25' : '#f1f8f7');
      if(process.platform==='darwin'){await expect(page.locator('.brand-mark')).toHaveAttribute('src',/^data:image\/png;base64,/);await expect.poll(()=>page.locator('.brand-mark').evaluate(img=>img.complete&&img.naturalWidth>0&&!img.hidden)).toBe(true);const expected=await app.evaluate(({app,nativeImage})=>nativeImage.createFromPath(app.isPackaged?process.getBuiltinModule('node:path').join(process.resourcesPath,'mac-brand','chompicon.png'):process.getBuiltinModule('node:path').join(app.getAppPath(),'assets','chompicon.png')).toDataURL());assert.equal(await page.locator('.brand-mark').getAttribute('src'),expected);await expect(page.locator('.brand-mark')).toHaveAttribute('draggable','false');}else await expect.poll(()=>page.locator('.brand-mark').evaluate(img=>img.complete&&img.naturalWidth>0)).toBe(true);
      await page.screenshot({ path: path.join(root, 'test-results', `Chomp-${theme}.png`), fullPage: true });
      for(const [w,h] of [[1240,940],[960,720]]){
        await app.evaluate(({BrowserWindow},size)=>BrowserWindow.getAllWindows()[0].setSize(...size),[w,h]);
        await page.click('#studio-open');await expect(page.locator('.studio-workspace')).toBeVisible();
        await expect(page.locator('#s-tool-hint')).toHaveCount(0);
        if(process.platform!=='darwin')await expect(page.locator('.studio-options')).toBeHidden();
        const rail=await page.locator('.studio-tool-grid').evaluate(el=>{const r=el.getBoundingClientRect(),left=r.left+el.clientLeft,right=left+el.clientWidth;return {horizontal:el.scrollWidth<=el.clientWidth+1,buttons:[...el.querySelectorAll('button:not([hidden])')].every(b=>{const q=b.getBoundingClientRect();return q.left>=left-1&&q.right<=right+1&&q.width>=20;})};});assert.deepEqual(rail,{horizontal:true,buttons:true});
        const bounds=await page.locator('.studio-workspace').evaluate(el=>{const r=el.getBoundingClientRect(),canvas=el.querySelector('canvas').getBoundingClientRect();return {within:r.left>=0&&r.top>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1,canvas:canvas.width>0&&canvas.height>0};});
        assert.deepEqual(bounds,{within:true,canvas:true});
        await expect(page.locator('#s-export')).toBeVisible();await expect(page.locator('.studio-ruler-top')).toBeVisible();
        if(process.platform==='darwin'){if(appearance.glass==='native'){await expect(page.locator('.studio-workspace')).toHaveAttribute('data-native-panels','true');await expect(page.locator('.studio-header-actions')).toHaveAttribute('data-native-glass-panel','');for(const selector of ['.studio-layers-panel','.studio-inspector','.studio-tools','.studio-file-group']){await expect(page.locator(selector)).toHaveAttribute('data-native-glass-panel','');await expect(page.locator(selector)).toHaveCSS('background-color','rgba(0, 0, 0, 0)');}}await expect(page.locator('.studio-layers-panel')).toBeVisible();assert.equal(await page.locator('#s-layers').count(),1);await expect(page.locator('.studio-inspector #s-tool-name')).toBeVisible();const geometry=await page.evaluate(()=>{const b=s=>document.querySelector(s).getBoundingClientRect(),l=b('.studio-layers-panel'),v=b('.studio-board'),r=b('.studio-inspector'),t=b('.studio-tools'),ruler=b('.studio-ruler-top'),dock=b('.studio-document-dock'),art=b('canvas[aria-label="Artwork canvas"]');return {left:v.left<=l.left&&v.right>=l.right,right:v.left<=r.left&&v.right>=r.right,tools:r.right<=t.left+1&&v.right>=t.right,ruler:ruler.left>=l.right&&ruler.right<=r.left+1,fit:art.left>=l.right&&art.right<=r.left+1,rounded:parseFloat(getComputedStyle(document.querySelector('.studio-inspector')).borderTopLeftRadius)>=14,tabs:dock.bottom<=Math.min(l.top,r.top,t.top)+1};});assert.deepEqual(geometry,{left:true,right:true,tools:true,ruler:true,fit:true,rounded:true,tabs:true});
        // Zooming and scrolling must put real artwork beneath both floating panes,
        // not simply paint a translucent panel beside a reserved canvas column.
        await page.fill('#s-zoom','300');await page.locator('#s-zoom').press('Enter');
        const board=page.locator('.studio-board');
        await board.evaluate(el=>{el.scrollLeft=(el.scrollWidth-el.clientWidth)/2;el.scrollTop=(el.scrollHeight-el.clientHeight)/2;});
        await expect.poll(()=>page.evaluate(()=>{const c=document.querySelector('canvas[aria-label="Artwork canvas"]').getBoundingClientRect();return ['.studio-layers-panel','.studio-inspector'].every(s=>{const p=document.querySelector(s).getBoundingClientRect();return c.left<p.right&&c.right>p.left&&c.top<p.bottom&&c.bottom>p.top;});})).toBe(true);
        // Inspect the current acknowledged material, not the startup capability snapshot.
        const inspector=page.locator('.studio-inspector');
        const material=()=>inspector.evaluate(el=>({native:el.hasAttribute('data-native-glass-panel'),clip:getComputedStyle(document.querySelector('.studio-board')).clipPath,blur:getComputedStyle(el).backdropFilter,reduced:matchMedia('(prefers-reduced-transparency: reduce)').matches,mode:document.documentElement.dataset.glass}));
        try {
          await page.emulateMedia({reducedTransparency:'no-preference'});
          await expect.poll(async()=>{const m=await material();return m.native?m.clip.includes('evenodd'):m.blur.includes('blur(');}).toBe(true);
          // Force CSS fallback independently of native capability, and test both accessibility modes.
          const original=await page.locator('html').getAttribute('data-glass');
          try {
            await page.locator('html').evaluate(el=>el.dataset.glass='fallback');
            await expect.poll(async()=>{const m=await material();return !m.native&&m.blur.includes('blur(');}).toBe(true);
            await page.emulateMedia({reducedTransparency:'reduce'});
            await expect.poll(async()=>{const m=await material();return !m.native&&m.reduced&&m.blur==='none';}).toBe(true);
          } finally {await page.locator('html').evaluate((el,value)=>el.dataset.glass=value,original);}
        } catch(error){console.error('Glass material diagnostics:',await material());throw error;}
        finally {await page.emulateMedia({reducedTransparency:null});}
        await page.click('#s-fit');await (async id=>{await page.locator('#studio-workspace').focus();await page.keyboard.press(process.platform==='darwin'?'Meta+Shift+P':'Control+Shift+P');await page.locator('.studio-command-dialog [data-studio-command="'+id+'"]').click();})('layers-toggle');await expect(page.locator('.studio-layers-panel')).toBeHidden();await expect(page.locator('.studio-layers-panel')).not.toHaveAttribute('data-native-glass-panel','');await (async id=>{await page.locator('#studio-workspace').focus();await page.keyboard.press(process.platform==='darwin'?'Meta+Shift+P':'Control+Shift+P');await page.locator('.studio-command-dialog [data-studio-command="'+id+'"]').click();})('layers-toggle');await expect(page.locator('.studio-layers-panel')).toBeVisible();await (async id=>{await page.locator('#studio-workspace').focus();await page.keyboard.press(process.platform==='darwin'?'Meta+Shift+P':'Control+Shift+P');await page.locator('.studio-command-dialog [data-studio-command="'+id+'"]').click();})('tools-toggle');await expect(page.locator('.studio-tools')).toBeHidden();await (async id=>{await page.locator('#studio-workspace').focus();await page.keyboard.press(process.platform==='darwin'?'Meta+Shift+P':'Control+Shift+P');await page.locator('.studio-command-dialog [data-studio-command="'+id+'"]').click();})('tools-toggle');await expect(page.locator('.studio-tools')).toBeVisible();await expect(page.locator('#app-sidebar')).toBeHidden();await page.click('#s-nav-toggle');await expect(page.locator('#app-sidebar')).toBeVisible();if(appearance.glass==='native')await expect(page.locator('#app-sidebar')).toHaveAttribute('data-native-glass-panel','');await page.click('#s-nav-toggle');await expect(page.locator('#app-sidebar')).toBeHidden();await page.click('#s-nav-toggle');await expect(page.locator('#app-sidebar')).toBeVisible();}
        await page.click('#s-canvas-only');await expect(page.locator('#app-sidebar')).toBeHidden();await expect(page.locator('.studio-inspector')).toBeHidden();await expect(page.locator('.studio-tools')).toBeHidden();await expect(page.locator('.studio-document-dock')).toBeHidden();await expect(page.locator('#s-canvas-only')).toBeVisible();await expect.poll(()=>page.locator('.studio-workspace').evaluate(el=>Math.abs(el.getBoundingClientRect().width-innerWidth)<2)).toBe(true);await page.click('#s-canvas-only');await expect(page.locator('#app-sidebar')).toBeVisible();await expect(page.locator('#s-export')).toBeVisible();
        if(process.platform==='darwin')await page.click('#s-nav-toggle');await page.screenshot({path:path.join(root,'test-results','Studio-'+theme+'-'+w+'.png')});if(process.platform==='darwin')await page.click('#s-nav-toggle');
        await page.click('button[data-workspace="compress"]');
      }
    }
    const drag = await page.locator('.titlebar').evaluate(el => getComputedStyle(el).webkitAppRegion); assert.equal(drag, 'drag');
    if (process.platform === 'win32') assert.equal(await page.evaluate(() => navigator.windowControlsOverlay.visible), true);
    // GitHub's Linux xvfb runner has no window manager, so maximization is unsupported there.
    // Keep asserting native maximize/restore on regular desktop and packaged-host runs.
    if (!(process.platform === 'linux' && process.env.CI)) {
      await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].maximize());
      await expect.poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isMaximized())).toBe(true);
      await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].unmaximize());
    }
    await app.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows()[0].setSize(960,720));
    await page.check('#limit-size'); await page.check('#resize');
    const layout=await page.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth,clipped:[...document.querySelectorAll('input,select,button')].filter(el=>el.getBoundingClientRect().width>0).some(el=>{const r=el.getBoundingClientRect();return r.left<0||r.right>innerWidth;})}));
    assert.deepEqual(layout,{overflow:false,clipped:false}); await expect(page.locator('#theme')).toHaveCount(0); await expect(page.locator('.local-badge')).toHaveCount(0);
    await page.uncheck('#limit-size'); await page.uncheck('#resize');
    const fixture = await page.evaluate(() => {
      const c = document.createElement('canvas'); c.width = 512; c.height = 320; const ctx = c.getContext('2d'); const pixels = ctx.createImageData(c.width, c.height);
      let seed = 7; for (let i = 0; i < pixels.data.length; i += 4) { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; pixels.data[i] = seed & 255; pixels.data[i+1] = seed >>> 8 & 255; pixels.data[i+2] = seed >>> 16 & 255; pixels.data[i+3] = 255; }
      ctx.putImageData(pixels, 0, 0); return c.toDataURL('image/png').split(',')[1];
    });
    const source = path.join(work, 'noise.png'); await fs.writeFile(source, Buffer.from(fixture, 'base64')); const before = await fs.readFile(source);
    await app.evaluate(({ dialog }, data) => { dialog.showOpenDialog = async (_win, options) => ({ canceled: false, filePaths: options.properties.includes('openDirectory') ? [data.work] : [data.source] }); }, { work, source });
    await page.click('#add'); await page.click('#folder'); await page.check('#limit-size'); await page.fill('#max-bytes', '1');
    for (const format of ['webp', 'jpg', 'png', 'avif']) {
      await page.selectOption('#format', format); await page.click('#compress');
      await expect(page.locator('#summary')).toBeVisible({ timeout: 120000 }); await expect(page.locator('#summary')).toContainText('1 saved');
      const name = (await page.locator('.image-row').getAttribute('title')).replace('Saved as ', ''); const data = await fs.readFile(path.join(work, name));
      assert.ok(data.byteLength <= 1024, `${format} exceeds cap: ${data.byteLength}`);
      const decoded = await page.evaluate(async bytes => { const b = await createImageBitmap(new Blob([new Uint8Array(bytes)])); const dimensions = [b.width, b.height]; b.close(); return dimensions; }, [...data]);
      assert.ok(decoded[0] > 0 && decoded[0] <= 512 && decoded[1] > 0 && decoded[1] <= 320);
    }
    await page.fill('#max-bytes', '0'); await page.click('#compress'); await expect(page.locator('#notice')).toContainText('between 1 KB and 512 MB');
    assert.deepEqual(await fs.readFile(source), before); assert.deepEqual(errors, []);
    await page.evaluate(async theme => window.desktop.setAppearance(theme), 'dark'); await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await app.close(); app = await electron.launch(options); page = await app.firstWindow();
    await expect(page.locator('html')).toHaveAttribute('data-theme', (await app.evaluate(({nativeTheme})=>nativeTheme.shouldUseDarkColors)) ? 'dark' : 'light');
    assert.equal((await page.evaluate(()=>window.desktop.getPreferences())).updateChannel,'beta');assert.equal((await page.evaluate(()=>window.desktop.getPreferences())).defaultQuality,76);
    await page.evaluate(()=>window.desktop.setPreference('defaultQuality',80));await page.evaluate(()=>window.desktop.setUpdateChannel('stable'));
    assert.equal((await page.evaluate(()=>window.desktop.getPreferences())).updateChannel,'stable');
    await page.evaluate(async theme => window.desktop.setAppearance(theme), 'system');  assert.equal(await app.evaluate(({ nativeTheme }) => nativeTheme.themeSource), 'system');
    console.log('PASS: Icon loading, light/dark/system themes, persisted appearance, native title-bar overlay, maximize/restore, strict size caps for all four formats, invalid limits, and original preservation.');
  } catch(error) {console.error('Appearance regression failed:',error);throw error;} finally { await app.evaluate(({dialog})=>{dialog.showMessageBoxSync=()=>1;}).catch(()=>{}); await app.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
