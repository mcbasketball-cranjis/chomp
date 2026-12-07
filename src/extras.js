import { mountStudio } from './studio.js';
export function mountExtras({api,selectedItem,isBusy,notify}){
  const dialog=document.createElement('dialog');dialog.className='chomp-dialog';
  dialog.innerHTML=`<header><h2>Settings</h2><button data-close aria-label="Close settings">×</button></header>
  <section class="extras-body"><h3>Appearance</h3><label>Theme <select id="pref-theme"><option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option></select></label>
  <h3>Updates</h3><label>Update channel <select id="pref-channel"><option value="stable">Stable (recommended)</option><option value="beta">Beta program</option></select></label><p class="hint" id="pref-channel-hint">Beta builds may contain bugs. Leaving beta stops future beta offers; it does not downgrade the installed version. Installed apps download preview updates in-app; portable builds require manual installation.</p>
  <h3>Import</h3><label><input type="checkbox" id="pref-pdf"> Extract embedded pictures from PDFs when importing</label>
  <p class="hint">PDF extraction requires Poppler (pdfimages). EPS import requires Inkscape with EPS support. Use trusted documents only. Development builds may require separate local tools.</p>
  <h3>Feedback</h3><p>Send a bug report, suggestion or general feedback to support@pajic.us.</p>
  <label>Category <select id="feedback-category"><option>Bug report</option><option>Feature request</option><option>General feedback</option></select></label>
  <textarea id="feedback-message" maxlength="3000" rows="5" placeholder="What happened, or what would you like to see?" aria-label="Your feedback"></textarea>
  <label><input type="checkbox" id="feedback-version" checked> Include app version and platform</label>
  <button class="button primary" id="feedback-send">Open email draft</button>
  <p class="hint">Nothing is sent automatically. Review and send from your mail app.</p><p role="status" id="extras-status"></p></section>`;
  document.body.append(dialog);
  const q=id=>dialog.querySelector('#'+id),status=msg=>q('extras-status').textContent=msg;
  async function open(){
    if(isBusy()){notify('Finish the current operation first.');return;}
    if(!dialog.open)dialog.showModal();
    if(!api){status('Open Chomp desktop to change settings.');return;}
    try{const p=await api.getPreferences();q('pref-theme').value=p.theme;q('pref-channel').value=p.updateChannel||'stable';const update=await api.getUpdateState();q('pref-channel').disabled=update.mode==='store';if(update.mode==='store')q('pref-channel-hint').textContent='This installation is updated by Microsoft Store.';q('pref-pdf').checked=p.pdfImages;status('Chomp '+p.version);}catch(e){status(e.message);}
  }
  dialog.querySelector('[data-close]').onclick=()=>dialog.close();
  document.getElementById('settings-open').onclick=open;api?.onOpenSettings(open);
  q('pref-channel').onchange=async()=>{const el=q('pref-channel'),value=el.value;el.disabled=true;try{if(value==='beta'&&!window.confirm('Join the Chomp Beta Program? Preview builds may have bugs and are not recommended for critical work.')){el.value='stable';return;}await api.setUpdateChannel(value);status(value==='beta'?'Beta program joined. Check Updates for previews.':'Stable updates selected. Your installed version is unchanged.');}catch(e){status(e.message);try{el.value=(await api.getPreferences()).updateChannel;}catch{}}finally{el.disabled=false;}};
  q('pref-theme').onchange=async()=>{try{await api.setAppearance(q('pref-theme').value);}catch(e){status(e.message);}};
  q('pref-pdf').onchange=async()=>{try{await api.setPdfExtraction(q('pref-pdf').checked);document.getElementById('pdf-import-toggle').checked=q('pref-pdf').checked;}catch(e){status(e.message);}};
  q('feedback-send').onclick=async()=>{try{await api.sendFeedback({category:q('feedback-category').value,message:q('feedback-message').value,includeVersion:q('feedback-version').checked});status('Email draft requested. Review and send it in your mail app.');}catch(e){status(e.message);}};
  mountStudio({api,selectedItem,isBusy,notify});
}
