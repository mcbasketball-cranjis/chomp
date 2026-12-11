import {icon} from './app-icons.js';

// The workspace owns navigation and composition, not conversion engines.
// The existing preview surface is moved, never cloned: one renderer, one
// comparison state, one set of shape-editing and zoom controls.
export function createConvertWorkspace(){
 const root=document.createElement('section');root.className='convert-guide convert-workspace';
 root.innerHTML=`
 <div class="convert-topbar">
  <div class="guide-title"><div class="launch-brand"><img data-brand-image alt="" hidden><span>Chomp Convert</span></div><h1></h1><p data-inventory></p><div data-media-chips hidden></div><button type="button" class="text-button import-report-link" data-import-report hidden></button></div>
  <div class="guide-utility"><button type="button" class="convert-settings-trigger" data-settings title="Settings" aria-label="Settings">${icon('settings')}<span data-update-dot hidden></span></button><button type="button" class="button secondary" data-clear>Clear batch</button></div>
 </div>
 <section class="guide-drop">
  <div class="launch-art" aria-hidden="true"><span class="launch-tile launch-tile-back">${icon('video')}</span><span class="launch-tile launch-tile-mid">${icon('image')}</span><span class="launch-tile launch-tile-front">${icon('folder')}</span></div>
  <div class="drop-copy"><strong data-drop-label>Drop files or entire folders</strong><span>Images, vector artwork, video and documents.</span></div>
  <div class="drop-actions"><button type="button" class="button primary" data-files>${icon('plus')}<span>Choose files</span></button><button type="button" class="button secondary" data-folders>${icon('folder')}<span>Choose folders</span></button></div>
 </section>
 <aside class="launch-shortcuts" data-launch-shortcuts hidden>
  <div class="launch-shortcuts-heading"><div><h2>Quick start</h2><p>Already know what you want to do?</p></div></div>
  <div class="launch-tools" aria-label="Quick start tools">
   ${[['compress','layers','Compress images','Reduce size, keep the quality.'],['convert','arrow','Convert formats','Change file type or dimensions.'],['vectorize','spark','Vectorize artwork','Turn raster graphics into SVGs.'],['video','video','Compress video','Choose a codec, format and quality.'],['metadata','shield','Edit metadata','Inspect and update image details.']].map(([id,glyph,label,desc])=>'<button type="button" data-launch-tool="'+id+'"><span class="launch-tool-icon">'+icon(glyph)+'</span><span class="launch-tool-copy"><strong>'+label+'</strong><small>'+desc+'</small></span><span class="launch-tool-arrow">'+icon('arrow')+'</span></button>').join('')}
  </div>
  <div class="launch-workflow-host" data-launch-workflow-host></div>
  <button type="button" class="launch-create-workflow" data-launch-preset>${icon('plus')}<span>Create a reusable workflow</span></button>
 </aside>
 <div class="convert-body">
  <div data-browser></div>
  <aside class="convert-inspect" data-inspect hidden>
   <div class="inspect-heading"><div><span>PREVIEW</span><strong data-inspect-name></strong></div><button type="button" class="button secondary" data-inspect-edit>Adjust…</button></div>
   <div data-preview-host></div>
   <p data-inspect-hint></p>
  </aside>
 </div>
 <details class="guide-workflows" data-workflows><summary>Workflows &amp; presets</summary>
  <section class="guide-section" data-suggestions hidden><h2>Other operations</h2><div data-intents class="intent-list"></div></section>
  <section class="guide-section" data-saved-section hidden><h2>Your workflows</h2><div data-saved class="intent-list"></div></section>
  <section class="guide-section" data-recent-section hidden><h2>Recently used</h2><div data-recent class="intent-list"></div></section>
 </details>
 <footer class="convert-bottom"><p data-plan class="guide-plan"></p><div class="guide-actions"><button class="button secondary" data-details>All tools</button><button class="button secondary" data-new-preset>Build a workflow</button><button class="button secondary" data-library>Manage presets</button></div></footer>`;
 const q=selector=>root.querySelector(selector);
 const center=document.querySelector('#processing-workspace .center-column'),parent=center.parentElement,anchor=center.nextSibling;
 const workflows=q('[data-workflows]'),saved=q('[data-saved-section]'),recent=q('[data-recent-section]'),launchHost=q('[data-launch-workflow-host]');
 function setLaunch(empty){
  q('[data-launch-shortcuts]').hidden=!empty;
  const target=empty?launchHost:workflows;
  if(saved.parentElement!==target)target.append(saved,recent);
 }
 function movePreview(inline){
  if(inline){if(center.parentElement!==q('[data-preview-host]'))q('[data-preview-host]').append(center);}
  else if(center.parentElement!==parent)parent.insertBefore(center,anchor);
 }
 return {root,q,movePreview,setLaunch,setFocus(item,planned){
  q('[data-inspect]').hidden=!item;
  q('[data-inspect-name]').textContent=item?(item.relative||item.name):'';
  q('[data-inspect-hint]').textContent=planned?'Preview uses this file’s assigned operation. Adjust settings to refine only this file.':'Original file. Choose an operation to see its result.';
 }};
}
