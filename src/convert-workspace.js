import {icon} from './app-icons.js';

// The workspace owns navigation and composition, not conversion engines.
// The existing preview surface is moved, never cloned: one renderer, one
// comparison state, one set of shape-editing and zoom controls.
export function createConvertWorkspace(){
 const root=document.createElement('section');root.className='convert-guide convert-workspace';
 root.innerHTML=`
 <div class="convert-topbar">
  <div class="guide-title"><div class="launch-brand"><img data-brand-image alt="" hidden><span>Chomp Convert</span></div><h1></h1><p data-inventory></p><div data-media-chips hidden></div><button type="button" class="text-button import-report-link" data-import-report hidden></button></div>
  <div class="guide-utility"><button type="button" class="convert-settings-trigger" data-settings title="Settings" aria-label="Settings">${icon('settings')}<span data-update-dot hidden></span></button><button type="button" class="convert-settings-trigger convert-clear-trigger" data-clear title="Clear batch" aria-label="Clear batch">${icon('trash')}</button></div>
 </div>
 <section class="guide-drop">
  <div class="launch-art" aria-hidden="true"><span class="launch-tile launch-tile-back">${icon('video')}</span><span class="launch-tile launch-tile-mid">${icon('image')}</span><span class="launch-tile launch-tile-front">${icon('folder')}</span></div>
  <div class="drop-copy"><strong data-drop-label>Drop files or entire folders</strong><span>Photos including HEIC, vector artwork, video and documents.</span></div>
  <div class="drop-actions"><label data-folder-output hidden class="batch-folder-output">${icon('folder')}<select aria-label="Folder output" data-folder-output-mode><option value="copy">Keep entire folder</option><option value="images">Media only · keep structure</option></select></label><button type="button" class="button primary" data-files>${icon('plus')}<span>Choose files</span></button><button type="button" class="button secondary" data-folders>${icon('folder')}<span>Choose folders</span></button></div>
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
   <div class="inspect-heading"><div><span>PREVIEW</span><strong data-inspect-name></strong></div><div class="inspect-actions"><button type="button" class="button secondary" data-inspect-edit>Adjust…</button><button type="button" class="inspect-icon" data-inspect-metadata title="Edit metadata" aria-label="Edit metadata" hidden>${icon('shield')}</button><button type="button" class="inspect-icon inspect-remove" data-inspect-remove title="Remove file from batch" aria-label="Remove file from batch">${icon('x')}</button></div></div>
   <div data-preview-host></div>
   <section class="inline-job" data-inline-job hidden>
    <header><strong data-job-title>Output settings</strong><small data-job-summary></small></header>
    <div data-job-image hidden><button type="button" class="inline-format-recommendation" data-format-recommendation hidden><span><strong data-format-recommendation-title></strong><small data-format-recommendation-reason></small></span><span>Use format</span></button><div class="inline-job-grid"><label>Format<select data-job-field="format"><option value="original">Keep original</option><option value="webp">WebP</option><option value="jpg">JPEG</option><option value="png">PNG</option><option value="avif">AVIF</option><option value="ico">ICO</option></select></label><label data-job-quality>Quality <output data-job-quality-value></output><input data-job-field="quality" type="range" min="1" max="100"></label></div><button type="button" class="inline-compression-advice" data-compression-advice hidden><span><strong data-compression-title></strong><small data-compression-reason></small></span><span>Apply</span></button><small data-alpha-warning role="status" hidden>JPEG cannot retain transparent pixels.</small><label class="inline-job-toggle"><input data-job-field="resize" type="checkbox"> Resize image</label><label data-job-size hidden>Maximum long edge (px)<input data-job-field="max-size" type="number" min="64" max="32768"></label><small data-job-size-note hidden>Custom dimensions are set in Adjust.</small></div>
    <div data-job-video hidden class="inline-job-grid"><label>Priority<select data-job-field="video-preset"><option value="small">Small file</option><option value="balanced">Balanced</option><option value="quality">Higher quality</option></select></label><label>Container<select data-job-field="video-format"><option value="mp4">MP4</option><option value="mov">MOV</option><option value="mkv">MKV</option><option value="webm">WebM</option><option value="gif">GIF</option></select></label><label>Codec<select data-job-field="video-codec"></select></label></div>
   </section>
   <div class="inline-trace" data-inline-trace hidden>
    <div class="inline-trace-heading"><strong>Vectorize</strong><button type="button" data-trace-reset-inline title="Restore recommended settings">Smart reset</button></div>
    <div class="trace-recommendation"><span class="trace-recommendation-icon" aria-hidden="true">${icon('spark')}</span><div><strong data-trace-recommendation>Automatic tracing</strong><small data-trace-recommendation-state></small></div></div>
    <div class="inline-trace-presets" role="group" aria-label="Tracing detail">${['simple','balanced','detailed'].map(v=>'<button type="button" data-inline-detail="'+v+'">'+v[0].toUpperCase()+v.slice(1)+'</button>').join('')}</div>
    <div class="inline-trace-fields"><label>Artwork type<select data-inline-trace-field="trace-mode"><option value="auto">Auto detect</option><option value="logo">Logo &amp; text</option><option value="artwork">Illustration</option><option value="lineart">Line art</option><option value="photo">Photo</option></select></label><label>Solid colors<select data-inline-trace-field="trace-colors">${[0,2,4,8,12,16,24,32].map(v=>'<option value="'+v+'">'+(v||'Auto')+'</option>').join('')}</select></label></div>
    <details class="inline-trace-advanced" data-trace-advanced-inline><summary>Fine-tune geometry</summary><div class="inline-trace-sliders">${[['trace-smoothing','Smoothing'],['trace-corners','Corner sharpness'],['trace-cleanup','Noise cleanup']].map(([id,name])=>'<label><span>'+name+' <output data-inline-value="'+id+'">50</output></span><input type="range" min="0" max="100" value="50" data-inline-trace-field="'+id+'"></label>').join('')}</div><label class="inline-trace-resolution">Resolution<select data-inline-trace-field="trace-resolution"><option value="standard">Standard</option><option value="high">High fidelity</option></select></label></details>
    <button type="button" class="button secondary" data-trace-edit-shapes>Edit shapes</button>
   </div>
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
  q('[data-inspect-hint]').textContent=planned&&item?.format==='svg'&&['ai','eps'].includes(item.documentSource)?'SVG ready to export · no raster tracing needed. Choose Review & export.':item?.documentSource&&item?.format==='png'?'This page required a raster fallback. Choose Vectorize only if you want to trace it.':planned?'Settings apply to this file.':'Choose an operation beside the file to start.';
 }};
}
