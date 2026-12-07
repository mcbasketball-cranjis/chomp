import { mountStudio } from './studio.js';
export function mountExtras({api,selectedItem,isBusy,notify}){
  const dialog=document.createElement('dialog');dialog.className='chomp-dialog';
  dialog.innerHTML=`<header><h2>Settings</h2><button data-close aria-label="Close settings">×</button></header>
  <section class="extras-body"><h3>Appearance</h3><label>Theme <select id="pref-theme"><option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option></select></label>
  <h3>Import</h3><label><input type="checkbox" id="pref-pdf"> Extract embedded pictures from PDFs when importing</label>
  <p class="hint">PDF extraction requires Poppler (pdfimages). EPS import requires Inkscape with EPS support. Use trusted documents only; these optional local tools are not bundled.</p>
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
    try{const p=await api.getPreferences();q('pref-theme').value=p.theme;q('pref-pdf').checked=p.pdfImages;status('Chomp '+p.version);}catch(e){status(e.message);}
  }
  dialog.querySelector('[data-close]').onclick=()=>dialog.close();
  document.getElementById('settings-open').onclick=open;api?.onOpenSettings(open);
  q('pref-theme').onchange=async()=>{try{await api.setAppearance(q('pref-theme').value);}catch(e){status(e.message);}};
  q('pref-pdf').onchange=async()=>{try{await api.setPdfExtraction(q('pref-pdf').checked);document.getElementById('pdf-import-toggle').checked=q('pref-pdf').checked;}catch(e){status(e.message);}};
  q('feedback-send').onclick=async()=>{try{await api.sendFeedback({category:q('feedback-category').value,message:q('feedback-message').value,includeVersion:q('feedback-version').checked});status('Email draft requested. Review and send it in your mail app.');}catch(e){status(e.message);}};
  mountStudio({api,selectedItem,isBusy,notify});
}
