import {icon} from './app-icons.js';
import {aboutMarkup,bindAbout} from './about.js';
const sections=[['general','General','settings'],['appearance','Appearance','appearance'],['processing','Conversion','sliders'],['updates','Software updates','refresh'],['feedback','Feedback','message'],['about','About','info']];
const startup=[['batch','Smart batch workspace'],['compress','Compress'],['convert','Convert'],['vectorize','Vectorize'],['metadata','Metadata'],['video','Video']];
const themeOptions=[['system','System'],['light','Light'],['dark','Dark']];
export function mountConvertSettings({api,isBusy,notify,onShow,onOverlayClose,onDefaults}){
 const dialog=document.createElement('dialog');dialog.className='convert-settings-dialog';dialog.setAttribute('aria-labelledby','convert-settings-title');
 dialog.innerHTML=`<div id="settings-workspace" class="convert-settings-shell">
  <aside class="convert-settings-nav">
   <header><img data-brand-image alt="" hidden><div><strong>Chomp Convert</strong><span>Settings</span></div></header>
   <nav aria-label="Settings sections">${sections.map(([id,label,glyph])=>'<button type="button" data-settings-section="'+id+'">'+icon(glyph)+'<span>'+label+'</span></button>').join('')}</nav>
   <div class="convert-settings-foot"><span id="convert-settings-version"></span><small>Local by design</small></div>
  </aside>
  <main class="convert-settings-main">
   <header class="convert-settings-heading"><div><span>SETTINGS</span><h1 id="convert-settings-title">General</h1></div><button type="button" id="settings-back" class="convert-settings-close" title="Close settings" aria-label="Close settings">${icon('x')}</button></header>
   <div class="convert-settings-scroll">
    <section data-settings-page="general"><p class="pref-description">Choose how Convert starts and manage your application preferences.</p>
     <div class="pref-card"><label class="pref-row"><span><strong>Open on startup</strong><small>Start with the intelligent file library or a specific manual tool.</small></span><select id="pref-converterStartup">${startup.map(([v,n])=>'<option value="'+v+'">'+n+'</option>').join('')}</select></label></div>
     <h2>Preferences</h2><div class="pref-card"><div class="pref-row"><span><strong>Restore defaults</strong><small>Reset appearance, startup, quality and automatic update checks. Files, saved workflows and the installed update channel are not changed.</small></span><button type="button" id="pref-reset" class="button secondary">Reset…</button></div></div>
    </section>
    <section data-settings-page="appearance" hidden><p class="pref-description">Choose the appearance of your entire conversion workspace.</p><div class="convert-theme-grid" role="group" aria-label="Color theme">${themeOptions.map(([id,label])=>'<button type="button" data-theme-choice="'+id+'" aria-pressed="false"><span class="theme-sample theme-'+id+'"><span class="theme-mini-nav"></span><span class="theme-mini-content"><i></i><i></i><i></i></span></span><span>'+label+'</span></button>').join('')}</div><p class="pref-note">System follows your operating system automatically. Appearance never affects the exported image.</p></section>
    <section data-settings-page="processing" hidden><p class="pref-description">Set sensible starting values for new conversion jobs. Override these whenever you need to.</p><div class="pref-card"><label class="pref-row convert-quality-row"><span><strong>Default image quality</strong><small>Starting compression quality for new jobs and quick actions. Existing planned operations keep their settings.</small></span><span class="pref-range"><input id="pref-defaultQuality" type="range" min="1" max="100" aria-label="Default image quality"><output id="quality-pref-value"></output></span></label></div><h2>Original files</h2><p class="pref-note">Complete folder copies preserve documents and other regular files by default. Artwork extraction and replacement of originals are explicit batch choices.</p></section>
    <section data-settings-page="updates" hidden><p class="pref-description">Manage Chomp Convert releases and install available updates.</p><div id="preferences-update-host"></div><div class="pref-card"><label class="pref-row"><span><strong>Automatic update checks</strong><small>Check periodically in the background. Manual checks are always available.</small></span><input id="pref-autoUpdateChecks" type="checkbox" role="switch"></label></div></section>
    <section data-settings-page="feedback" hidden><p class="pref-description">Report a problem or share a suggestion with the Chomp team.</p><form id="feedback-form" class="feedback-composer"><label>Category<select id="feedback-category"><option>Bug report</option><option>Feature request</option><option>General feedback</option></select></label><div class="feedback-fields"><label>Name<input id="feedback-name" required maxlength="160" autocomplete="name" placeholder="Your name"></label><label>Email<input id="feedback-email" type="email" required maxlength="240" autocomplete="email" placeholder="you@example.com"></label></div><label>Message<textarea id="feedback-message" required minlength="10" maxlength="3000" rows="6" placeholder="What happened, or what could be better?"></textarea></label><label class="feedback-context"><input id="feedback-version" type="checkbox" checked> Include app version and operating system</label><p class="pref-note">Only your submitted information is sent. No images, documents or logs are attached.</p><div class="feedback-actions"><p role="status" id="feedback-status" hidden></p><button id="feedback-send" class="button primary" type="submit">Send feedback</button></div></form></section>
    ${aboutMarkup}
    <p id="extras-status" role="status" class="pref-note"></p>
   </div>
  </main>
 </div>`;
 document.body.append(dialog);
 const q=id=>dialog.querySelector('#'+id),status=msg=>q('extras-status').textContent=msg;
 const update=document.querySelector('#updates-modal');update.className='preferences-update-card pref-card';q('preferences-update-host').append(update);update.hidden=false;update.querySelector('.updates-dialog').removeAttribute('role');update.querySelector('.updates-dialog').removeAttribute('aria-modal');
 dialog.querySelector('.about-hero h3').textContent='Chomp Convert';
 dialog.querySelector('.about-hero small').textContent='Intelligent image, vector and video conversion. Local by design.';
 dialog.querySelector('[data-settings-page="about"]>h2').hidden=true;
 const updateAbout=bindAbout(dialog,api);
 let prefs=null,returnFocus=null,revision=0,writeQueue=Promise.resolve();
 function select(id){if(!sections.some(([key])=>key===id))id='general';q('convert-settings-title').textContent=sections.find(([key])=>key===id)[1];for(const page of dialog.querySelectorAll('[data-settings-page]'))page.hidden=page.dataset.settingsPage!==id;for(const b of dialog.querySelectorAll('[data-settings-section]')){const active=b.dataset.settingsSection===id;b.setAttribute('aria-current',active?'page':'false');b.classList.toggle('active',active);}dialog.querySelector('.convert-settings-scroll').scrollTop=0;}
 function apply(p){prefs=p;q('pref-converterStartup').value=p.converterStartup||'batch';q('pref-defaultQuality').value=p.defaultQuality??80;q('quality-pref-value').textContent=q('pref-defaultQuality').value+'%';q('pref-autoUpdateChecks').checked=!!p.autoUpdateChecks;for(const b of dialog.querySelectorAll('[data-theme-choice]'))b.setAttribute('aria-pressed',String(b.dataset.themeChoice===p.theme));q('convert-settings-version').textContent='Version '+p.version;updateAbout(p);}
 function enqueue(work,defaults=false){const token=++revision;writeQueue=writeQueue.catch(()=>{}).then(async()=>{try{if(!api)throw Error('Preferences require the desktop application.');const p=await work();if(defaults)onDefaults?.(p);if(token===revision){apply(p);status('');}}catch(e){if(token===revision){if(prefs)apply(prefs);status(e.message);}}});return writeQueue;}
 function save(key,value){return enqueue(()=>api.setPreference(key,value),key==='defaultQuality');}
 q('pref-converterStartup').onchange=()=>save('converterStartup',q('pref-converterStartup').value);
 q('pref-defaultQuality').oninput=()=>q('quality-pref-value').textContent=q('pref-defaultQuality').value+'%';
 q('pref-defaultQuality').onchange=()=>save('defaultQuality',Number(q('pref-defaultQuality').value));
 q('pref-autoUpdateChecks').onchange=()=>save('autoUpdateChecks',q('pref-autoUpdateChecks').checked);
 for(const b of dialog.querySelectorAll('[data-theme-choice]'))b.onclick=()=>{for(const el of dialog.querySelectorAll('[data-theme-choice]'))el.setAttribute('aria-pressed',String(el===b));return enqueue(async()=>{await api.setAppearance(b.dataset.themeChoice);return api.getPreferences();});};
 q('pref-reset').onclick=()=>{if(!window.confirm('Restore Chomp Convert preferences? Your files, workflows and update channel will be preserved.'))return;return enqueue(async()=>{for(const [key,value] of Object.entries({converterStartup:'batch',defaultQuality:80,autoUpdateChecks:true}))await api.setPreference(key,value);await api.setAppearance('system');return api.getPreferences();},true);};
 q('feedback-form').onsubmit=async e=>{e.preventDefault();const b=q('feedback-send'),out=q('feedback-status');if(!api||b.disabled)return;b.disabled=true;out.hidden=false;out.dataset.state='pending';out.textContent='Sending…';try{const receipt=await api.sendFeedback({category:q('feedback-category').value,name:q('feedback-name').value,email:q('feedback-email').value,message:q('feedback-message').value,includeVersion:q('feedback-version').checked});q('feedback-message').value='';out.dataset.state='success';out.textContent='Feedback received. Reference: '+receipt.id;}catch(err){out.dataset.state='error';out.textContent=err.message;}finally{b.disabled=false;}};
 for(const b of dialog.querySelectorAll('[data-settings-section]'))b.onclick=()=>select(b.dataset.settingsSection);
 function closeSettingsOverlay(){if(!dialog.open)return false;dialog.close();return true;}
 q('settings-back').onclick=closeSettingsOverlay;
 dialog.addEventListener('close',()=>{onOverlayClose?.();if(returnFocus?.isConnected)returnFocus.focus();returnFocus=null;});
 dialog.addEventListener('click',e=>{if(e.target!==dialog)return;const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeSettingsOverlay();});
 async function openSettings(section='general'){if(isBusy()){notify('Finish the current operation first.');return;}if(!dialog.open){returnFocus=document.activeElement;dialog.showModal();}onShow('settings-overlay');select(section);const token=++revision;try{await writeQueue;if(api){const p=await api.getPreferences();if(token===revision){apply(p);status('');}}else status('Preferences require the desktop application.');}catch(e){status(e.message);}}
 api?.onOpenSettings(section=>openSettings(section||'general'));
 select('general');
 return {openSettings,closeSettingsOverlay,hide:closeSettingsOverlay,openStudio(){}};
}
