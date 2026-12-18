import {mountPresetWizard} from './preset-wizard.js';
import {recipeFields,workspaces as presetWorkspaces,cleanRecipe,parseRecipes,presetSummary,mediaRules,matchesRecipe,resolveRecipeValues} from './processing-presets.js';
import { decodeSvgBitmap } from './svg-input.js';
import { decodeIco } from './ico.js';
import { inspectMetadata } from './metadata-inspect.js';
import { readCameraMetadata } from './camera-metadata.js';
import { parseSidecar } from './metadata-import.js';
import {defaultMetadataDraft,bindMetadataFields,renderMetadataFields} from './metadata-form.js';
import { normalizeTraceOptions } from './trace-options.js';
import { snapShapeTranslation } from './vector-snap.js';
import { vectorPathBounds, vectorPathPoints, moveVectorPathPoint,
  nearestVectorPathSegment, insertVectorPathPoint, deleteVectorPathPoint,
  translateVectorPath,
  setVectorPathSegmentType } from './vector-path.js';
import { openVectorDocument, modifyVectorShape, modifyVectorShapes,
  matchingShapeIds, vectorPalette, undoVectorEdit, redoVectorEdit,
  resetVectorEdits, optimizeVectorDocument, hasVectorEdits, serializeVectorDocument } from './vector-editor.js';
import { mountExtras } from './extras.js';
import {mountConvertSettings} from './convert-settings.js';
import {scopeDesktop,queueArtworkSource} from './product-composition.js';
import {icon} from './app-icons.js';
import {mountConverterShell} from './converter-shell.js';
import {describeBatch, suggestedIntents, intentRecipe, reviewIntent} from './convert-intent.js';
import {mountIntentQuestions} from './convert-questions.js';
import {createConvertWorkspace} from './convert-workspace.js';
import {mountFocusedWorkspace} from './convert-focused-workspace.js';
import {mountBatchWorkspace,initialGroup,inspectImage,quickRecipe,jobFromRecipe,canStage,recommendedTraceValues,traceRecommendationLabel,summarizeTraceSvg,recommendedImageFormat,recommendedCompression,importedVector} from './smart-batch.js';
export function mountConverter({desktop=window.desktop,createEditor,brand='Chomp',preview=false,guided=false}={}){
  mountConverterShell({brand,includeEditor:!!createEditor});

const $ = id => document.getElementById(id);
let guide=null, convertWorkspace=null, focusedWorkspace=null, inlineFocusId=null, inlineRecipe=null, questions=null, guidedIgnored=0, guidedSkipped=0, importExclusions=[], preservedFiles=[], importReport=null;
const recentKey='chomp.convert.recents.v1';
let converterDefaultQuality=80;
const batchPlans=new Map();let batchPanel=null,editingIds=null,planReview=false,analysisRunning=false,loadingPreviewRecipe=false;
async function analyzeBatch(){
 if(!guided||!api||analysisRunning)return;
 analysisRunning=true;
 try{while(!running&&!scanning){
  const i=items.find(item=>!item.batchAnalyzed);if(!i)break;
  const inferred=await inspectImage(i,id=>api.readImage(id));if(!i.batchGroupOverride)i.batchGroup=inferred;i.batchAnalyzed=true;
  if(guide&&!guide.hidden&&items.includes(i)){batchPanel?.render();if(i.id===inlineFocusId){const job=batchPlans.get(i.id);syncInlineJob(i,job);syncInlineTrace(i,job);}}
  if(i.id===selectedId)syncCompressionAdvice();
 }}finally{analysisRunning=false;}
}
function stageQuick(action,selection){
 if(running||scanning)return;
 let n=0;for(const i of selection){const recipe=quickRecipe(action,i);if(!recipe)continue;recipe.values.quality=String(converterDefaultQuality);const job=jobFromRecipe(recipe);if(canStage(i,job)){batchPlans.set(i.id,job);i.status='ready';n++;}}
 if(n&&guide&&!guide.hidden){if(selection.length===1)focusInline(selection[0],true);else refreshInlinePreview();}
 notice(n?n+' file(s) assigned. Review the plan before exporting.':'No compatible files selected.');
}
function configureBatch(selection){
 if(running||scanning||!selection.length)return;
 editingIds=new Set(selection.map(i=>i.id));planReview=false;
 const first=selection[0],existing=batchPlans.get(first.id);
 showGuide(false);
 if(first.kind==='metadata'){editingIds=null;openBatchPreview(first,null,'metadata');return;}
 openBatchPreview(first,existing?.recipe,selection.every(i=>i.kind==='video')?'video':selection.every(i=>i.batchGroup==='logo'||i.batchGroup==='vector')?'vectorize':'compress');
 buttonState();
}
function stageAdvanced(){
 if(!editingIds||running||scanning)return;
 try{
  const captured=captureRecipe(workspaceCopy[workspaceMode][0]+' · custom');
  captured.values['pdf-import-toggle']=false;
  captured.media={images:workspaceMode!=='video',videos:['compress','video'].includes(workspaceMode)};
  const job=jobFromRecipe(captured);
  const chosen=items.filter(i=>editingIds.has(i.id)&&canStage(i,job));
  if(!chosen.length)throw Error('No compatible files selected for this tool.');
  const skipped=editingIds.size-chosen.length;
  for(const i of chosen){batchPlans.set(i.id,job);i.status='ready';}
  showGuide(true);buttonState();notice(chosen.length+' file(s) updated.'+(skipped?' '+skipped+' incompatible file(s) left unchanged.':''));
 }catch(e){notice(e.message);}
}
// Hydrate one file's complete recipe without rendering intermediate states.
function openBatchPreview(item,recipe,fallback='compress'){
 if(!item||running||scanning)return;
 loadingPreviewRecipe=true;
 try{
  selectItem(item);
  if(recipe)applyRecipe(recipe);else setWorkspace(fallback);
 }finally{loadingPreviewRecipe=false;}
 const target=$('format').value==='original'?defaultOutput(item):$('format').value;
 if(target==='svg')$('result-view').click();else if(item.kind==='image')$('compare-view').click();
 queuePreview();buttonState();
}
function focusInline(item,force=false){
 if(!guide||guide.hidden||!item||running||scanning)return;
 const job=batchPlans.get(item.id)||null;
 if(!force&&inlineFocusId===item.id&&inlineRecipe===job)return;
 inlineFocusId=item.id;inlineRecipe=job;
 convertWorkspace.setFocus(item,!!job);convertWorkspace.q('[data-inspect-metadata]').hidden=!metadataEligible(item);syncInlineTrace(item,job);syncInlineJob(item,job);
 openBatchPreview(item,job?.recipe,item.kind==='video'?'video':'compress');
 batchPanel?.render();
}
function refreshInlinePreview(){
 if(!guide||guide.hidden)return;
 const item=items.find(i=>i.id===inlineFocusId)||items.find(i=>i.kind!=='metadata');
 if(item)focusInline(item);
 else{inlineFocusId=null;inlineRecipe=null;convertWorkspace.setFocus(null,false);syncInlineTrace(null,null);syncInlineJob(null,null);}
}
function syncInlineTrace(item,job){
 if(!convertWorkspace)return;
 const q=convertWorkspace.q,panel=q('[data-inline-trace]'),traced=!!item&&item.kind==='image'&&item.format!=='svg'&&job?.settings.format==='svg';
 panel.hidden=!traced;
 if(!traced)return;
 const recommended=recommendedTraceValues(item);
 const custom=Object.entries(recommended).some(([k,v])=>String(job.recipe.values[k]??v)!==v);
 q('[data-trace-recommendation]').textContent=traceRecommendationLabel(item);
 q('[data-trace-recommendation-state]').textContent=custom?'Custom settings · automatic gradient detection':'Recommended settings · automatic gradient detection';
 q('[data-trace-reset-inline]').disabled=!custom;
 for(const b of panel.querySelectorAll('[data-inline-detail]'))b.setAttribute('aria-pressed',String(b.dataset.inlineDetail===job.recipe.values['trace-detail']));
 for(const field of panel.querySelectorAll('[data-inline-trace-field]')){const key=field.dataset.inlineTraceField;field.value=job.recipe.values[key]??(field.type==='range'?'50':key==='trace-mode'?'auto':key==='trace-resolution'?'standard':'0');const out=panel.querySelector('[data-inline-value="'+key+'"]');if(out)out.textContent=field.value;}
}
function syncInlineJob(item,job){
 if(!convertWorkspace)return;
 const q=convertWorkspace.q,panel=q('[data-inline-job]');
 const video=!!item&&item.kind==='video',image=!!item&&item.kind==='image'&&job?.settings.format!=='svg';
 panel.hidden=!job||(!video&&!image);if(panel.hidden)return;
 q('[data-job-title]').textContent=job.recipe.name;
 q('[data-job-image]').hidden=!image;q('[data-job-video]').hidden=!video;
 const v=job.recipe.values,target=v.format==='original'?defaultOutput(item):v.format;
 q('[data-job-summary]').textContent=video?item.format.toUpperCase()+' → '+job.video.format.toUpperCase():item.format.toUpperCase()+' → '+target.toUpperCase();
 const supported=VIDEO_COMPAT[job.video.format]||[];
 const codec=panel.querySelector('[data-job-field="video-codec"]');
 codec.replaceChildren(...supported.map(v=>new Option(v==='h264'?'H.264':v==='hevc'?'HEVC':v.toUpperCase(),v)));
 for(const field of panel.querySelectorAll('[data-job-field]')){
   const key=field.dataset.jobField;
   if(field.type==='checkbox')field.checked=!!v[key];else if(v[key]!=null)field.value=v[key];
   field.disabled=running||scanning;
 }
 q('[data-job-quality]').hidden=['png','ico','svg'].includes(target);
 q('[data-job-quality-value]').textContent=(v.quality||80)+'%';
 const recommendation=image?recommendedImageFormat(item):null;
 const recommendationButton=q('[data-format-recommendation]');recommendationButton.hidden=!recommendation||recommendation.format===target;
 if(recommendation){recommendationButton.dataset.format=recommendation.format;q('[data-format-recommendation-title]').textContent=recommendation.label+' recommended';q('[data-format-recommendation-reason]').textContent=recommendation.reason;}
 const advice=image?recommendedCompression(item,target):null;
 const adviceButton=q('[data-compression-advice]');adviceButton.hidden=!advice||String(advice.quality)===String(v.quality);
 if(advice){adviceButton.dataset.quality=String(advice.quality);q('[data-compression-title]').textContent='Quality '+advice.quality+'%';q('[data-compression-reason]').textContent=advice.reason;}
 q('[data-alpha-warning]').hidden=!(advice?.alphaWarning);
 const custom=v.resize&&v['resize-mode']!=='edge';
 q('[data-job-size]').hidden=!v.resize||custom;q('[data-job-size-note]').hidden=!custom;
}
function updateInlineJob(field){
 if(running||scanning||!guide||guide.hidden)return;
 const item=items.find(i=>i.id===inlineFocusId),old=item&&batchPlans.get(item.id);
 if(!old)return;
 const key=field.dataset.jobField,value=field.type==='checkbox'?field.checked:field.value;
 if(field.type==='number'&&!field.reportValidity())return;
 try{
   const values={...old.recipe.values,[key]:value};
   if(key==='format'&&(value==='jpg'||value==='original'&&item.format==='jpg'))values['remove-bg']=false;
   if(key==='video-format'&&!VIDEO_COMPAT[value]?.includes(values['video-codec']))values['video-codec']=VIDEO_COMPAT[value][0];
   const workspace=item.kind==='video'?'video':values.format==='original'?'compress':'convert';
   const recipe={...old.recipe,workspace,values};
   const job=jobFromRecipe(recipe);if(!canStage(item,job))return;
   batchPlans.set(item.id,job);inlineRecipe=job;updateItem(item,'Ready','ready');
   loadingPreviewRecipe=true;try{applyRecipe(recipe);}finally{loadingPreviewRecipe=false;}
   syncInlineJob(item,job);syncInlineTrace(item,job);batchPanel?.render();queuePreview();buttonState();
 }catch(e){notice(e.message);syncInlineJob(item,old);}
}
function updateInlineTrace(values){
 if(running||scanning||!guide||guide.hidden)return;
 const item=items.find(i=>i.id===inlineFocusId),old=item&&batchPlans.get(item.id);
 if(!old||old.settings.format!=='svg'||item.format==='svg')return;
 try{
  const recipe={...old.recipe,values:{...old.recipe.values,...values}};
  const job=jobFromRecipe(recipe);
  batchPlans.set(item.id,job);item.status='ready';inlineRecipe=job;
  // The preview controls and export job use precisely the same trace options.
  loadingPreviewRecipe=true;
  try{for(const [key,value] of Object.entries(values)){$(key).value=value;const out=$(key+'-value');if(out)out.textContent=value;}syncTraceDetail();}finally{loadingPreviewRecipe=false;}
  syncInlineTrace(item,job);queuePreview();
 }catch(e){notice(e.message);}
}
function syncTraceDetail(){for(const b of document.querySelectorAll('[data-trace]')){const active=b.dataset.trace===$('trace-detail').value;b.classList.toggle('selected',active);b.setAttribute('aria-pressed',String(active));}}
function reviewBatch(){
 if(running||scanning||!batchPlans.size)return;
 editingIds=null;planReview=true;
 if(isFolderBatch()&&mode()==='replace')document.querySelector('[name="folder-mode"][value="copy"]').checked=true;
 const first=items.find(i=>batchPlans.has(i.id));if(!first)return;
 showGuide(false);openBatchPreview(first,batchPlans.get(first.id).recipe);
}

function recentRecipes(){try{return parseRecipes(localStorage.getItem(recentKey)||'{"version":1,"presets":[]}');}catch{return [];}}
function rememberRecipe(){if(!guided||!presetWorkspaces.includes(workspaceMode))return;try{const p=captureRecipe('Last '+workspaceMode+' workflow');const old=recentRecipes();localStorage.setItem(recentKey,JSON.stringify({version:1,presets:[p,...old.filter(a=>a.workspace!==p.workspace||JSON.stringify(a.values)!==JSON.stringify(p.values))].slice(0,8)}));}catch{}}
function rememberPlannedRecipes(completed){
 try{
  const recent=recentRecipes();
  for(const i of completed){const p=batchPlans.get(i.id)?.recipe;if(!p)continue;
   const entry=cleanRecipe({...p,id:crypto.randomUUID(),name:p.name,values:{...p.values,'pdf-import-toggle':false}});
   const key=JSON.stringify([entry.workspace,entry.media,entry.bgMode,entry.values]);
   const index=recent.findIndex(r=>JSON.stringify([r.workspace,r.media,r.bgMode,r.values])===key);
   if(index>=0)recent.splice(index,1);recent.unshift(entry);
  }
  localStorage.setItem(recentKey,JSON.stringify({version:1,presets:recent.slice(0,8)}));
 }catch{}
}
function showGuide(value){if(!guide)return;guide.hidden=!value;document.documentElement.dataset.guided=value?'home':'details';convertWorkspace.movePreview(value);if(value){editingIds=null;planReview=false;inlineFocusId=items.some(i=>i.id===selectedId)?selectedId:null;inlineRecipe=null;renderGuide();refreshInlinePreview();}buttonState();}
function refreshImportReport(){
 const count=importExclusions.length, kept=preservedFiles.length;
 for(const button of document.querySelectorAll('[data-import-report]')){
   button.hidden=!count&&!kept;
   button.textContent=[kept&&kept+' other file'+(kept===1?'':'s')+(mode()==='copy'?' to keep unchanged':' outside processing'),count&&count+' not added','View details'].filter(Boolean).join(' · ');
 }
 if(importReport?.open)renderImportReport();
}
function renderImportReport(reset=false){
 const search=importReport.querySelector('[data-search]'),list=importReport.querySelector('[data-list]'),more=importReport.querySelector('[data-more]');
 if(reset)search.dataset.limit='100';
 const term=search.value.trim().toLowerCase(), limit=Number(search.dataset.limit||100);
 const entries=[...preservedFiles.map(e=>({...e,status:mode()==='copy'?'Kept unchanged in folder copy':'Not processed'})),...importExclusions.map(e=>({...e,status:'Not added'}))];
 const matches=entries.filter(e=>[e.root,e.name,e.reason,e.status].filter(Boolean).join(' ').toLowerCase().includes(term));
 list.replaceChildren();
 for(const e of matches.slice(0,limit)){
   const li=document.createElement('li'),name=document.createElement('strong'),reason=document.createElement('span');
   name.textContent=[e.root,e.name].filter(Boolean).join(' / ');reason.textContent=e.status+' · '+e.reason;li.append(name,reason);list.append(li);
 }
 importReport.querySelector('[data-report-count]').textContent=matches.length+' of '+entries.length+' entries'+(matches.length>limit?' · Showing '+limit:'');
 more.hidden=matches.length<=limit;
}
function mountImportReport(){
 importReport=document.createElement('dialog');importReport.className='import-report';importReport.setAttribute('aria-labelledby','import-report-title');
 importReport.innerHTML='<header><h2 id="import-report-title">Folder and import details</h2><button type="button" class="button secondary" data-close>Close</button></header><p>Other regular files are not conversion targets. Complete folder copy keeps them unchanged, including documents and unsupported media. Only actual import issues are marked Not added. Symbolic links and special files are not copied.</p><label>Find a file or reason <input type="search" data-search placeholder="Search filenames or reasons"></label><p data-report-count role="status"></p><ul data-list></ul><button type="button" class="button secondary" data-more>Show more</button>';
 document.body.append(importReport);
 const open=()=>{if(guide&&!guide.hidden&&batchPanel){batchPanel.showGroup(importExclusions.length?'issues':'preserved');return;}const search=importReport.querySelector('[data-search]');search.value='';renderImportReport(true);importReport.showModal();};
 importReport.querySelector('[data-close]').onclick=()=>importReport.close();
 importReport.querySelector('[data-search]').oninput=()=>renderImportReport(true);
 importReport.querySelector('[data-more]').onclick=()=>{const search=importReport.querySelector('[data-search]');search.dataset.limit=String(Number(search.dataset.limit||100)+100);renderImportReport();};
 for(const button of document.querySelectorAll('[data-import-report]'))button.onclick=open;
}
function renderGuide(){
 if(!guide)return;
 const inventory=describeBatch(items,pendingPdfs,folderRoots,guidedIgnored,guidedSkipped);
 guide.querySelector('[data-inventory]').textContent=inventory.summary||'Convert, optimize, and trace images and video — individually or in an entire folder.';
 const populated=!!(inventory.total||folderRoots.length||preservedFiles.length||importExclusions.length);const title=guide.querySelector('h1');title.textContent=populated?'Your batch':'Make more of your files.';batchPanel?.render();
 const choices=guide.querySelector('[data-intents]'),saved=guide.querySelector('[data-saved]'),recent=guide.querySelector('[data-recent]');choices.replaceChildren();saved.replaceChildren();recent.replaceChildren();
 guide.dataset.hasFiles=String(populated);convertWorkspace.setLaunch(!populated);guide.querySelector('[data-drop-label]').textContent=populated?'Add to batch':'Drop files or entire folders';guide.querySelector('[data-files] span').textContent=populated?'Add files':'Choose files';guide.querySelector('[data-folders] span').textContent=populated?'Add folder':'Choose folders';guide.querySelector('[data-files]').classList.toggle('primary',!populated);guide.querySelector('[data-files]').classList.toggle('secondary',populated);guide.querySelector('[data-suggestions]').hidden=!inventory.total;guide.querySelector('[data-workflows]').hidden=!populated;
 const media=guide.querySelector('[data-media-chips]');media.replaceChildren();for(const [count,label] of [[inventory.raster,'Images'],[inventory.vectors,'Vectors'],[inventory.videos,'Videos'],[inventory.metadata,'Metadata'],[inventory.pending,'PDFs']]){if(!count)continue;const chip=document.createElement('span');chip.textContent=count+' '+label;media.append(chip);}media.hidden=true;
 const card=(name,detail,action,immediate=true,target=choices)=>{const b=document.createElement('button');b.type='button';b.className='intent-choice';const h=document.createElement('strong'),d=document.createElement('span');h.textContent=name;d.textContent=detail;b.append(h,d);b.onclick=()=>{if(running||scanning)return;action();if(immediate)showGuide(false);};target.append(b);};
 for(const p of suggestedIntents(inventory)){card(p.title,p.description,()=>{if(p.workspace==='metadata'){setWorkspace('metadata');const photo=items.find(metadataEligible);if(photo)selectItem(photo);showGuide(false);return;}if(p.title==='Extract document artwork'){setWorkspace('convert');showGuide(false);$('pdf-import-toggle').checked=true;$('pdf-import-toggle').onchange?.();return;}if(!inventory.raster&&!inventory.vectors&&!inventory.videos){setWorkspace('convert');showGuide(false);return;}questions.open({...p,quality:Math.max(10,converterDefaultQuality)},inventory);},false);}
 for(const p of [...recipes.filter(p=>p.favorite),...recipes.filter(p=>!p.favorite)].slice(0,6))card(p.name,presetSummary(p),()=>applyRecipe(p),true,saved);
 for(const p of recentRecipes().slice(0,3))card(p.name,presetSummary(p),()=>applyRecipe(p),true,recent);
 guide.querySelector('[data-saved-section]').hidden=!saved.childElementCount;guide.querySelector('[data-recent-section]').hidden=!recent.childElementCount;
 guide.querySelector('[data-details]').hidden=false;guide.querySelector('[data-clear]').hidden=!populated;guide.querySelector('[data-clear]').disabled=running||scanning;const folderOutput=guide.querySelector('[data-folder-output]');folderOutput.hidden=!isFolderBatch();guide.querySelector('[data-folder-output-mode]').value=mode()==='images'?'images':'copy';
 refreshImportReport();refreshInlinePreview();guide.querySelector('[data-plan]').textContent=populated?'Originals stay untouched unless you explicitly choose replacement.':'Private by design. All processing happens on your device.';
}
function mountGuide(){
 questions=mountIntentQuestions({apply:(intent,answer,saveName)=>{const p=intentRecipe(intent,answer);if(saveName&&recipes.length>=100)throw Error('Preset library is full.');applyRecipe(p);if(saveName){persistRecipes([...recipes,cleanRecipe({...p,name:saveName,id:crypto.randomUUID()})]);}showGuide(false);},getFolderMode:()=>mode()});
 convertWorkspace=createConvertWorkspace();guide=convertWorkspace.root;
 batchPanel=mountBatchWorkspace({
  getItems:()=>items,getPreserved:()=>preservedFiles,getPending:()=>pendingPdfs,getExclusions:()=>importExclusions,getPlans:()=>batchPlans,
  getFocus:()=>inlineFocusId,onFocus:i=>focusInline(i),onCategory:(item,category)=>{item.batchGroupOverride=category;item.batchGroup=category;},getFolderMode:()=>mode(),onQuick:stageQuick,onAdvanced:configureBatch,onPreview:i=>configureBatch([i]),onReview:reviewBatch,
  onUnassign:selection=>{if(!running&&!scanning){for(const i of selection){batchPlans.delete(i.id);i.status='ready';i.el.querySelector('.status').className='status ready';i.el.querySelector('.status').textContent='Ready';}refreshInlinePreview();}},
  onExtract:ids=>{if(!api||!ids.length||running||scanning)return;void importFiles(()=>api.extractPendingPdfs(ids));},
  isBusy:()=>running||scanning
 });
 convertWorkspace.q('[data-browser]').append(batchPanel.el);
 convertWorkspace.q('[data-settings]').onclick=()=>$('updates-open').click();
 syncConvertSettingsIndicator();
 convertWorkspace.q('[data-clear]').onclick=clearBatch;
 const jobPanel=convertWorkspace.q('[data-inline-job]');for(const field of jobPanel.querySelectorAll('[data-job-field]'))field.addEventListener('change',()=>updateInlineJob(field));
 convertWorkspace.q('[data-format-recommendation]').onclick=()=>{const field=jobPanel.querySelector('[data-job-field="format"]');field.value=convertWorkspace.q('[data-format-recommendation]').dataset.format;updateInlineJob(field);};
 convertWorkspace.q('[data-compression-advice]').onclick=()=>{const field=jobPanel.querySelector('[data-job-field="quality"]');field.value=convertWorkspace.q('[data-compression-advice]').dataset.quality;updateInlineJob(field);};
 const qualitySlider=jobPanel.querySelector('[data-job-field="quality"]');qualitySlider.addEventListener('input',()=>convertWorkspace.q('[data-job-quality-value]').textContent=qualitySlider.value+'%');
 const tracePanel=convertWorkspace.q('[data-inline-trace]');for(const b of tracePanel.querySelectorAll('[data-inline-detail]'))b.onclick=()=>updateInlineTrace({'trace-detail':b.dataset.inlineDetail});
 for(const field of tracePanel.querySelectorAll('[data-inline-trace-field]')){const update=()=>updateInlineTrace({[field.dataset.inlineTraceField]:field.value});field.addEventListener(field.type==='range'?'input':'change',update);}
 convertWorkspace.q('[data-trace-reset-inline]').onclick=()=>{const item=items.find(i=>i.id===inlineFocusId);updateInlineTrace(recommendedTraceValues(item||{}));};
 convertWorkspace.q('[data-trace-edit-shapes]').onclick=()=>{const item=items.find(i=>i.id===inlineFocusId);if(item){configureBatch([item]);$('vector-edit-open').click();}};
 convertWorkspace.q('[data-folder-output-mode]').onchange=e=>{const value=e.target.value;if(!isFolderBatch()||running||scanning)return;document.querySelector('[name="folder-mode"][value="'+value+'"]').checked=true;refreshImportReport();batchPanel.render();buttonState();};
 for(const button of guide.querySelectorAll('[data-launch-tool]'))button.onclick=()=>{if(running||scanning)return;showGuide(false);setWorkspace(button.dataset.launchTool);};
 convertWorkspace.q('[data-launch-preset]').onclick=()=>{if(!running&&!scanning)wizard.open();};
 convertWorkspace.q('[data-inspect-edit]').onclick=()=>{const i=items.find(i=>i.id===inlineFocusId);if(i)configureBatch([i]);};
 convertWorkspace.q('[data-inspect-metadata]').onclick=()=>{const i=items.find(i=>i.id===inlineFocusId);if(!i||!metadataEligible(i)||running||scanning)return;editingIds=null;planReview=false;showGuide(false);openBatchPreview(i,null,'metadata');};
 convertWorkspace.q('[data-inspect-remove]').onclick=()=>{const i=items.find(i=>i.id===inlineFocusId);if(i)void removeFile(i);};
 const staged=document.createElement('div');staged.id='batch-stage-controls';staged.hidden=true;staged.innerHTML='<p data-scope></p><button type="button" class="button primary" data-stage>Apply settings to selection</button><button type="button" class="button secondary" data-back>Back to batch</button>';
 $('compress').before(staged);staged.querySelector('[data-stage]').onclick=stageAdvanced;staged.querySelector('[data-back]').onclick=()=>showGuide(true);
 $('processing-workspace').prepend(guide);const reportButton=document.createElement('button');reportButton.type='button';reportButton.className='text-button import-report-link';reportButton.dataset.importReport='';reportButton.hidden=true;$('notice').after(reportButton);mountImportReport();
 const review=document.createElement('p');review.id='intent-review';review.className='hint';review.setAttribute('role','status');$('compress').before(review);buttonState();
 guide.querySelector('[data-files]').onclick=pick;guide.querySelector('[data-folders]').onclick=()=>$('add-folder').click();guide.querySelector('[data-details]').onclick=()=>{showGuide(false);setWorkspace('compress');};guide.querySelector('[data-new-preset]').onclick=()=>wizard.open();guide.querySelector('[data-library]').onclick=()=>openPresets();
 focusedWorkspace=mountFocusedWorkspace({onHome:()=>{if(!running&&!scanning)showGuide(true);},onTool:tool=>{if(running||scanning||planReview||(editingIds&&tool==='metadata'))return;setWorkspace(tool);const available=eligibleItems().filter(i=>!editingIds||editingIds.has(i.id));if(available.length&&!available.includes(selectedItem()))selectItem(available[0]);},onSettings:()=>$('updates-open').click(),onClear:clearBatch,onAddFolder:()=>$('add-folder').click()});
 showGuide(true);
}
const api=scopeDesktop(desktop,['shared','media','metadata']);
const editorApi=scopeDesktop(desktop,['shared','editor']);
const settingsApi=scopeDesktop(desktop,['shared']);
let sidebarCollapsed=false,studioSidebarBefore=null;try{sidebarCollapsed=localStorage.getItem('chomp.sidebar.collapsed')==='true';}catch{}function setSidebarCollapsed(value,persist=studioSidebarBefore===null){sidebarCollapsed=value;document.documentElement.dataset.sidebar=value?'collapsed':'expanded';const button=$('sidebar-toggle');button.setAttribute('aria-expanded',String(!value));button.title=value?'Show application sidebar':'Hide application sidebar';button.setAttribute('aria-label',button.title);if(persist)try{localStorage.setItem('chomp.sidebar.collapsed',String(value));}catch{}}$('sidebar-toggle').onclick=()=>setSidebarCollapsed(!sidebarCollapsed);for(const b of document.querySelectorAll('.tool-nav button,.sidebar-updates button')){const label=b.querySelector('span')?.textContent||b.textContent;b.title=label;b.setAttribute('aria-label',label);}setSidebarCollapsed(sidebarCollapsed);function restoreStudioSidebar(){if(studioSidebarBefore!==null){const previous=studioSidebarBefore;studioSidebarBefore=null;setSidebarCollapsed(previous,false);}}
let brandRequest=0;async function applyBrand(platform){const request=++brandRequest;let src='./icon.png';if(platform==='darwin'){for(const img of document.querySelectorAll('[data-brand-image]')){img.hidden=true;img.removeAttribute('src');}src=await api?.getBrandIcon?.().catch(()=>null)||null;}if(request!==brandRequest)return;for(const img of document.querySelectorAll('[data-brand-image]')){img.draggable=false;if(src){img.src=src;img.hidden=false;img.onerror=()=>{img.hidden=true;img.removeAttribute('src');};}else{img.removeAttribute('src');img.hidden=true;}}const favicon=document.querySelector('link[rel=icon]');if(favicon){if(src)favicon.href=src;else favicon.removeAttribute('href');}}document.addEventListener('dragstart',event=>{if(event.target.closest?.('[data-brand-image],.sidebar-brand,.titlebar'))event.preventDefault();});
function applyAppearance(state) { document.documentElement.dataset.theme = state.dark ? 'dark' : 'light'; document.documentElement.dataset.platform = state.platform; document.documentElement.dataset.glass=state.platform==='darwin'&&state.glass==='native'?'native':'opaque'; applyBrand(state.platform); }
if (api) { api.getAppearance().then(applyAppearance).catch(error => notice(error.message)); api.onAppearance(applyAppearance); }
else { applyAppearance({ dark: matchMedia('(prefers-color-scheme: dark)').matches, platform: 'browser', preference: 'system' }); }
let pendingPdfs=[];
let activeRecipe=null;let items = [], folderRoots = [], output = null, running = false, stopped = false, worker = null, scanning = false;
// Folder manifests stay active even when loose media or document-only roots are added.
const isFolderBatch = () => !!folderRoots.length;
const mode = () => isFolderBatch() ? document.querySelector('[name="folder-mode"]:checked').value : 'files';
const urls = new Set();
let workspaceMode='compress',selectedId=null,previewTimer=null,previewVersion=0,previewWorker=null,previewOriginalUrl=null,previewResultUrl=null;
let videoEngineReady=false, videoEngineVersion='', videoEngineCodecs={}, currentVideoProgress=null;
let previewZoom=1,previewX=0,previewY=0,previewPanMode=false,previewPointer=null;
let editorActive=false,editorPending=false,editorSelection=null,editorSvg=null;
let editorPointMode=false,editorPointSelection=null,editorPointDrag=null,inspectorPage=0;
let editorInsertMode=false,editorColorPick=false,backgroundColorPick=false;
let editorMoveMode=false,editorShapeDrag=null;
let sampleCanvas=null,sampleContext=null,sampleImageId=null;
const inspectorBoundsCache=new Map();
const INSPECTOR_PAGE_SIZE=48;
const SVG_NS='http://www.w3.org/2000/svg';
function metadataEligible(item=selectedItem()){return !!item&&item.kind!=='video'&&['jpg','png','webp','avif','heic','heif'].includes(item.format);}
function renderMetadataEditor(item=selectedItem()){
 if(workspaceMode!=='metadata')return;
 const record=item?.cameraMetadata||{},ready=metadataEligible(item)&&!!item.metadataRead;
 if(ready&&!item.metadataDraft)item.metadataDraft=defaultMetadataDraft(record);
 renderMetadataFields($('metadata-controls'),item?.metadataDraft,record,ready,running,ready?'No recorded camera fields found.':metadataEligible(item)?'Wait for the image preview.':'Select a JPEG, PNG, WebP, AVIF or HEIC image.');
 $('metadata-import').disabled=!ready||running||!api?.openMetadataSidecar;
 $('metadata-save-embedded').disabled=!ready||running||item.format!=='jpg'||!api?.saveMetadataEmbedded;
}
function updateMetadataControls(){
 const active=workspaceMode==='metadata';$('metadata-controls').hidden=!active;
 if(active)for(const id of ['image-format-controls','video-controls','trace-controls','background-section','compression-controls','advanced-settings','quick-panel','output-controls','replace-warning'])$(id).hidden=true;
}
const traceControls = () => normalizeTraceOptions({
  mode:$('trace-mode').value, colors:$('trace-colors').value,
  smoothing:$('trace-smoothing').value,corners:$('trace-corners').value,
  cleanup:$('trace-cleanup').value,resolution:$('trace-resolution').value
});
function vectorViewScale(doc){
  const stage=$('preview-stage'),compact=!!stage.closest('.convert-inspect');
  const paddingX=compact?24:84,paddingY=compact?24:76;
  return Math.min(Math.max(1,stage.clientWidth-paddingX)/Math.max(1,doc.boxWidth),
    Math.max(1,stage.clientHeight-paddingY)/Math.max(1,doc.boxHeight))*previewZoom;
}
function showPreviewImage(id,url,format){
  const image=$(id);
  image.dataset.vector=String(format==='svg');
  image.src=url;
}
function renderZoom(){
  // Resize the actual SVG image viewport, rather than magnifying a cached
  // compositor texture. Both comparison layers share the same geometry.
  const stage=$('preview-stage');
  stage.style.setProperty('--preview-extent',String(previewZoom*100)+'%');
  stage.style.setProperty('--preview-scale',String(previewZoom));
  stage.style.setProperty('--preview-left','calc('+String((1-previewZoom)*50)+'% + '+previewX+'px)');
  stage.style.setProperty('--preview-top','calc('+String((1-previewZoom)*50)+'% + '+previewY+'px)');
  if(editorSvg){
    const doc=currentVectorEditor();
    if(doc){
      const scale=vectorViewScale(doc);
      editorSvg.querySelectorAll('.vector-point-handle').forEach(circle=>{
        const size=circle.classList.contains('anchor')?4.25:3.1;
        circle.setAttribute('r',String(Math.min(80,size/Math.max(.0001,scale))));
      });
    }
  }
  $('zoom-value').textContent=Math.round(previewZoom*100)+'%';
  const enabled=previewPanMode&&previewZoom>1;
  $('zoom-pan').disabled=previewZoom===1;
  $('zoom-pan').classList.toggle('selected',enabled);
  $('zoom-pan').setAttribute('aria-pressed',String(enabled));
  $('preview-stage').classList.toggle('pan-mode',enabled);
}
function setZoom(value){
  previewZoom=Math.max(1,Math.min(8,Math.round(value*4)/4));
  if(previewZoom===1){previewX=0;previewY=0;previewPanMode=false;}
  renderZoom();
}
function limitPan(){
  const stage=$('preview-stage');
  const maxX=stage.clientWidth*(previewZoom-1)/2;
  const maxY=stage.clientHeight*(previewZoom-1)/2;
  previewX=Math.max(-maxX,Math.min(maxX,previewX));
  previewY=Math.max(-maxY,Math.min(maxY,previewY));
}
const defaultOutput=item=>['heic','heif'].includes(item?.format)?'png':item?.format;
const MIME={heic:'image/png',heif:'image/png',jpg:'image/jpeg',png:'image/png',svg:'image/svg+xml',webp:'image/webp',avif:'image/avif',ico:'image/x-icon'};
const workspaceCopy={compress:['Compress','Compression'],convert:['Convert','Conversion'],vectorize:['Vectorize','Vectorization'],metadata:['Metadata','Metadata editor'],video:['Video','Video compression']};
const preferredFormats={compress:'webp',convert:'png',vectorize:'svg',metadata:'png',video:'webp'};
// The input formats are intentionally shared, including SVG. These lists only
// restrict OUTPUT choices, so SVG -> PNG/JPEG/WebP/AVIF remains possible in Convert.
const outputFormats={
  compress:['original','webp','jpg','png','avif','ico'],
  video:['original','webp','jpg','png','avif'],
  convert:['webp','jpg','png','avif','ico'],
  metadata:['png'],
  vectorize:['svg']
};
const optionLabels=new Map([...$('format').options].map(option=>[option.value,option.textContent]));
function availableFormats(){return activeRecipe&&workspaceMode==='compress'?[...outputFormats.compress,'svg']:outputFormats[workspaceMode];}
function syncOutputFormats(){
  const values=mode()==='replace'?['original']:availableFormats();
  const requested=mode()==='replace'?'original':preferredFormats[workspaceMode];
  $('format').replaceChildren(...values.map(value=>new Option(optionLabels.get(value),value)));
  $('format').value=values.includes(requested)?requested:values[0];
  $('format').disabled=mode()==='replace';
  $('format').onchange();
}
function selectedItem(){return items.find(item=>item.id===selectedId)||null;}
function ensureToolSelection(){
  if(!guided||!guide||!guide.hidden||loadingPreviewRecipe||editingIds||planReview)return;
  const eligible=eligibleItems();if(!eligible.includes(selectedItem()))selectItem(eligible[0]||null);
}
function eligibleItems(){
  if(planReview)return items.filter(item=>batchPlans.has(item.id));
  const scope=editingIds?items.filter(item=>editingIds.has(item.id)):items;
  if(activeRecipe&&workspaceMode!=='metadata')return scope.filter(item=>matchesRecipe(item,activeRecipe));
  return scope.filter(item => workspaceMode==='metadata' ? metadataEligible(item) : item.kind==='metadata' ? false : workspaceMode==='video' ? item.kind==='video' :
    workspaceMode==='compress' ? true : item.kind!=='video');
}
const VIDEO_COMPAT={
  mp4:['h264','hevc','av1'],mkv:['h264','hevc','av1','vp9'],
  mov:['h264','hevc'],webm:['vp9','av1'],gif:['gif']
};
function updateVideoChoices(preferContainer=false){
  const available=new Set(Object.entries(videoEngineCodecs)
    .filter(([,v])=>Array.isArray(v)&&v.length).map(([k])=>k));
  const codec=$('video-codec');
  if(preferContainer){const supported=VIDEO_COMPAT[$('video-format').value]||[];const choices=supported.filter(v=>!videoEngineReady||available.has(v));if(choices.length&&!choices.includes(codec.value))codec.value=choices[0];}
  for(const option of codec.options)option.disabled=videoEngineReady&&!available.has(option.value);
  if(videoEngineReady&&!available.has(codec.value)){
    const preferred=['h264','hevc','av1','vp9','gif'].find(c=>available.has(c));
    if(preferred)codec.value=preferred;
  }
  const supported=Object.keys(VIDEO_COMPAT)
    .filter(format=>VIDEO_COMPAT[format].includes(codec.value));
  for(const option of $('video-format').options)option.disabled=videoEngineReady&&!VIDEO_COMPAT[option.value].some(v=>available.has(v));
  if(!supported.includes($('video-format').value))
    $('video-format').value=supported.includes('mp4')?'mp4':supported[0];
}
$('video-codec').onchange=()=>{updateVideoChoices(false);queuePreview();};
$('video-format').onchange=()=>{updateVideoChoices(true);queuePreview();};
$('video-preset').onchange=queuePreview;
function updateVideoControls(){
  const visible=workspaceMode==='video' ||
    (workspaceMode==='compress' && (activeRecipe?mediaRules(activeRecipe).videos:items.some(item=>item.kind==='video')));
  $('video-controls').hidden=!visible;
  const imageScope=eligibleItems().some(i=>i.kind==='image');
  const videoOnly=workspaceMode==='video'||(workspaceMode==='compress'&&visible&&items.length>0&&!imageScope);
  $('image-format-controls').hidden=videoOnly||workspaceMode==='metadata';
  if(videoOnly)for(const id of ['trace-controls','background-section','compression-controls','advanced-settings'])$(id).hidden=true;

}
async function refreshVideoEngine(){
  if(!api?.getVideoEngine)return;
  try{
    const result=await api.getVideoEngine();
    videoEngineReady=!!result.available;
    videoEngineVersion=result.version||'';
    videoEngineCodecs=result.codecs||{};
    updateVideoChoices();updateVideoControls();buttonState();
  }catch(e){
    videoEngineReady=false;videoEngineVersion='';videoEngineCodecs={};
    notice('Video compression is unavailable.');buttonState();
  }
}
if(api?.onVideoProgress)api.onVideoProgress(({id,percent})=>{
  if(!currentVideoProgress || currentVideoProgress.id!==id || !running)return;
  const value=Math.max(0,Math.min(100,Number(percent)||0));
  const item=items.find(entry=>entry.id===id);
  if(item)updateItem(item,'Encoding '+Math.round(value)+'%','working');
  $('progress').value=(currentVideoProgress.processed+value/100)/currentVideoProgress.total*100;
  $('progress-text').textContent='Compressing video · '+Math.round(value)+'%';
});
function releasePreviewUrls(){
  if(previewOriginalUrl)URL.revokeObjectURL(previewOriginalUrl);
  if(previewResultUrl)URL.revokeObjectURL(previewResultUrl);
  previewOriginalUrl=previewResultUrl=null;
}
function stopPreview(){
  ++previewVersion;clearTimeout(previewTimer);
  if(previewWorker){previewWorker.terminate();previewWorker=null;}
}

async function sourceSha256(data){
  const digest=await crypto.subtle.digest('SHA-256',data);
  return [...new Uint8Array(digest)].map(n=>n.toString(16).padStart(2,'0')).join('');
}
function vectorSignature(){
  return JSON.stringify({
    detail:$('trace-detail').value, options:traceControls(),
    removeBackground:$('remove-bg').checked, tolerance:$('bg-tolerance').value,
    area:document.querySelector('[name="bg-mode"]:checked').value,
    background:$('bg-color-source').value==='manual' ? $('bg-color').value : null,
    resize:$('resize').checked ? [$('max-size').value,currentResizeRecipe()] : null
  });
}
function currentVectorEditor(item=selectedItem()){
  if (!item || !item.vectorEditor || item.vectorEditor.signature!==vectorSignature() || ($('format').value!=='svg'&& !($('format').value==='original'&&item.format==='svg'))) return null;
  return item.vectorEditor.doc;
}
function closeVectorEditor(){
  editorActive=false;editorPending=false;editorSelection=null;
  editorPointMode=false;editorPointSelection=null;editorPointDrag=null;inspectorPage=0;
  editorMoveMode=false;editorShapeDrag=null;
  backgroundColorPick=false;$('preview-stage').classList.remove('source-color-picker');
  editorInsertMode=false;editorColorPick=false;
  $('preview-stage').classList.remove('picking-source-color');
  sampleCanvas=null;sampleContext=null;sampleImageId=null;
  $('vector-source-overlay').hidden=true;
  $('vector-source-overlay').removeAttribute('src');
  $('vector-overlay-toggle').checked=false;
  $('vector-overlay-opacity').disabled=true;
  $('vector-overlay-opacity').value='30';
  $('vector-overlay-percent').textContent='30%';
  inspectorBoundsCache.clear();
  // Bulk actions are opt-in per editing session; never carry them to a new file.
  $('vector-match-colors').checked=false;
  $('vector-snap-toggle').checked=true;
  $('vector-only-small').checked=false;
  if(editorSvg){editorSvg.remove();editorSvg=null;}
  $('vector-edit-toolbar').hidden=true;
  $('vector-palette').hidden=true;
  $('vector-inspector').hidden=true;
  $('vector-point-help').hidden=true;
  $('vector-point-mode').setAttribute('aria-pressed','false');
  $('vector-move-mode').setAttribute('aria-pressed','false');
  $('preview-stage').classList.remove('editing-vector');
  $('preview-stage').classList.toggle('result-only', $('result-view').classList.contains('selected'));
  $('result-img').hidden=!previewResultUrl;
}
function renderVectorPalette() {
  const doc=currentVectorEditor();
  const target=$('vector-palette-swatches');
  target.replaceChildren();
  if(!doc || !editorActive)return;
  const selectedFill=doc.shapes.find(shape=>shape.id===editorSelection)?.fill;
  for(const {fill,count,shapeId} of vectorPalette(doc)){
    const button=document.createElement('button');
    button.type='button';button.className='vector-palette-swatch';
    button.title=fill+' · '+count+' shape'+(count===1?'':'s');
    button.setAttribute('aria-label',button.title);
    button.setAttribute('aria-pressed',String(selectedFill===fill));
    button.classList.toggle('active',selectedFill===fill);
    const swatch=document.createElement('span');
    swatch.className='vector-swatch-dot';
    swatch.style.backgroundColor=fill;
    const label=document.createElement('span');
    label.textContent=fill;
    const number=document.createElement('small');
    number.textContent=String(count);
    button.append(swatch,label,number);
    button.onclick=()=>selectEditorShape(shapeId);
    target.append(button);
  }
}
function editorToolbar(){
  const doc=currentVectorEditor();
  const shape=doc?.shapes.find(s=>s.id===editorSelection && !s.hidden);
  const visible=doc?.shapes.filter(s=>!s.hidden)||[];
  const position=shape ? visible.indexOf(shape)+1 : 0;
  $('vector-edit-label').textContent=shape ? 'Shape '+position+' of '+visible.length
    : visible.length ? 'Select a shape · '+visible.length+' available' : 'No visible shapes';
  $('vector-shape-color').disabled=!shape;
  $('vector-shape-hex').disabled=!shape;
  if(shape){
    $('vector-shape-color').value=shape.fill;
    $('vector-shape-hex').value=shape.fill;
  }
  $('vector-delete-shape').disabled=!shape;
  $('vector-undo').disabled=!doc?.undoStack.length;
  $('vector-redo').disabled=!doc?.redoStack.length;
  $('vector-reset').disabled=!doc || !hasVectorEdits(doc);
  $('vector-match-colors').disabled=!shape;
  $('vector-move-mode').disabled=!shape;
  $('vector-snap-toggle').disabled=!shape || !editorMoveMode;
  $('vector-move-mode').classList.toggle('selected',editorMoveMode);
  $('vector-move-mode').setAttribute('aria-pressed',String(editorMoveMode));
  $('vector-point-mode').disabled=!shape;
  $('vector-point-mode').classList.toggle('selected',editorPointMode);
  $('vector-point-mode').setAttribute('aria-pressed',String(editorPointMode));
  $('vector-point-help').hidden=!editorPointMode;
  $('vector-add-point').disabled=!shape||!editorPointMode;
  $('vector-add-point').classList.toggle('selected',editorInsertMode);
  $('vector-add-point').setAttribute('aria-pressed',String(editorInsertMode));
  $('vector-remove-point').disabled=!shape||!editorPointMode||!editorPointSelection||
    editorPointSelection.role!=='anchor'||editorPointSelection.index===0;
  const segmentSelected=!!shape&&editorPointMode&&editorPointSelection?.role==='anchor'&&
    editorPointSelection.index>0;
  $('vector-straight').disabled=!segmentSelected;
  $('vector-curve').disabled=!segmentSelected;
  $('vector-optimize').disabled=!doc||!doc.shapes.some(s=>!s.hidden);
  $('vector-eyedropper').disabled=!shape;
  $('vector-eyedropper').classList.toggle('selected',editorColorPick);
  $('vector-eyedropper').setAttribute('aria-pressed',String(editorColorPick));
}

function shapeInspectorBounds(shape) {
  const cached=inspectorBoundsCache.get(shape.id);
  if(cached?.d===shape.d)return cached.bounds;
  let bounds;
  try{bounds=vectorPathBounds(shape.d);}
  catch{
    const doc=currentVectorEditor();
    bounds={x:0,y:0,width:doc?.boxWidth||0,height:doc?.boxHeight||0};
  }
  inspectorBoundsCache.set(shape.id,{d:shape.d,bounds});
  return bounds;
}
function inspectorShapes(){
  const doc=currentVectorEditor();
  if(!doc)return [];
  const small=$('vector-only-small').checked;
  // Relative thresholds keep tiny glyphs discoverable even in large wordmarks.
  const threshold=Math.max(4,Math.max(doc.boxWidth,doc.boxHeight)*.075);
  return doc.shapes.filter(shape=>{
    if(shape.hidden)return false;
    if(!small)return true;
    const b=shapeInspectorBounds(shape);
    return Math.max(b.width,b.height)<=threshold;
  });
}
function selectEditorShape(id,focus=false){
  const doc=currentVectorEditor();
  if(!doc || (id && !doc.shapes.some(s=>s.id===id&&!s.hidden)))return;
  if(editorSelection!==id)editorPointSelection=null;
  editorSelection=id;
  const entries=inspectorShapes();
  const index=entries.findIndex(shape=>shape.id===id);
  if(index>=0)inspectorPage=Math.floor(index/INSPECTOR_PAGE_SIZE);
  renderShapeOverlay();
  if(focus)focusEditorShape();
}
function nextEditorShape(direction){
  const entries=inspectorShapes();
  if(!entries.length)return;
  const i=entries.findIndex(shape=>shape.id===editorSelection);
  const next=i<0?(direction>0?0:entries.length-1):(i+direction+entries.length)%entries.length;
  selectEditorShape(entries[next].id,true);
}
function focusEditorShape(){
  if(!editorSvg || !editorSelection)return;
  const path=editorSvg.querySelector('path[data-chomp-shape="'+editorSelection+'"]');
  if(!path)return;
  setZoom(1);
  const bounds=path.getBBox();
  const matrix=editorSvg.getScreenCTM();
  const stage=$('preview-stage').getBoundingClientRect();
  if(!matrix || !stage.width || !stage.height)return;
  const pixelScale=Math.hypot(matrix.a,matrix.b);
  if(!pixelScale)return;
  const zoom=Math.max(1.5,Math.min(8,.65*Math.min(
    stage.width/(Math.max(1,bounds.width)*pixelScale),
    stage.height/(Math.max(1,bounds.height)*pixelScale)
  )));
  const midpoint=editorSvg.createSVGPoint();
  midpoint.x=bounds.x+bounds.width/2;
  midpoint.y=bounds.y+bounds.height/2;
  const center=midpoint.matrixTransform(matrix);
  setZoom(zoom);
  previewX=(stage.left+stage.width/2-center.x)*previewZoom;
  previewY=(stage.top+stage.height/2-center.y)*previewZoom;
  limitPan();renderZoom();
}
function renderShapeInspector(){
  const target=$('vector-inspector-list');
  target.replaceChildren();
  if(!editorActive)return;
  const entries=inspectorShapes();
  const pageCount=Math.max(1,Math.ceil(entries.length/INSPECTOR_PAGE_SIZE));
  inspectorPage=Math.max(0,Math.min(inspectorPage,pageCount-1));
  $('vector-inspector-count').textContent=entries.length+' shapes';
  $('vector-inspector-page').textContent=(inspectorPage+1)+' / '+pageCount;
  $('vector-inspector-back').disabled=inspectorPage===0;
  $('vector-inspector-forward').disabled=inspectorPage===pageCount-1;
  $('vector-shape-prev').disabled=!entries.length;
  $('vector-shape-next').disabled=!entries.length;
  $('vector-shape-focus').disabled=!editorSelection;
  const from=inspectorPage*INSPECTOR_PAGE_SIZE;
  for(let i=from;i<Math.min(entries.length,from+INSPECTOR_PAGE_SIZE);i++){
    const shape=entries[i];
    const bounds=shapeInspectorBounds(shape);
    const item=document.createElement('button');
    item.type='button';
    item.className='vector-inspector-item';
    item.setAttribute('role','option');
    item.setAttribute('aria-selected',String(shape.id===editorSelection));
    item.classList.toggle('selected',shape.id===editorSelection);
    const swatch=document.createElement('span');
    swatch.className='vector-swatch-dot';
    swatch.style.backgroundColor=shape.fill;
    const name=document.createElement('strong');
    name.textContent='Shape '+(Number(shape.id.slice(1))+1);
    const dimensions=document.createElement('small');
    dimensions.textContent=Math.round(bounds.width)+' × '+Math.round(bounds.height);
    item.append(swatch,name,dimensions);
    item.title='Select and zoom to shape '+(Number(shape.id.slice(1))+1);
    item.onclick=()=>selectEditorShape(shape.id,true);
    target.append(item);
  }
}


function updateSourceOverlay(){
  const visible=editorActive && $('vector-overlay-toggle').checked && !!previewOriginalUrl;
  const img=$('vector-source-overlay');
  if(visible && img.src!==previewOriginalUrl)showPreviewImage('vector-source-overlay',previewOriginalUrl,selectedItem()?.format);
  img.hidden=!visible;
  img.style.opacity=String(Number($('vector-overlay-opacity').value)/100);
  $('vector-overlay-opacity').disabled=!editorActive || !$('vector-overlay-toggle').checked;
  $('vector-overlay-percent').textContent=$('vector-overlay-opacity').value+'%';
}
function getLocalPoint(svg,clientX,clientY){
  const matrix=svg.getScreenCTM();
  if(!matrix)throw new Error('Preview coordinates unavailable.');
  const p=svg.createSVGPoint();
  p.x=clientX;p.y=clientY;
  return p.matrixTransform(matrix.inverse());
}
async function ensureSourceCanvas(){
  const item=selectedItem(),image=$('original-img');
  if(!item || !image.src)throw new Error('Choose an image before sampling colors.');
  if(sampleContext && sampleImageId===item.id)return {canvas:sampleCanvas,ctx:sampleContext};
  if(!image.complete || !image.naturalWidth)await image.decode();
  const factor=Math.min(1,Math.sqrt(3_000_000/(image.naturalWidth*image.naturalHeight)));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(image.naturalWidth*factor));
  canvas.height=Math.max(1,Math.round(image.naturalHeight*factor));
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  if(!ctx)throw new Error('Unable to sample source image colors.');
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(image,0,0,canvas.width,canvas.height);
  sampleCanvas=canvas;sampleContext=ctx;sampleImageId=item.id;
  return {canvas,ctx};
}
async function sampleSourcePixel(fractionX,fractionY){
  const {canvas,ctx}=await ensureSourceCanvas();
  if(!Number.isFinite(fractionX)||!Number.isFinite(fractionY)||
     fractionX<0||fractionY<0||fractionX>=1||fractionY>=1)
    throw new Error('Click within the source image to sample a color.');
  const x=Math.max(0,Math.min(canvas.width-1,Math.floor(fractionX*canvas.width)));
  const y=Math.max(0,Math.min(canvas.height-1,Math.floor(fractionY*canvas.height)));
  const [r,g,b,a]=ctx.getImageData(x,y,1,1).data;
  if(a<8)throw new Error('That source pixel is transparent.');
  return '#'+[r,g,b].map(n=>n.toString(16).padStart(2,'0')).join('');
}
function stageImageFractions(x,y){
  // The original preview uses object-fit: contain with fixed inner padding.
  const img=$('original-img');
  const rect=img.getBoundingClientRect();
  const style=getComputedStyle(img);
  const pl=parseFloat(style.paddingLeft)||0,pr=parseFloat(style.paddingRight)||0;
  const pt=parseFloat(style.paddingTop)||0,pb=parseFloat(style.paddingBottom)||0;
  const width=Math.max(1,rect.width-pl-pr),height=Math.max(1,rect.height-pt-pb);
  const naturalW=img.naturalWidth,naturalH=img.naturalHeight;
  if(!naturalW || !naturalH)throw new Error('Original preview is still rendering.');
  const factor=Math.min(width/naturalW,height/naturalH);
  const scaledW=naturalW*factor,scaledH=naturalH*factor;
  const left=rect.left+pl+(width-scaledW)/2;
  const top=rect.top+pt+(height-scaledH)/2;
  return [(x-left)/scaledW,(y-top)/scaledH];
}
async function sampleEditorColor(event,svg){
  const doc=currentVectorEditor();
  if(!doc)return;
  const local=getLocalPoint(svg,event.clientX,event.clientY);
  const fractionX=local.x/doc.boxWidth,fractionY=local.y/doc.boxHeight;
  const color=await sampleSourcePixel(fractionX,fractionY);
  editorColorPick=false;
  $('preview-stage').classList.remove('picking-source-color');
  applySelectedFill(color);
  editorToolbar();
  notice('Sampled '+color+' from the original image.');
}
function refreshPointButtons(){
  const node=editorPointSelection;
  const doc=currentVectorEditor();
  const shape=doc?.shapes.find(s=>s.id===editorSelection && !s.hidden);
  const anchor=!!shape && editorPointMode && node?.role==='anchor';
  $('vector-remove-point').disabled=!anchor || node.index===0;
  $('vector-straight').disabled=!anchor || node.index===0;
  $('vector-curve').disabled=!anchor || node.index===0;
}

function renderSelectedPathPoints(svg,shape){
  if(!editorPointMode || !shape)return;
  let points;
  try{points=vectorPathPoints(shape.d,480);}
  catch{points={nodes:[],tooMany:true};}
  const group=document.createElementNS(SVG_NS,'g');
  group.classList.add('vector-points');
  if(points.tooMany){
    $('vector-point-help').textContent='This path has too many points to display. Try less detail or higher cleanup.';
    svg.append(group);return;
  }
  $('vector-point-help').textContent='Drag anchors or Bézier handles to reshape this path. Arrow keys nudge the selected point.';
  const doc=currentVectorEditor();
  const scale=vectorViewScale(doc);
  const guides=document.createElementNS(SVG_NS,'g');
  guides.classList.add('vector-point-guides');
  const nodes=points.nodes;
  for(let i=0;i<nodes.length;i++){
    const node=nodes[i];
    if(node.role==='anchor')continue;
    const target=node.role==='control1'
      ? [...nodes.slice(0,i)].reverse().find(candidate=>candidate.role==='anchor')
      : nodes.slice(i+1).find(candidate=>candidate.role==='anchor');
    if(!target)continue;
    const guide=document.createElementNS(SVG_NS,'line');
    guide.setAttribute('x1',target.x);guide.setAttribute('y1',target.y);
    guide.setAttribute('x2',node.x);guide.setAttribute('y2',node.y);
    guides.append(guide);
  }
  group.append(guides);
  for(const node of points.nodes){
    const circle=document.createElementNS(SVG_NS,'circle');
    circle.classList.add('vector-point-handle',node.role==='anchor'?'anchor':'control');
    circle.setAttribute('cx',node.x);circle.setAttribute('cy',node.y);
    circle.setAttribute('r',String(Math.min(80,(node.role==='anchor'?4.25:3.1)/Math.max(.0001,scale))));
    circle.setAttribute('data-node-index',String(node.index));
    circle.setAttribute('data-node-role',node.role);
    circle.setAttribute('aria-label',node.role+' '+node.index);
    if(editorPointSelection && node.index===editorPointSelection.index &&
       node.role===editorPointSelection.role)circle.classList.add('active');
    circle.addEventListener('pointerdown',event=>{
      if(event.button!==0)return;
      event.stopPropagation();event.preventDefault();
      editorPointSelection={index:node.index,role:node.role};
      refreshPointButtons();
      editorPointDrag={
        pointerId:event.pointerId,shapeId:shape.id,original:shape.d,
        current:shape.d,index:node.index,role:node.role,circle,
        path:svg.querySelector('path[data-chomp-shape="'+shape.id+'"]')
      };
      svg.setPointerCapture(event.pointerId);
      circle.classList.add('active');
    });
    group.append(circle);
  }
  svg.append(group);
}

function updateVectorPointDrag(event){
  const drag=editorPointDrag,svg=editorSvg;
  if(!drag||drag.pointerId!==event.pointerId||!svg)return;
  try{
    const point=getLocalPoint(svg,event.clientX,event.clientY);
    const d=moveVectorPathPoint(drag.original,drag.index,drag.role,point.x,point.y);
    drag.current=d;drag.path?.setAttribute('d',d);
    drag.circle?.setAttribute('cx',String(point.x));
    drag.circle?.setAttribute('cy',String(point.y));
  }catch{ /* Invalid out-of-bounds positions are ignored. */ }
  event.preventDefault();
}
function finishVectorPointDrag(event,commit=true){
  const drag=editorPointDrag;
  if(!drag||drag.pointerId!==event.pointerId)return;
  editorPointDrag=null;
  const doc=currentVectorEditor();
  if(commit && doc && drag.current!==drag.original &&
      modifyVectorShape(doc,drag.shapeId,{d:drag.current})){
    afterShapeEdit();
  }else renderShapeOverlay();
  event.preventDefault();
}
window.addEventListener('pointermove',updateVectorPointDrag,true);
window.addEventListener('pointerup',event=>finishVectorPointDrag(event,true),true);
window.addEventListener('pointercancel',event=>finishVectorPointDrag(event,false),true);
function updateVectorShapeDrag(event){
  const drag=editorShapeDrag;
  if(!drag || event.pointerId!==drag.pointerId)return;
  const point=getLocalPoint(drag.svg,event.clientX,event.clientY);
  let dx=point.x-drag.start.x,dy=point.y-drag.start.y;
  let guides=[];
  if($('vector-snap-toggle').checked && !event.altKey) {
    const matrix=drag.svg.getScreenCTM();
    const scale=matrix ? Math.hypot(matrix.a,matrix.b) : 1;
    const snap=snapShapeTranslation(drag.bounds,drag.others,drag.document,dx,dy,
      Math.min(20,8/Math.max(.0001,scale)));
    dx=snap.dx;dy=snap.dy;guides=snap.guides;
  }
  const lines=drag.svg.querySelector('.vector-snap-guides');
  if(lines){
    lines.replaceChildren();
    for(const guide of guides){
      const line=document.createElementNS(SVG_NS,'line');
      if(guide.axis==='x'){
        line.setAttribute('x1',guide.position);line.setAttribute('x2',guide.position);
        line.setAttribute('y1','0');line.setAttribute('y2',drag.document.height);
      }else{
        line.setAttribute('y1',guide.position);line.setAttribute('y2',guide.position);
        line.setAttribute('x1','0');line.setAttribute('x2',drag.document.width);
      }
      lines.append(line);
    }
  }
  // Avoid invalid SVG path coordinates while moving very large artwork.
  if(drag.bounds.x+dx < -32768 || drag.bounds.x+drag.bounds.width+dx > 32768 ||
     drag.bounds.y+dy < -32768 || drag.bounds.y+drag.bounds.height+dy > 32768)return;
  drag.dx=dx;drag.dy=dy;
  drag.path.setAttribute('transform','translate('+dx+' '+dy+')');
  event.preventDefault();
}
function finishVectorShapeDrag(event,commit=true){
  const drag=editorShapeDrag;
  if(!drag || event.pointerId!==drag.pointerId)return;
  editorShapeDrag=null;
  drag.svg.classList.remove('dragging-vector');
  if(commit && (Math.abs(drag.dx)>.005 || Math.abs(drag.dy)>.005)){
    try{
      const d=translateVectorPath(drag.original,drag.dx,drag.dy);
      const doc=currentVectorEditor();
      if(doc && modifyVectorShape(doc,drag.shapeId,{d})){
        afterShapeEdit();event.preventDefault();return;
      }
    }catch(error){notice(error.message);}
  }
  renderShapeOverlay();
  event.preventDefault();
}
window.addEventListener('pointermove',updateVectorShapeDrag,true);
window.addEventListener('pointerup',event=>finishVectorShapeDrag(event,true),true);
window.addEventListener('pointercancel',event=>finishVectorShapeDrag(event,false),true);
function renderShapeOverlay(){
  if(editorSvg){editorSvg.remove();editorSvg=null;}
  if(!editorActive)return;
  const doc=currentVectorEditor();
  if(!doc)return;
  const svg=document.createElementNS(SVG_NS,'svg');
  svg.classList.add('vector-edit-svg');
  svg.classList.toggle('moving-vector',editorMoveMode);
  svg.setAttribute('viewBox','0 0 '+doc.boxWidth+' '+doc.boxHeight);
  svg.setAttribute('preserveAspectRatio','xMidYMid meet');
  svg.setAttribute('aria-label','Select a vector shape to change its color or remove it');
  if(doc.gradient){
    const defs=document.createElementNS(SVG_NS,'defs');
    for(const [id,paint] of Object.entries(doc.gradients||{'chomp-gradient':doc.gradient})){
      const radial=paint.type==='radial',g=document.createElementNS(SVG_NS,radial?'radialGradient':'linearGradient');
      g.setAttribute('id',id);g.setAttribute('gradientUnits','userSpaceOnUse');
      for(const k of (radial?['cx','cy','r']:['x1','y1','x2','y2']))g.setAttribute(k,String(paint[k]));
      for(const entry of paint.stops){const stop=document.createElementNS(SVG_NS,'stop');stop.setAttribute('offset',String(entry.offset));stop.setAttribute('stop-color',entry.color);g.append(stop);}
      defs.append(g);
    }
    svg.append(defs);
  }
  for(const shape of doc.shapes){
    if(shape.hidden)continue;
    const path=document.createElementNS(SVG_NS,'path');
    path.setAttribute('d',shape.d);
    path.setAttribute('fill',shape.gradient?'url(#'+(shape.gradientId||'chomp-gradient')+')':shape.fill);
    path.setAttribute('fill-rule','evenodd');
    if(shape.opacity!==null)path.setAttribute('fill-opacity',String(shape.opacity));
    path.setAttribute('data-chomp-shape',shape.id);
    if(shape.id===editorSelection)path.classList.add('selected-vector-shape');
    svg.append(path);
  }
  const chosen=doc.shapes.find(shape=>shape.id===editorSelection && !shape.hidden);
  if(editorMoveMode && chosen) {
    svg.addEventListener('pointerdown',event=>{
      if(event.button!==0 || editorPointMode || editorInsertMode || editorColorPick ||
         (previewPanMode && previewZoom>1))return;
      // Empty preview space is a valid drag handle for very small shapes.
      // Clicking a different painted shape still selects that shape normally.
      const hit=event.target.closest('path[data-chomp-shape]');
      if(hit && hit.getAttribute('data-chomp-shape')!==editorSelection)return;
      const path=svg.querySelector('path.selected-vector-shape');
      if(!path)return;
      const start=getLocalPoint(svg,event.clientX,event.clientY);
      editorShapeDrag={pointerId:event.pointerId,shapeId:chosen.id,
        original:chosen.d,dx:0,dy:0,start,path,svg,
        bounds:vectorPathBounds(chosen.d),
        document:{width:doc.boxWidth,height:doc.boxHeight},
        others:doc.shapes.filter(shape=>!shape.hidden && shape.id!==chosen.id)
          .map(shape=>shapeInspectorBounds(shape))};
      svg.setPointerCapture(event.pointerId);
      svg.classList.add('dragging-vector');
      event.preventDefault();
    });
  }
  if(editorMoveMode){
    const guides=document.createElementNS(SVG_NS,'g');
    guides.classList.add('vector-snap-guides');svg.append(guides);
  }
  renderSelectedPathPoints(svg,chosen);
  svg.addEventListener('click',event=>{
    if(previewPanMode && previewZoom>1)return;
    if(event.target.closest('circle[data-node-index]'))return;
    if(editorColorPick){
      sampleEditorColor(event,svg).catch(e=>notice(e.message));
      return;
    }
    const path=event.target.closest('path[data-chomp-shape]');
    if(editorInsertMode){
      if(path && path.getAttribute('data-chomp-shape')!==editorSelection){
        notice('Select that shape first, then insert a point on its outline.');
        return;
      }
      // Permit clicks just outside a thin stroke: the nearest segment is
      // still checked against a small screen-pixel distance below.
      try{
        const local=getLocalPoint(svg,event.clientX,event.clientY);
        const selected=currentVectorEditor()?.shapes.find(s=>s.id===editorSelection);
        const nearest=nearestVectorPathSegment(selected.d,local.x,local.y);
        const matrix=svg.getScreenCTM();
        const screenDistance=nearest?.distance * (matrix?Math.hypot(matrix.a,matrix.b):1);
        if(!nearest || screenDistance>14)
          throw new Error('Click closer to the selected path outline.');
        const d=insertVectorPathPoint(selected.d,nearest.index,nearest.t);
        if(modifyVectorShape(currentVectorEditor(),selected.id,{d})){
          editorPointSelection={index:nearest.index,role:'anchor'};
          editorInsertMode=false;
          afterShapeEdit();
        }
      }catch(e){notice(e.message);}
      return;
    }
    if((editorPointMode || editorMoveMode) && event.target===svg)return;
    selectEditorShape(path?.getAttribute('data-chomp-shape')||null);
  });
  editorSvg=svg;
  $('result-layer').append(svg);
  $('result-img').hidden=true;
  renderZoom();editorToolbar();renderVectorPalette();renderShapeInspector();
  updateSourceOverlay();
}
function editedSvgBytes(doc){
  return new TextEncoder().encode(serializeVectorDocument(doc));
}
function refreshEditedPreview(){
  const doc=currentVectorEditor();
  if(!doc)return;
  const data=editedSvgBytes(doc);
  if(previewResultUrl)URL.revokeObjectURL(previewResultUrl);
  previewResultUrl=URL.createObjectURL(new Blob([data],{type:'image/svg+xml'}));
  showPreviewImage('result-img',previewResultUrl,'svg');
  $('result-img').hidden=editorActive;
  $('metric-output').textContent=bytes(data.byteLength);
  const item=selectedItem();
  const percent=Math.round((1-data.byteLength/item.size)*100);
  $('metric-savings').textContent=percent>=0 ? percent+'% smaller' : Math.abs(percent)+'% larger';
  $('preview-status').textContent=hasVectorEdits(doc) ? 'Edited · ready' : 'Editable preview ready';
  if(editorActive)renderShapeOverlay();
}
function openShapeEditor(){
  const item=selectedItem();
  if(!item || running || scanning || editorPending || workspaceMode!=='vectorize' ||
     $('format').value!=='svg' || (item.format==='svg' && !item.canEditSvg) ||
     item.size>32*1024*1024)return;
  if(!currentVectorEditor(item)){
    editorPending=true;buttonState();queuePreview();return;
  }
  editorActive=true;editorPending=false;editorSelection=null;
  $('preview-stage').classList.add('editing-vector');
  $('preview-stage').classList.add('result-only');
  $('vector-edit-toolbar').hidden=false;
  $('vector-palette').hidden=false;
  $('vector-inspector').hidden=false;
  updateSourceOverlay();
  refreshEditedPreview();
  buttonState();
}
function afterShapeEdit(){
  const doc=currentVectorEditor();
  if(editorSelection && doc?.shapes.find(s=>s.id===editorSelection)?.hidden){
    editorSelection=null;editorPointMode=false;editorPointSelection=null;
    editorMoveMode=false;editorShapeDrag=null;
  }
  inspectorBoundsCache.clear();
  refreshEditedPreview();
}

function updateProvenanceBanner(item=selectedItem()){
  const result=item?.metadataInspection;
  const visible=!!result && item.kind!=='video' && item.format!=='svg' && workspaceMode!=='video' && (result.kinds.length>0||result.possibleProvenance);
  $('provenance-banner').hidden=!visible;
  if(!visible)return;
  $('provenance-label').textContent=result.possibleProvenance?'Possible provenance data found':'Metadata found';
  const parts=[...result.kinds];
  if(result.possibleProvenance)parts.push('Possible content credentials (not verified)');
  $('provenance-detail').textContent=parts.join(' · ')+(result.complete?'':' · Partial scan')+' — raster exports generally omit source metadata.';
}
let videoPreviewUrl=null,videoPreviewId=null,videoPreviewToken=0;
let videoComparisonUrls=[],videoComparisonKey=null,videoComparisonToken=0,videoComparisonPending=false;
function videoComparisonSettings(){return {format:$('video-format').value,codec:$('video-codec').value,preset:$('video-preset').value};}
function currentVideoComparisonKey(){return JSON.stringify([selectedId,videoComparisonSettings()]);}
function resetVideoComparison(){
 videoComparisonToken++;videoComparisonKey=null;videoComparisonPending=false;
 for(const id of ['video-compare-original','video-compare-result']){
   const video=$(id);video.onerror=null;video.pause();video.removeAttribute('src');video.load();
 }
 for(const url of videoComparisonUrls)URL.revokeObjectURL(url);videoComparisonUrls=[];
 $('video-comparison').hidden=true;$('video-compare-load').hidden=!api?.compareVideoPreview;$('video-compare-load').disabled=false;
 $('video-compare-note').textContent='';$('video-compare-play').textContent='Play both';
}
async function loadVideoComparison(){
 const item=selectedItem();if(!item||item.kind!=='video'||running||scanning||videoComparisonPending||!api?.compareVideoPreview)return;
 const settings=videoComparisonSettings(),key=currentVideoComparisonKey();
 resetVideoComparison();videoComparisonKey=key;videoComparisonPending=true;const token=++videoComparisonToken;
 $('video-compare-load').disabled=true;$('video-compare-note').textContent='Encoding an up-to-eight-second sample…';
 try{
   const result=await api.compareVideoPreview(item.id,settings);
   if(token!==videoComparisonToken||key!==currentVideoComparisonKey())return;
   $('video-source-player').pause();
   const players=[$('video-compare-original'),$('video-compare-result')];
   videoComparisonUrls=[result.original,result.encoded].map(data=>URL.createObjectURL(new Blob([data],{type:result.type})));
   players.forEach((player,i)=>{player.onerror=()=>{$('video-compare-note').textContent='Playback proxy unavailable. Try another codec; export remains available.';};player.src=videoComparisonUrls[i];});
   $('video-comparison').hidden=false;$('video-compare-load').hidden=true;
   $('video-compare-note').textContent=bytes(result.sampleBytes)+' encoded sample · up to 8 seconds · silent, scaled playback proxies · not a full-file size estimate';
 }catch(e){if(token===videoComparisonToken)$('video-compare-note').textContent=e.message||'Could not encode a comparison sample.';}
 finally{if(token===videoComparisonToken){videoComparisonPending=false;$('video-compare-load').disabled=false;}}
}
$('video-compare-load').onclick=loadVideoComparison;
$('video-compare-close').onclick=resetVideoComparison;
$('video-compare-play').onclick=async()=>{
 const a=$('video-compare-original'),b=$('video-compare-result');
 if(!a.paused||!b.paused){a.pause();b.pause();$('video-compare-play').textContent='Play both';return;}
 if(a.readyState<2||b.readyState<2)return;
 const start=Math.min(a.currentTime,b.currentTime);
 a.currentTime=b.currentTime=Number.isFinite(start)?start:0;
 try{await Promise.all([a.play(),b.play()]);$('video-compare-play').textContent='Pause both';}
 catch{a.pause();b.pause();$('video-compare-play').textContent='Play both';}
};
for(const id of ['video-compare-original','video-compare-result'])$(id).addEventListener('ended',()=>{$('video-compare-original').pause();$('video-compare-result').pause();$('video-compare-play').textContent='Play both';});
function resetVideoPreview(){
  resetVideoComparison();videoPreviewToken++;videoPreviewId=null;
  const player=$('video-source-player');player.onerror=null;player.pause();player.removeAttribute('src');player.load();player.hidden=true;
  if(videoPreviewUrl)URL.revokeObjectURL(videoPreviewUrl);videoPreviewUrl=null;
  $('video-preview-load').hidden=false;$('video-preview-load').disabled=false;$('video-preview-load').textContent='Preview video';$('video-preview-note').textContent='';
}
async function loadVideoPreview(clip=false){
  const item=selectedItem();if(!item||item.kind!=='video'||running||scanning||!api?.readVideoPreview)return;
  const token=++videoPreviewToken,player=$('video-source-player'),button=$('video-preview-load'),note=$('video-preview-note');
  button.disabled=true;note.textContent='Preparing local preview…';
  try{
    const result=await api.readVideoPreview(item.id,clip);if(token!==videoPreviewToken||selectedId!==item.id)return;
    if(videoPreviewUrl)URL.revokeObjectURL(videoPreviewUrl);videoPreviewUrl=URL.createObjectURL(new Blob([result.data],{type:result.type}));videoPreviewId=item.id;
    player.hidden=false;player.src=videoPreviewUrl;button.hidden=true;note.textContent=result.excerpt?'Silent preview · first 8 seconds of original':'Original video · not the encoded output';
    player.onerror=()=>{if(token!==videoPreviewToken)return;player.onerror=null;videoPreviewId=null;player.hidden=true;button.hidden=false;button.disabled=false;if(!result.excerpt){button.textContent='Try compatible preview';button.dataset.clip='true';note.textContent='Original codec cannot be played here.';}else note.textContent='Preview unavailable. Export is still available.';};
  }catch(e){if(token===videoPreviewToken){button.hidden=false;note.textContent=e.message||'Preview unavailable. Export is still available.';}}finally{if(token===videoPreviewToken)button.disabled=false;}
}
$('video-preview-load').onclick=()=>loadVideoPreview($('video-preview-load').dataset.clip==='true');
function selectItem(item){
  if(item?.id!==selectedId){resetVideoPreview();delete $('video-preview-load').dataset.clip;}
  closeVectorEditor();
  selectedId=item?.id??null;
  $('focused-trace-recommendation').textContent=traceRecommendationLabel(item||{});syncCompressionAdvice();
  updateProvenanceBanner(item);renderMetadataEditor(item);
  previewPanMode=false;previewPointer=null;setZoom(1);
  document.querySelectorAll('.image-row').forEach(el=>el.classList.toggle('selected',el.dataset.id===String(selectedId)));
  $('selected-name').textContent=item?(item.relative||item.name):'No media selected';
  $('metric-original').textContent=item?bytes(item.size):'—';
  $('metric-output').textContent='—';$('metric-savings').textContent='—';
  $('stage-caption').textContent=item?item.name+' · '+item.format.toUpperCase():'Select an image to see its preview';
  $('preview-stage').classList.toggle('is-empty',!item);
  $('preview-stage').classList.toggle('video-selected',item?.kind==='video');
  $('original-img').hidden=true;$('result-img').hidden=true;
  $('video-preview').hidden=!item || item.kind!=='video';
  releasePreviewUrls();stopPreview();$('preview-stage').classList.remove('preview-updating');$('preview-badge').textContent=item?item.format.toUpperCase():'Preview';buttonState();
  if(item)queuePreview();
}
function queuePreview(){
  if(loadingPreviewRecipe||!selectedItem()||!api||running||scanning)return;
  const item=selectedItem();
  if(item.kind==='video'){
    stopPreview();releasePreviewUrls();
    $('original-img').hidden=true;$('result-img').hidden=true;
    $('video-preview').hidden=false;
    if(videoComparisonKey&&videoComparisonKey!==currentVideoComparisonKey())resetVideoComparison();
    $('video-compare-load').hidden=!api.compareVideoPreview||!$('video-comparison').hidden;
    $('video-preview-load').hidden=videoPreviewId===item.id||!api.readVideoPreview;
    $('video-preview-name').textContent=item.name;
    $('video-preview-info').textContent=item.format.toUpperCase()+' · '+bytes(item.size)+' → '+$('video-format').value.toUpperCase()+' / '+$('video-codec').value.toUpperCase();
    $('preview-stage').classList.remove('preview-updating');$('preview-status').textContent='Ready';
    $('preview-badge').textContent='VIDEO · '+item.format.toUpperCase();
    $('stage-caption').textContent='Video · '+bytes(item.size);;
    $('metric-output').textContent=item.outputSize ? bytes(item.outputSize) : '—';
    $('metric-savings').textContent=item.outputSize ?
      Math.round(100*(1-item.outputSize/item.size))+'%' : '—';
    return;
  }
  $('video-preview').hidden=true;
  const target=$('format').value==='original'?defaultOutput(item):$('format').value;
  if(target==='svg'&&item.vectorEditor && item.vectorEditor.signature!==vectorSignature()&&editorActive){
    closeVectorEditor();
    notice('Tracing settings changed. The previous edited trace is retained until a new edit is made.');
  }
  sampleContext=null;sampleCanvas=null;sampleImageId=null;
  stopPreview();$('preview-status').textContent=target==='svg'&&item.format!=='svg'?'Tracing…':'Rendering…';
  $('preview-stage').classList.toggle('preview-updating',!!previewResultUrl);
  if(!previewResultUrl){$('metric-output').textContent='—';$('metric-savings').textContent='—';}
  previewTimer=setTimeout(renderPreview,350);
}
async function renderPreview(){
  const item=selectedItem(),token=++previewVersion;
  if(!item||!api||running)return;

  const limit=workspaceMode==='metadata'?64*1024*1024:32*1024*1024;
  if(item.size>limit){$('preview-status').textContent=workspaceMode==='metadata'?'Metadata inspection limit: 64 MB':'Large image · export supported';return;}
  try{
    const data=await api.readImage(item.id);
    if(token!==previewVersion||selectedId!==item.id||running)return;
    const sourceMetadata=['heic','heif'].includes(item.format)?(workspaceMode==='metadata'?await api.readImage(item.id,true):null):data;
    if(token!==previewVersion||selectedId!==item.id||running)return;
    if(sourceMetadata){item.metadataInspection=inspectMetadata(sourceMetadata);if(metadataEligible(item)){item.cameraMetadata=readCameraMetadata(sourceMetadata);item.metadataRead=true;}}updateProvenanceBanner(item);renderMetadataEditor(item);
    if(previewOriginalUrl)URL.revokeObjectURL(previewOriginalUrl);previewOriginalUrl=null;

    previewOriginalUrl=URL.createObjectURL(new Blob([data],{type:MIME[item.format]||'application/octet-stream'}));
    showPreviewImage('original-img',previewOriginalUrl,item.format);$('original-img').hidden=false;
    if(workspaceMode==='metadata'){$('preview-stage').classList.remove('preview-updating');showPreviewImage('result-img',previewOriginalUrl,item.format);$('result-img').hidden=false;$('preview-status').textContent=metadataEligible(item)?'Metadata loaded':'Format not supported';$('preview-badge').textContent=item.format.toUpperCase()+' · Original';$('stage-caption').textContent='Original image · no pixel changes';buttonState();return;}
    if(guided&&guide&&!guide.hidden&&!batchPlans.has(item.id)){
      showPreviewImage('result-img',previewOriginalUrl,item.format);$('result-img').hidden=false;
      $('preview-stage').classList.remove('preview-updating');$('preview-status').textContent='Original';
      $('preview-badge').textContent=item.format.toUpperCase()+' · Original';
      $('stage-caption').textContent=item.name;
      $('metric-output').textContent='—';$('metric-savings').textContent='—';
      $('result-view').click();buttonState();return;
    }
    const target=$('format').value==='original'?defaultOutput(item):$('format').value;
    const signature=vectorSignature();
    let tracingForEditor=target==='svg' &&
      (editorPending || !!currentVectorEditor(item));
    let imageHash=null;
    if(tracingForEditor || (target==='svg' && item.format==='svg')){
      imageHash=await sourceSha256(data);
      if(token!==previewVersion)return;
      if(item.vectorEditor && item.vectorEditor.sourceHash!==imageHash){
        delete item.vectorEditor;item.canEditSvg=false;closeVectorEditor();
        tracingForEditor=false;
        notice('Source image changed. Shape edits were cleared.');
      }
    }
    if(target==='jpg'&&$('remove-bg').checked){$('preview-status').textContent='JPEG cannot keep transparency';return;}
    const bitmap=item.format==='svg'?await decodeSvgBitmap(data):item.format==='ico'?await decodeIco(data):null;
    if(['eps','ai'].includes(item.documentSource)&&bitmap){const c=document.createElement('canvas');c.width=Math.min(512,bitmap.width);c.height=Math.min(512,bitmap.height);const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(bitmap,0,0,c.width,c.height);const px=ctx.getImageData(0,0,c.width,c.height).data;if(!px.some((v,i)=>i%4===3&&v>0)){bitmap.close();throw Error('Imported vector artwork has no visible pixels; conversion did not succeed.');}}
    if(token!==previewVersion||running){bitmap?.close();return;}
    const local=new Worker(new URL('./codec.worker.js',import.meta.url),{type:'module'});
    previewWorker=local;
    local.onmessage=async ({data:result})=>{
      if(token!==previewVersion)return;
      previewWorker=null;local.terminate();
      if(result.error){
        editorPending=false;
        $('preview-stage').classList.remove('preview-updating');$('preview-status').textContent=result.error+(previewResultUrl?' · showing previous result':'');buttonState();return;
      }
      // Chomp-generated SVGs can be opened again for shape editing. Other SVGs
      // remain valid passthrough inputs, without exposing unsupported tools.
      if(item.format==='svg' && target==='svg' && !currentVectorEditor(item)){
        try{
          item.vectorEditor={
            signature, sourceHash:imageHash,
            doc:openVectorDocument(new TextDecoder().decode(result.bytes))
          };
          item.canEditSvg=true;
        }catch{
          item.canEditSvg=false;
        }
      }else if(editorPending && tracingForEditor){
        try {
          item.vectorEditor={
            signature, sourceHash:imageHash,
            doc:openVectorDocument(new TextDecoder().decode(result.bytes))
          };
        }catch(error){
          editorPending=false;
          $('preview-status').textContent=error.message;
          buttonState();return;
        }
      }
      const nextUrl=URL.createObjectURL(new Blob([result.bytes],{type:MIME[target]}));
      const decoded=new Image();decoded.src=nextUrl;
      try{await decoded.decode();}catch{
        URL.revokeObjectURL(nextUrl);
        if(token!==previewVersion)return;
        editorPending=false;$('preview-stage').classList.remove('preview-updating');
        $('preview-status').textContent='Could not display the '+target.toUpperCase()+' preview'+(previewResultUrl?' · showing previous result':'');
        buttonState();return;
      }
      if(token!==previewVersion||selectedId!==item.id||running){URL.revokeObjectURL(nextUrl);return;}
      const previousUrl=previewResultUrl;previewResultUrl=nextUrl;
      const resultImage=$('result-img');showPreviewImage('result-img',nextUrl,target);resultImage.hidden=false;
      if(previousUrl)URL.revokeObjectURL(previousUrl);
      $('metric-output').textContent=bytes(result.bytes.byteLength);
      const percent=Math.round((1-result.bytes.byteLength/item.size)*100);
      $('metric-savings').textContent=percent>=0?percent+'% smaller':Math.abs(percent)+'% larger';
      $('preview-stage').classList.remove('preview-updating');
      $('preview-status').textContent='Preview ready';
      const summary=target==='svg'&&item.format!=='svg'?summarizeTraceSvg(new TextDecoder().decode(result.bytes)):null;
      if(summary)$('preview-badge').textContent='SVG · '+summary.shapes+' '+(summary.shapes===1?'path':'paths')+(summary.gradients?' · '+summary.gradients+' '+(summary.gradients===1?'gradient':'gradients'):'');
      else $('preview-badge').textContent=target==='svg'?'SVG · vector preview':target.toUpperCase();
      $('stage-caption').textContent=item.format.toUpperCase()+' · '+result.width+' × '+result.height;
      if(editorPending && currentVectorEditor(item)){
        editorPending=false;
        openShapeEditor();
      }else if(currentVectorEditor(item)){
        refreshEditedPreview();
      }
      buttonState();
      if(result.thumbnail&&!item.url){
        const url=URL.createObjectURL(new Blob([result.thumbnail],{type:'image/webp'}));
        urls.add(url);item.url=url;
        const img=document.createElement('img');img.src=url;img.alt='';
        item.el.querySelector('.thumbnail').replaceChildren(img);
      }
    };
    local.onerror=()=>{
      if(token!==previewVersion)return;
      editorPending=false;
      previewWorker=null;local.terminate();$('preview-stage').classList.remove('preview-updating');$('preview-status').textContent='Preview unavailable';
      buttonState();
    };
    const payload={
      bytes:data,bitmap,format:target,sourceFormat:item.format,
      quality:Number($('quality').value),maxSize:$('resize').checked?Number($('max-size').value):null,resizeRecipe:currentResizeRecipe(),
      maxBytes:$('limit-size').checked?Math.floor(Number($('max-bytes').value)*Number($('size-unit').value)):null,
      traceDetail:$('trace-detail').value,traceOptions:traceControls(),traceEditable:tracingForEditor,removeBackground:$('remove-bg').checked,
      bgTolerance:Number($('bg-tolerance').value),bgMode:document.querySelector('[name="bg-mode"]:checked').value,
      bgColor:$('bg-color-source').value==='manual'?$('bg-color').value:null
    };
    local.postMessage(payload,bitmap?[data.buffer,bitmap]:[data.buffer]);
  }catch(error){
    if(token===previewVersion){
      editorPending=false;
      $('preview-stage').classList.remove('preview-updating');$('preview-status').textContent=error.message||'Preview unavailable';
      buttonState();
    }
  }
}
let auxiliaryWorkspace=null;
function setWorkspace(next,keepRecipe=false){
  if(running||!workspaceCopy[next])return;
  if(!keepRecipe&&activeRecipe){activeRecipe=null;if(preferredFormats.compress==='svg')preferredFormats.compress='webp';refreshRecipes();}
  auxiliaryWorkspace?.hide();$('processing-workspace').hidden=false;
  $('studio-open').classList.remove('active');$('studio-open').removeAttribute('aria-current');$('updates-open').classList.remove('active');$('updates-open').removeAttribute('aria-current');
  $('document-options').hidden=!['compress','convert','vectorize'].includes(next);
  if(next!=='vectorize')closeVectorEditor();
  // Replacing in place must keep the original file format. Switching to a
  // conversion workspace uses a complete copy instead of overwriting.
  if(next!=='compress'&&mode()==='replace')
    document.querySelector('[name="folder-mode"][value="copy"]').checked=true;
  const enteringVector=next==='vectorize'&&workspaceMode!=='vectorize'&&!activeRecipe&&!keepRecipe;
  workspaceMode=next;document.documentElement.dataset.activeWorkspace=next;renderMetadataEditor();
  if(enteringVector){
    for(const [id,value] of Object.entries(recommendedTraceValues(selectedItem()||{}))){
      $(id).value=value;const output=$(id+'-value');if(output)output.textContent=value;
    }
    syncTraceDetail();
  }
  const [title,settingsTitle]=workspaceCopy[next];
  $('workspace-title').textContent=title;$('settings-title').textContent=settingsTitle;
  document.querySelectorAll('button[data-workspace]').forEach(el=>{
    el.classList.toggle('active',el.dataset.workspace===next);
    el.setAttribute('aria-current',el.dataset.workspace===next?'page':'false');
  });
  syncOutputFormats();updateVideoControls();buttonState();$('processing-presets').hidden=!presetWorkspaces.includes(next);
  ensureToolSelection();
  if(next==='video' || next==='compress')refreshVideoEngine();
}
function updatePreviewSplit(){
  const value=$('compare-slider').value;
  $('original-layer').style.clipPath='inset(0 '+(100-value)+'% 0 0)';
  $('comparison-line').style.left=value+'%';$('comparison-handle').style.left=value+'%';
}
const bytes = n => n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : n < 1073741824 ? `${(n / 1048576).toFixed(1)} MB` : `${(n / 1073741824).toFixed(2)} GB`;
function notice(message) { $('notice').textContent = message; }
function buttonState() {
  const containsVideo=planReview||!!activeRecipe||items.some(item=>!item.rootId||item.kind==='video'||['ico','heic','heif'].includes(item.format));
  if(containsVideo && mode()==='replace')
    document.querySelector('[name="folder-mode"][value="copy"]').checked=true;
  const replacing = mode() === 'replace';
  const eligible=eligibleItems();
  $('compress').disabled = running || scanning || editorPending || !!editingIds || !eligible.length||!api;
  const amount=eligible.length+' file'+(eligible.length===1?'':'s');
  const label=replacing?'Replace original images':
    eligible.length && eligible.every(i=>i.status==='done')?'Export again':
    workspaceMode==='vectorize' && $('format').value==='svg'?'Export '+eligible.length+' SVG'+(eligible.length===1?'':'s'):
    workspaceMode==='convert'?'Convert '+amount:
    workspaceMode==='video'?'Compress '+eligible.length+' video'+(eligible.length===1?'':'s'):
    'Compress '+amount;
  $('compress').hidden=!!editingIds||running;
  $('compress').innerHTML=icon('upload')+' '+(replacing?label:eligible.length&&eligible.every(i=>i.status==='done')?'Export again':eligible.length>1?'Export '+amount:'Export');
  if($('batch-stage-controls')){const panel=$('batch-stage-controls');panel.hidden=!editingIds&&!planReview;panel.querySelector('[data-stage]').hidden=!editingIds;panel.querySelector('[data-stage]').disabled=running||scanning||editorPending||workspaceMode==='metadata';panel.querySelector('[data-back]').disabled=running||scanning;panel.querySelector('[data-scope]').textContent=editingIds?editingIds.size+' selected · Adjust settings, then apply to the selection.':batchPlans.size+' planned files · Settings are saved individually. Export to choose your destination.';}
  if(guided&&$('intent-review')){const remaining=items.length-eligible.length;const outputMode=mode();$('intent-review').textContent=eligible.length+' selected for this operation'+(remaining?' · '+remaining+' other supported file(s) not processed':'')+(outputMode==='copy'?' · Complete folder copy; '+preservedFiles.length+' other file(s) kept unchanged':outputMode==='replace'?' · WARNING: original files will be replaced':' · Original files retained');}
  $('clear').disabled = running || scanning || (!items.length && !folderRoots.length&&!pendingPdfs.length&&!importExclusions.length);
  $('new-batch').hidden = !items.length && !folderRoots.length&&!pendingPdfs.length&&!importExclusions.length;
  $('new-batch').disabled = running || scanning;
  $('new-batch').innerHTML = icon('refresh') + ' ' +
    (items.length && items.every(item => item.status === 'done') ? 'New batch' : 'Clear all');
  if(guide){guide.dataset.busy=String(running||scanning);for(const el of guide.querySelectorAll('[data-files],[data-folders],[data-settings],[data-inspect-edit],[data-inspect-metadata],[data-inspect-remove],[data-folder-output-mode]'))el.disabled=running||scanning;}
  $('add').disabled = running || scanning;
  $('add').innerHTML=icon('upload')+' Add media';
  $('add-sidebar').innerHTML=icon('upload')+' Add media';
  $('add-folder').disabled = running || scanning;
  $('pdf-import-toggle').disabled=running||scanning;
  $('pdf-pending-note').hidden=!pendingPdfs.length;$('pdf-pending-note').textContent=pendingPdfs.length+' document(s) available — extract artwork only if you need it.';
  $('drop').disabled = running || scanning;
  $('add-sidebar').disabled=running||scanning;
  document.querySelectorAll('button[data-workspace]').forEach(el=>el.disabled=running);
  $('folder-modes').disabled = running || scanning;
  $('settings').disabled = running || planReview;
  updateProvenanceBanner();
  $('total').textContent = items.length ? `${items.filter(i=>i.kind!=='video').length} image(s) · ${items.filter(i=>i.kind==='video').length} video(s) · ${bytes(items.reduce((s, i) => s + i.size, 0))}` : 'No files added yet';
  $('count').textContent = items.length;
  $('empty-note').hidden = items.length > 0;
  $('drop').hidden=guided&&guide?.hidden&&!editingIds&&!planReview?eligible.length>0:items.length>0;
  $('preview-stage').classList.toggle('is-empty',!selectedItem());
  $('quick-panel').hidden = !isFolderBatch();
  document.querySelector('[name="folder-mode"][value="replace"]').disabled=containsVideo;
  updateVideoControls();
  $('folder-count').textContent = `${folderRoots.length} folder${folderRoots.length === 1 ? '' : 's'}`;
  $('source-folders').textContent = folderRoots.map(root => root.name).join(' · ');
  const actuallyReplacing=mode()==='replace';
  $('output-controls').hidden = true;
  $('replace-warning').hidden = !actuallyReplacing;
  $('format').disabled = actuallyReplacing;
  $('action-note').textContent = scanning ? 'Scanning…' :
    
    workspaceMode==='video' && !eligible.length ? 'Add videos to begin.' :
    eligible.some(i=>i.kind==='video') && !videoEngineReady ? 'Video compression unavailable.' : '';
  if(workspaceMode==='metadata'&&!planReview){$('compress').disabled=running||scanning||!api?.saveMetadataSidecar||!metadataEligible()||!selectedItem()?.metadataRead;$('compress').innerHTML=icon('upload')+' Save XMP sidecar';$('action-note').textContent=metadataEligible()?'Original file is unchanged.':'Select a JPEG, PNG, WebP, AVIF or HEIC image.';}
  updateMetadataControls();
  $('action-note').hidden = !$('action-note').textContent;
  const editable=workspaceMode==='vectorize' && $('format').value==='svg' &&
    !!selectedItem() && (selectedItem().format!=='svg' || selectedItem().canEditSvg) &&
    selectedItem().size<=32*1024*1024 && !replacing;
  $('vector-edit-open').hidden=!editable || editorActive;
  $('vector-edit-open').disabled=!editable || scanning || running || editorPending;
  if(focusedWorkspace){
    const scope=planReview?items.filter(i=>batchPlans.has(i.id)):editingIds?items.filter(i=>editingIds.has(i.id)):guide?.hidden?eligible:items;
    const scopeIds=new Set(scope.map(i=>i.id));
    for(const i of items){i.el.hidden=!scopeIds.has(i.id);const remove=i.el.querySelector('.remove');remove.disabled=running||scanning||planReview||!!editingIds;}
    focusedWorkspace.sync({tool:workspaceMode,review:planReview,editing:!!editingIds,count:scope.length,eligible:eligible.length,busy:running||scanning,hasBatch:!!(items.length||folderRoots.length||pendingPdfs.length||importExclusions.length),updateAvailable:!$('update-indicator').hidden});
  }
}
function row(item) {
  const el=document.createElement('div');el.className='image-row';el.dataset.id=item.id;
  el.tabIndex=0;el.setAttribute('role','button');el.setAttribute('aria-label','Preview '+item.name);
  const preview=()=>{
    if(running||scanning)return;
    if(guided&&guide&&!guide.hidden){configureBatch([item]);return;}
    if(planReview){
      const job=batchPlans.get(item.id);
      if(!job){notice('This file is not in the current plan. Return to the batch to inspect or assign it.');return;}
      openBatchPreview(item,job.recipe);return;
    }
    if(editingIds&&!editingIds.has(item.id))return;
    selectItem(item);
  };
  el.onclick=preview;
  el.onkeydown=e=>{if((e.key==='Enter'||e.key===' ')&&e.target===el){e.preventDefault();preview();}};
  const thumb = document.createElement('div'); thumb.className = 'thumbnail'; thumb.innerHTML = icon(item.kind==='video'?'video':'image');
  const info = document.createElement('div'); info.className = 'image-info';
  const name = document.createElement('strong'); name.textContent = item.rootId ? item.relative : item.name; name.title = item.relative || item.name;
  const detail = document.createElement('span'); detail.className = 'detail'; detail.textContent = bytes(item.size);
  info.append(name, detail);
  const status = document.createElement('span'); status.className = 'status'; status.textContent = 'Ready';
  const remove = document.createElement('button'); remove.className = 'remove'; remove.innerHTML = icon('x'); remove.setAttribute('aria-label', `Remove ${item.name}`);
  remove.onclick=e=>{e.stopPropagation();void removeFile(item);};
  el.append(thumb, info, status, remove); item.el = el;
  return el;
}
async function removeFile(item){
 if(!api||running||scanning||planReview||editingIds||!items.includes(item))return;
 try{
  await api.forgetImages([item.id]);
  items=items.filter(i=>i!==item);batchPlans.delete(item.id);
  if(item.url){URL.revokeObjectURL(item.url);urls.delete(item.url);}
  item.el.remove();
  // Keep the folder manifest: removal only excludes this media from processing.
  if(!isFolderBatch()&&mode()==='replace')document.querySelector('[name="folder-mode"][value="images"]').checked=true;
  syncOutputFormats();
  if(selectedId===item.id)selectItem(items[0]||null);else buttonState();
  ensureToolSelection();
  if(guide&&!guide.hidden){renderGuide();refreshInlinePreview();}
  notice('Removed from batch. Original file is unchanged.');
 }catch(e){notice(e.message||'Could not remove file.');}
}
async function add(result) {
  pendingPdfs=pendingPdfs.filter(p=>!(result.resolvedPending||[]).includes(p.id));
 for(const p of preservedFiles)if((result.resolvedPending||[]).includes(p.extractId))delete p.extractId;
  for(const entry of result.pending||[])if(!pendingPdfs.some(p=>p.id===entry.id))pendingPdfs.push(entry);
  if(result.autoPdf&&!activeRecipe){$('pdf-import-toggle').checked=true;if(!['compress','convert','vectorize'].includes(workspaceMode))setWorkspace('convert');}
  if(!activeRecipe&&((result.autoEps&&result.files.every(f=>f.format==='svg'))||(result.autoPdf&&result.files.length&&result.files.every(f=>f.pageArtwork&&f.format==='svg')))&&result.files.length&&!items.length){setWorkspace('vectorize');$('remove-bg').checked=false;$('format').value='svg';}
  const firstFolder = !folderRoots.length && result.roots?.length;
  folderRoots.push(...(result.roots || []));
  let duplicates = 0;
  for (const file of result.files) {
    const existing = items.find(i => i.key === file.key);
    if (existing && !existing.rootId && file.rootId) {
      api.forgetImages([existing.id]); existing.el.remove(); items = items.filter(item => item !== existing);
      if (existing.url) { URL.revokeObjectURL(existing.url); urls.delete(existing.url); }
    } else if (existing) { duplicates++; if(guided)importExclusions.push({name:file.relative||file.name,reason:'Already in the queue'}); api.forgetImages([file.id]); continue; }
    const item = { ...file, status: 'ready',batchGroup:initialGroup(file) }; items.push(item); $('queue').append(row(item));
    if(guided&&guide&&!guide.hidden&&importedVector(item)){const job=jobFromRecipe(quickRecipe('export-svg',item));batchPlans.set(item.id,job);inlineFocusId=item.id;inlineRecipe=null;}
  }
  if (firstFolder && isFolderBatch()) {
    document.querySelector('[name="folder-mode"][value="copy"]').checked = true;
    if(!activeRecipe&&(!guided||!guide||!guide.hidden)){setWorkspace(items.every(item=>item.kind==='video')?'video':'compress');$('format').value='original';$('format').onchange();}else syncOutputFormats();
  } else {
    if (!isFolderBatch() && document.querySelector('[name="folder-mode"][value="replace"]').checked)
      document.querySelector('[name="folder-mode"][value="images"]').checked = true;
    syncOutputFormats();
  }
  $('summary').hidden=true;updateVideoControls();buttonState();
  if(!selectedItem()&&items.length)selectItem(items[0]);
  ensureToolSelection();
  notice([result.ignored ? `${result.ignored} individually added file(s) could not be processed.` : '', result.skipped ? `${result.skipped} symbolic links or special files skipped.` : '', duplicates ? `${duplicates} duplicate image(s) skipped.` : '', ...(result.warnings || []), !items.length && folderRoots.length ? 'No optimizable media found. Other folder contents are unchanged.' : ''].filter(Boolean).join(' '));
}
async function importFiles(load) { if (running || scanning) return; scanning = true; buttonState(); try { const result=await load();if(guided){for(const entry of result.exclusions||[])importExclusions.push(entry);for(const entry of result.preserved||[])preservedFiles.push(entry);guidedIgnored+=result.ignored||0;guidedSkipped+=result.skipped||0;}await add(result);if(guided)refreshImportReport(); } catch (e) { notice(e.message); } finally { scanning = false; buttonState(); if(selectedItem()) queuePreview(); if(guide&&!guide.hidden){renderGuide();refreshInlinePreview();} if(guided)void analyzeBatch(); } }
async function pick() { if (!api) { notice('Open the desktop app to select media and output folders.'); return; } const library=!!(guided&&guide&&!guide.hidden);await importFiles(() => api.pickImages(!library&&workspaceMode==='metadata',!library&&$('pdf-import-toggle').checked,library)); }
$('add').onclick=pick;$('add-sidebar').onclick=pick;$('drop').onclick=pick;
document.addEventListener('keydown',e=>{
 if(!guided||e.defaultPrevented||e.repeat||running||scanning||document.querySelector('dialog[open]'))return;
 if(e.target?.closest?.('input,textarea,select,[contenteditable=true]'))return;
 const command=e.metaKey||e.ctrlKey,key=e.key.toLowerCase();
 if(command&&!e.altKey&&!e.shiftKey&&key==='o'&&!editingIds&&!planReview){e.preventDefault();void pick();}
 else if(command&&e.shiftKey&&key==='e'&&!editingIds){e.preventDefault();if(guide&&!guide.hidden){if(batchPlans.size)reviewBatch();}else if(!$('compress').disabled)$('compress').click();}
});

document.querySelectorAll('button[data-workspace]').forEach(el=>el.onclick=()=>{if(planReview){planReview=false;editingIds=null;}setWorkspace(el.dataset.workspace);showGuide(false);});
$('compare-slider').oninput=updatePreviewSplit;
$('vector-move-mode').onclick=()=>{
  if(!editorActive||!editorSelection||!currentVectorEditor())return;
  editorMoveMode=!editorMoveMode;editorShapeDrag=null;
  if(editorMoveMode){
    editorPointMode=false;editorPointSelection=null;editorPointDrag=null;
    editorInsertMode=false;editorColorPick=false;
    $('preview-stage').classList.remove('picking-source-color');
    previewPanMode=false;renderZoom();
  }
  renderShapeOverlay();
  $('preview-status').textContent=editorMoveMode
    ? 'Drag the selected shape or use arrow keys to move it'
    : 'Editable preview ready';
};
$('vector-point-mode').onclick=()=>{
  if(!editorSelection || !currentVectorEditor())return;
  editorPointMode=!editorPointMode;
  editorMoveMode=false;editorShapeDrag=null;
  editorPointSelection=null;editorPointDrag=null;editorInsertMode=false;editorColorPick=false;
  $('preview-stage').classList.remove('picking-source-color');
  if(editorPointMode){previewPanMode=false;renderZoom();}
  renderShapeOverlay();
};

$('vector-add-point').onclick=()=>{
  if(!editorActive||!editorPointMode||!editorSelection)return;
  editorInsertMode=!editorInsertMode;
  editorColorPick=false;
  renderShapeOverlay();
  $('preview-status').textContent=editorInsertMode
    ? 'Click near the selected path edge to insert an anchor'
    : 'Editable preview ready';
};
$('vector-remove-point').onclick=()=>{
  if(!editorActive || !editorPointMode || !editorPointSelection ||
     editorPointSelection.role!=='anchor')return;
  const doc=currentVectorEditor(),shape=doc?.shapes.find(s=>s.id===editorSelection);
  if(!shape)return;
  try{
    const d=deleteVectorPathPoint(shape.d,editorPointSelection.index);
    if(modifyVectorShape(doc,shape.id,{d})){
      editorPointSelection=null;afterShapeEdit();
    }
  }catch(e){notice(e.message);}
};
function changeSelectedSegment(style){
  if(!editorActive||!editorPointMode||editorPointSelection?.role!=='anchor')return;
  const doc=currentVectorEditor(),shape=doc?.shapes.find(s=>s.id===editorSelection);
  if(!shape)return;
  try{
    const d=setVectorPathSegmentType(shape.d,editorPointSelection.index,style);
    if(modifyVectorShape(doc,shape.id,{d}))afterShapeEdit();
  }catch(e){notice(e.message);}
}
$('vector-straight').onclick=()=>changeSelectedSegment('line');
$('vector-curve').onclick=()=>changeSelectedSegment('curve');
$('vector-optimize').onclick=()=>{
  const doc=currentVectorEditor();
  if(!doc)return;
  try{
    const result=optimizeVectorDocument(doc);
    if(result.changed){
      editorPointSelection=null;editorInsertMode=false;
      afterShapeEdit();
      notice('Optimized '+result.changed+' vector path'+(result.changed===1?'':'s')+
        ' · '+result.bytesSaved+' characters removed.');
    }else notice('No redundant points found.');
  }catch(e){notice(e.message);}
};
$('vector-eyedropper').onclick=()=>{
  if(!editorActive||!editorSelection)return;
  editorColorPick=!editorColorPick;
  editorInsertMode=false;
  if(editorColorPick){
    editorMoveMode=false;editorShapeDrag=null;
    editorPointMode=false;editorPointSelection=null;
    $('vector-overlay-toggle').checked=true;
  }
  $('preview-stage').classList.toggle('picking-source-color',editorColorPick);
  renderShapeOverlay();
  if(editorColorPick)$('preview-status').textContent='Click a source color in the preview';
};
$('vector-overlay-toggle').onchange=updateSourceOverlay;
$('vector-overlay-opacity').oninput=updateSourceOverlay;
$('vector-only-small').onchange=()=>{
  inspectorPage=0;renderShapeInspector();
};
$('vector-shape-prev').onclick=()=>nextEditorShape(-1);
$('vector-shape-next').onclick=()=>nextEditorShape(1);
$('vector-shape-focus').onclick=focusEditorShape;
$('vector-inspector-back').onclick=()=>{
  inspectorPage=Math.max(0,inspectorPage-1);renderShapeInspector();
};
$('vector-inspector-forward').onclick=()=>{
  inspectorPage++;renderShapeInspector();
};
$('vector-edit-open').onclick=openShapeEditor;
$('vector-done').onclick=()=>{
  closeVectorEditor();buttonState();
};
function applySelectedFill(hex){
  const doc=currentVectorEditor();
  if(!doc || !editorSelection)return;
  if(!/^#[0-9a-fA-F]{6}$/.test(hex)){
    notice('Enter a six-digit hex color, such as #123456.');
    editorToolbar();
    return;
  }
  const ids=$('vector-match-colors').checked
    ? matchingShapeIds(doc,editorSelection) : [editorSelection];
  if(modifyVectorShapes(doc,ids,{fill:hex}))afterShapeEdit();
  else editorToolbar();
}
$('vector-shape-color').onchange=()=>applySelectedFill($('vector-shape-color').value);
$('vector-shape-hex').onchange=()=>applySelectedFill($('vector-shape-hex').value.trim());
$('vector-delete-shape').onclick=()=>{
  const doc=currentVectorEditor();
  if(!doc || !editorSelection)return;
  const ids=$('vector-match-colors').checked
    ? matchingShapeIds(doc,editorSelection) : [editorSelection];
  if(modifyVectorShapes(doc,ids,{hidden:true}))afterShapeEdit();
};
$('vector-undo').onclick=()=>{
  const doc=currentVectorEditor();
  if(doc && undoVectorEdit(doc))afterShapeEdit();
};
$('vector-redo').onclick=()=>{
  const doc=currentVectorEditor();
  if(doc && redoVectorEdit(doc))afterShapeEdit();
};
$('vector-reset').onclick=()=>{
  const doc=currentVectorEditor();
  if(!doc)return;
  resetVectorEdits(doc);editorSelection=null;afterShapeEdit();
};
document.addEventListener('keydown',event=>{
  if(!editorActive || event.target.closest('input,select,textarea') || event.altKey)return;
  const key=event.key.toLowerCase();
  if(editorMoveMode && editorSelection && !editorPointMode &&
     !event.metaKey && !event.ctrlKey &&
     ['arrowleft','arrowright','arrowup','arrowdown'].includes(key)){
    const doc=currentVectorEditor();
    const shape=doc?.shapes.find(s=>s.id===editorSelection && !s.hidden);
    if(shape){
      const delta=event.shiftKey ? .25 : 1;
      const dx=key==='arrowleft'?-delta:key==='arrowright'?delta:0;
      const dy=key==='arrowup'?-delta:key==='arrowdown'?delta:0;
      try{
        const d=translateVectorPath(shape.d,dx,dy);
        if(modifyVectorShape(doc,shape.id,{d}))afterShapeEdit();
      }catch(error){notice(error.message);}
      event.preventDefault();
    }
  }else if(editorPointMode && editorPointSelection && !event.metaKey && !event.ctrlKey &&
     ['arrowleft','arrowright','arrowup','arrowdown'].includes(key)){
    const doc=currentVectorEditor();
    const shape=doc?.shapes.find(s=>s.id===editorSelection&&!s.hidden);
    let node=null;
    if(shape){
      try{
        node=vectorPathPoints(shape.d,480).nodes.find(candidate=>
          candidate.index===editorPointSelection.index &&
          candidate.role===editorPointSelection.role);
      }catch{ /* An oversized path cannot be nudged interactively. */ }
    }
    if(node){
      const delta=event.shiftKey ? .25 : 1;
      const dx=key==='arrowleft'?-delta:key==='arrowright'?delta:0;
      const dy=key==='arrowup'?-delta:key==='arrowdown'?delta:0;
      const d=moveVectorPathPoint(shape.d,node.index,node.role,node.x+dx,node.y+dy);
      if(modifyVectorShape(doc,shape.id,{d}))afterShapeEdit();
      event.preventDefault();
    }
  }else if(!event.metaKey && !event.ctrlKey && ['[',']'].includes(key)){
    event.preventDefault();nextEditorShape(key===']'?1:-1);
  }else if((event.metaKey||event.ctrlKey)&&key==='z'){
    event.preventDefault();
    if(event.shiftKey)$('vector-redo').click();
    else $('vector-undo').click();
  }else if(!event.metaKey && !event.ctrlKey && (key==='delete'||key==='backspace')){
    event.preventDefault();$('vector-delete-shape').click();
  }else if(key==='escape'&&!event.metaKey&&!event.ctrlKey){
    closeVectorEditor();buttonState();
  }
});
$('zoom-in').onclick=()=>setZoom(previewZoom+.5);
$('zoom-out').onclick=()=>setZoom(previewZoom-.5);
$('zoom-fit').onclick=()=>setZoom(1);
$('zoom-pan').onclick=()=>{previewPanMode=!previewPanMode;renderZoom();};
const previewStage=$('preview-stage');
previewStage.addEventListener('wheel',e=>{
  if(!guided||!selectedItem()||selectedItem().kind!=='image'||previewStage.classList.contains('is-empty'))return;
  // Wheel over the canvas is a canvas gesture, never a window scroll.
  e.preventDefault();
  if(e.shiftKey&&!e.ctrlKey&&!e.metaKey&&previewZoom>1){previewX-=e.deltaY;limitPan();renderZoom();return;}
  const delta=e.deltaY||e.deltaX;if(!delta)return;
  const oldZoom=previewZoom,next=Math.max(1,Math.min(8,Math.round((oldZoom+(delta<0?.25:-.25))*4)/4));
  if(next===oldZoom)return;
  const rect=previewStage.getBoundingClientRect(),x=e.clientX-rect.left-rect.width/2,y=e.clientY-rect.top-rect.height/2;
  previewX=x-(x-previewX)*next/oldZoom;previewY=y-(y-previewY)*next/oldZoom;
  setZoom(next);limitPan();renderZoom();
},{passive:false});
previewStage.addEventListener('pointerdown',async event=>{
  if(!backgroundColorPick || event.button!==0)return;
  event.preventDefault();event.stopPropagation();
  backgroundColorPick=false;
  previewStage.classList.remove('source-color-picker');
  try{
    const [fx,fy]=stageImageFractions(event.clientX,event.clientY);
    const color=await sampleSourcePixel(fx,fy);
    $('bg-color-source').value='manual';
    $('bg-manual-controls').hidden=false;
    $('bg-color').value=color;
    notice('Selected background color: '+color);
    queuePreview();
  }catch(e){
    $('preview-status').textContent=e.message;
  }
},true);
previewStage.addEventListener('pointerdown',e=>{
  if(!previewPanMode||previewZoom<=1||!selectedItem()||e.button!==0)return;
  previewPointer={id:e.pointerId,x:e.clientX,y:e.clientY,startX:previewX,startY:previewY};
  previewStage.setPointerCapture(e.pointerId);
  previewStage.classList.add('dragging-pan');
  e.preventDefault();
});
previewStage.addEventListener('pointermove',e=>{
  if(!previewPointer||previewPointer.id!==e.pointerId)return;
  previewX=previewPointer.startX+e.clientX-previewPointer.x;
  previewY=previewPointer.startY+e.clientY-previewPointer.y;
  limitPan();renderZoom();
});
function endPan(e){
  if(!previewPointer||previewPointer.id!==e.pointerId)return;
  previewPointer=null;previewStage.classList.remove('dragging-pan');
}
previewStage.addEventListener('pointerup',endPan);
previewStage.addEventListener('pointercancel',endPan);
$('compare-view').onclick=()=>{
  $('preview-stage').classList.remove('result-only');
  $('compare-view').classList.add('selected');$('result-view').classList.remove('selected');
};
$('result-view').onclick=()=>{
  $('preview-stage').classList.add('result-only');
  $('result-view').classList.add('selected');$('compare-view').classList.remove('selected');
};
document.querySelectorAll('[data-trace]').forEach(el=>el.onclick=()=>{
  $('trace-detail').value=el.dataset.trace;
  syncTraceDetail();
  queuePreview();
});
$('add-folder').onclick = () => api ? importFiles(() => api.pickFolders()) : notice('Open the desktop app to select folders.');
document.querySelectorAll('[name="folder-mode"]').forEach(el => el.onchange = () => { if(mode()==='replace')setWorkspace('compress');else{syncOutputFormats();buttonState();} if(guided){refreshImportReport();if(guide&&!guide.hidden)renderGuide();} });
window.addEventListener('dragover', e => { e.preventDefault(); if (!running&&!scanning&&!editingIds&&!planReview&&!updateDialogOpen) { $('drop').classList.add('dragging');if(guide&&!guide.hidden)guide.classList.add('dragging-files'); } });
window.addEventListener('dragleave', e => { if (!e.relatedTarget){$('drop').classList.remove('dragging');guide?.classList.remove('dragging-files');} });
window.addEventListener('drop', async e => { e.preventDefault(); $('drop').classList.remove('dragging');guide?.classList.remove('dragging-files');if (running || scanning || !api || updateDialogOpen) return; const files = [...e.dataTransfer.files]; if(!files.length)return;if(editingIds||planReview){notice('Return to the library to add more files without changing this selection.');return;} if(document.documentElement.dataset.activeWorkspace==='studio'||document.documentElement.dataset.activeWorkspace==='settings')setWorkspace('convert');const library=!!(guided&&guide&&!guide.hidden);await importFiles(() => api.dropImages(files,!library&&workspaceMode==='metadata',!library&&$('pdf-import-toggle').checked,library)); });
async function clearBatch() {
  if (!api || running || scanning) return;
  try {
    await api.clearInputs();
    for (const url of urls) URL.revokeObjectURL(url);
    urls.clear(); items = []; folderRoots = [];pendingPdfs=[];batchPlans.clear();editingIds=null;planReview=false;inlineFocusId=null;inlineRecipe=null;batchPanel?.reset();$('pdf-import-toggle').checked=activeRecipe?.values['pdf-import-toggle']===true;
    $('queue').replaceChildren(); $('summary').hidden = true;
    if(convertWorkspace)convertWorkspace.q('[data-workflows]').open=false;
    // A sampled matte belongs to the current batch, not to unrelated images
    // imported next. Keep manual choice while editing this batch only.
    if(!activeRecipe){$('bg-color-source').value='auto';$('bg-manual-controls').hidden=true;$('bg-color').value='#ffffff';}
    notice(''); syncOutputFormats(); selectItem(null); buttonState();guidedIgnored=0;guidedSkipped=0;importExclusions=[];preservedFiles=[];refreshImportReport();buttonState();showGuide(true);
  } catch (e) { notice(e.message); }
}
$('clear').onclick = clearBatch;
$('new-batch').onclick = clearBatch;
$('folder').onclick = async () => { if (!api) return; try { const folder = await api.pickOutput(); if (folder) { output = folder; $('folder-label').textContent = folder.split(/[\\/]/).filter(Boolean).pop() || folder; $('folder').title = folder; buttonState(); } } catch (e) { notice(e.message); } };
function syncCompressionAdvice(){
 const button=$('compression-advice'),advice=recommendedCompression(selectedItem()||{},$('format').value);
 button.hidden=!advice||$('quality').disabled||String(advice.quality)===$('quality').value;
 if(advice){button.dataset.quality=String(advice.quality);$('compression-advice-title').textContent='Quality '+advice.quality+'%';$('compression-advice-reason').textContent=advice.reason;}
}
$('compression-advice').onclick=()=>{$('quality').value=$('compression-advice').dataset.quality;quality();};
function quality() { syncCompressionAdvice();if($('quality').disabled)return; $('quality-value').innerHTML = `${$('quality').value}<span>%</span>`; document.querySelectorAll('[data-quality]').forEach(el => el.classList.toggle('selected', el.dataset.quality === $('quality').value));queuePreview(); }
$('quality').oninput = quality;
bindMetadataFields($('metadata-controls'),{getDraft:()=>selectedItem()?.metadataDraft,canEdit:()=>workspaceMode==='metadata'&&!running,changed:()=>renderMetadataEditor()});
$('metadata-save-embedded').onclick=async()=>{const item=selectedItem();if(running||item?.format!=='jpg'||!item.metadataDraft||!api?.saveMetadataEmbedded)return;
 running=true;buttonState();renderMetadataEditor(item);try{const saved=await api.saveMetadataEmbedded({id:item.id,fields:{...item.metadataDraft}});if(saved)notice('Saved '+saved.filename+' · Original unchanged.');}catch(error){notice(error.message||'Could not save edited JPEG.');}finally{running=false;buttonState();renderMetadataEditor();}};
$('metadata-import').onclick=async()=>{
 const item=selectedItem();if(running||workspaceMode!=='metadata'||!item?.metadataDraft||!api?.openMetadataSidecar)return;
 running=true;buttonState();renderMetadataEditor(item);
 try{const xml=await api.openMetadataSidecar(item.id);if(xml!==null){const fields=parseSidecar(xml);item.metadataDraft={...item.metadataDraft,...fields};notice('Imported supported metadata fields into the draft. Original unchanged.');}}
 catch(error){notice(error.message||'Could not import XMP.');}
 finally{running=false;buttonState();renderMetadataEditor();}
};
document.querySelectorAll('[data-quality]').forEach(el => el.onclick = () => { $('quality').value = el.dataset.quality; quality(); });
function currentResizeRecipe(){return $('resize').checked&&$('resize-mode').value!=='edge'?{mode:$('resize-mode').value,width:Number($('target-width').value),height:Number($('target-height').value)}:null;}
function resizeFields(){$('resize-options').hidden=!$('resize').checked;$('resize-edge').hidden=$('resize-mode').value!=='edge';$('resize-dimensions').hidden=$('resize-mode').value==='edge';queuePreview();}
$('resize').onchange=resizeFields;$('resize-mode').onchange=resizeFields;for(const id of ['target-width','target-height'])$(id).onchange=queuePreview;
$('limit-size').onchange=()=>{$('limit-options').hidden=!$('limit-size').checked;queuePreview();};
$('remove-bg').onchange=()=>{$('background-controls').hidden=!$('remove-bg').checked;queuePreview();};
document.querySelectorAll('[name="bg-mode"]').forEach(el => el.onchange = () => {
  const all = document.querySelector('[name="bg-mode"]:checked').value === 'all';
  $('bg-mode-hint').textContent = all
    ? 'Includes enclosed areas; may remove matching logo details.'
    : 'Outside edges only.';
  queuePreview();
});
$('bg-tolerance').oninput=()=>{$('bg-value').textContent=$('bg-tolerance').value;queuePreview();};
$('bg-color-source').onchange=()=>{
  $('bg-manual-controls').hidden=$('bg-color-source').value!=='manual';
  queuePreview();
};
$('bg-color').oninput=queuePreview;
$('bg-pick-source').onclick=()=>{
  if(!selectedItem()||running||scanning)return;
  if(!$('original-img').naturalWidth){
    $('preview-status').textContent='Original preview is still rendering.';
    return;
  }
  backgroundColorPick=true;setZoom(1);
  $('preview-stage').classList.add('source-color-picker');
  $('preview-status').textContent='Click the original image to sample its background';
};
['max-size','max-bytes','size-unit'].forEach(id=>{$(id).onchange=queuePreview;});
$('trace-detail').onchange=()=>{syncTraceDetail();queuePreview();};
for(const id of ['trace-mode','trace-colors','trace-resolution']){
  $(id).onchange=queuePreview;
}
for(const id of ['trace-smoothing','trace-corners','trace-cleanup']){
  $(id).oninput=()=>{
    $(id+'-value').textContent=$(id).value;
    queuePreview();
  };
}
$('trace-reset').onclick=()=>{
  for(const [id,value] of Object.entries(recommendedTraceValues(selectedItem()||{}))){
    $(id).value=value;const output=$(id+'-value');if(output)output.textContent=value;
  }
  syncTraceDetail();
  queuePreview();
};
$('format').onchange = () => {
  const format = $('format').value;
  const scope=editingIds?items.filter(i=>editingIds.has(i.id)):planReview&&selectedItem()?[selectedItem()]:items;
  const images=scope.filter(item=>item.kind!=='video'&&item.kind!=='metadata');
  const svgPassthrough = format === 'svg' && images.length > 0 && images.every(item => item.format === 'svg');
  const lossless = format === 'png' || format === 'svg' || format === 'ico' ||
    (format === 'original' && images.length > 0 && images.every(item => ['png','svg','ico'].includes(item.format)));
  const opaque = format === 'jpg' || (format === 'original' && images.some(item => item.format === 'jpg'));
  // Preserve each workspace's last valid non-destructive output format.
  if(mode()!=='replace'&&availableFormats().includes(format))
    preferredFormats[workspaceMode]=format;
  $('quality').disabled = lossless;
  document.querySelectorAll('[data-quality]').forEach(el => el.disabled = lossless);
  $('quality-value').innerHTML = format === 'svg' ? '<span>Vector</span>' : lossless ? '<span>Lossless</span>' : `${$('quality').value}<span>%</span>`;
  $('trace-controls').hidden = workspaceMode==='video' || format !== 'svg' || svgPassthrough;
  // Advanced controls remain collapsed unless the user opens them.
  $('compression-controls').hidden=workspaceMode==='video' || lossless;
  $('limit-section').hidden = workspaceMode==='video' || format === 'svg';
  $('advanced-settings').hidden = ['video','metadata'].includes(workspaceMode);
  $('resize-section').hidden=svgPassthrough||workspaceMode==='video';
  $('background-section').hidden = workspaceMode==='video' || opaque || svgPassthrough;
  $('preview-after-label').textContent=format==='svg'?'VECTOR':'RESULT';
  $('preview-badge').textContent=format==='original'&&images.some(i=>['heic','heif'].includes(i.format))?'HEIC input → PNG':format==='svg'?'SVG · transparent':format==='original'?'Original format':format.toUpperCase()+(format==='jpg'?' · opaque':' · transparency');
  $('remove-bg').disabled = opaque || svgPassthrough;
  if ($('remove-bg').disabled && $('remove-bg').checked) { $('remove-bg').checked = false; $('remove-bg').onchange(); }
  $('format-hint').textContent = svgPassthrough ? 'Original SVG paths preserved.' :
    opaque ? 'JPEG does not support transparency.' : '';
  $('format-hint').hidden = !svgPassthrough && !opaque;
  syncCompressionAdvice();
  queuePreview();buttonState();
};
async function encode(data, settings) {
  if (!worker) worker = new Worker(new URL('./codec.worker.js', import.meta.url), { type: 'module' });
  // SVG files must be decoded with an HTMLImageElement on the document thread.
  const bitmap = settings.sourceFormat === 'svg' ? await decodeSvgBitmap(data) : settings.sourceFormat==='ico'?await decodeIco(data):null;
  return new Promise((resolve, reject) => {
    worker.onmessage = event => event.data.error ? reject(new Error(event.data.error)) : resolve(event.data);
    worker.onerror = () => { worker.terminate(); worker = null; reject(new Error('The image worker stopped. Try a smaller image.')); };
    worker.postMessage({ bytes: data, bitmap, ...settings }, bitmap ? [data.buffer, bitmap] : [data.buffer]);
  });
}
function updateItem(item, text, state) { item.status = state; item.el.querySelector('.status').textContent = text; item.el.querySelector('.status').className = `status ${state}`; }
$('cancel').onclick = () => { stopped = true; api.stopPreparation(); api.stopVideo?.(); $('cancel').disabled = true; $('cancel').textContent = 'Stopping…'; };
$('compress').onclick = async () => {
 if(editingIds||running||scanning||!api)return;
 if(workspaceMode==='metadata'&&!planReview){const item=selectedItem();if(!metadataEligible(item)||!item.metadataRead||!api?.saveMetadataSidecar||running)return;running=true;buttonState();renderMetadataEditor(item);try{const saved=await api.saveMetadataSidecar({id:item.id,fields:{...item.metadataDraft}});if(saved)notice('Saved '+saved.filename+' · Original unchanged.');}catch(error){notice(error.message||'Could not save metadata.');}finally{running=false;buttonState();renderMetadataEditor();}return;}
 const maxSize = Number($('max-size').value);
  if (!planReview && workspaceMode!=='video' && $('resize').checked && $('resize-mode').value==='edge' && (!Number.isInteger(maxSize) || maxSize < 64 || maxSize > 32768)) { notice('Enter a maximum edge between 64 and 32,768 pixels.'); $('max-size').focus(); return; }
  const maxBytes = workspaceMode!=='video' && $('format').value !== 'svg' && $('limit-size').checked ? Math.floor(Number($('max-bytes').value) * Number($('size-unit').value)) : null;
  if (!planReview && workspaceMode!=='video' && maxBytes !== null && (!Number.isInteger(maxBytes) || maxBytes < 1024 || maxBytes > 512 * 1024 * 1024)) { notice('Set a file size between 1 KB and 512 MB.'); $('max-bytes').focus(); return; }
  const recipe=currentResizeRecipe();if(!planReview&&recipe&&(!Number.isInteger(recipe.width)||!Number.isInteger(recipe.height)||recipe.width<1||recipe.height<1||recipe.width>32768||recipe.height>32768||recipe.width*recipe.height>160000000)){notice('Enter valid target dimensions (maximum 160 megapixels).');return;}
  const settings = { resizeRecipe:recipe, format: $('format').value, quality: Number($('quality').value), maxSize: $('resize').checked ? maxSize : null, maxBytes, traceDetail: $('trace-detail').value, traceOptions:traceControls(), removeBackground: $('remove-bg').checked, bgTolerance: Number($('bg-tolerance').value), bgMode: document.querySelector('[name="bg-mode"]:checked').value, bgColor:$('bg-color-source').value==='manual'?$('bg-color').value:null };
  if (!planReview && workspaceMode!=='video' && settings.removeBackground && settings.format === 'original' && eligibleItems().some(item => item.format === 'jpg')) { notice('JPEG cannot save transparency. Choose PNG, WebP, AVIF or SVG to remove the background.'); return; }
  const requestedMode = mode();
  const eligible=eligibleItems();
  if(!eligible.length){notice('Add files supported by this tool first.');return;}
  if(eligible.some(item=>item.kind==='video')){
    const engine=await api.getVideoEngine();
    videoEngineReady=!!engine.available;videoEngineVersion=engine.version||'';
    videoEngineCodecs=engine.codecs||{};
    updateVideoChoices();updateVideoControls();
    if(!videoEngineReady){notice('Video compression is unavailable. Try restarting Chomp.');return;}
  }
  if(requestedMode==='replace' && items.some(item=>!item.rootId || item.kind==='video'||['ico','heic','heif'].includes(item.format))){
    notice('Video, icon, and HEIC files cannot be replaced in place. Choose Duplicate folder or Media only.');
    return;
  }
  const pending = folderRoots.length || eligible.every(i => i.status === 'done') ? [...eligible] : eligible.filter(i => i.status !== 'done');
  const outputMode=requestedMode==='images'&&pending.length===1?'files':requestedMode;
  const single=pending.length===1&&outputMode==='files'?pending[0]:null;
  const singleJob=single&&planReview?batchPlans.get(single.id):null;
  const singleFormat=single?(single.kind==='video'?(singleJob?.video.format||$('video-format').value):((singleJob?.settings||settings).format==='original'?defaultOutput(single):(singleJob?.settings||settings).format)):null;
  $('video-source-player').pause();resetVideoComparison();closeVectorEditor();stopPreview();running=true;stopped=false;buttonState();notice('');$('summary').hidden=true;$('preview-status').textContent='Exporting…';
  $('compress').hidden = true; $('cancel').hidden = false; $('cancel').disabled = false; $('cancel').textContent = 'Stop'; $('progress-wrap').hidden = false;
  document.querySelectorAll('.remove').forEach(el => el.disabled = true);
  let destinationCanceled=false, completed = 0, failed = 0, original = 0, compressed = 0, batch = null, startupError = null;
  $('progress').value = 0;
  try {
    $('progress-text').textContent = outputMode === 'copy' ? 'Copying folder contents…' : 'Preparing output…'; $('progress-count').textContent = '';
    batch = await api.beginBatch({ ids: pending.map(item => item.id), mode: outputMode, chooseDestination:true, singleFormat, maxBytes:planReview?null:maxBytes, ...(planReview?{maxBytesById:Object.fromEntries(pending.map(i=>[i.id,batchPlans.get(i.id).settings.maxBytes]))}:{}) });
    if(!batch){destinationCanceled=true;return;}
    for (const item of pending) {
      if (stopped) break;
      updateItem(item, 'Processing…', 'working');
      $('progress-text').textContent = item.kind==='video' ? 'Encoding video' : 'Processing images';
      $('progress-count').textContent = `${completed + failed + 1} / ${pending.length}`;
      try {
        const job=planReview?batchPlans.get(item.id):null;
        const itemSettings=job?.settings||settings;
        if(item.kind==='video'){
          currentVideoProgress={ id:item.id, processed:completed+failed, total:pending.length };
          const saved=await api.compressVideo({
            id:item.id, batchId:batch.id,
            format:job?.video.format||$('video-format').value, preset:job?.video.preset||$('video-preset').value,
            codec:job?.video.codec||$('video-codec').value
          });
          item.outputSize=saved.size;
          const savings=Math.round((1-item.outputSize/item.size)*100);
          updateItem(item, savings>=0 ? '−'+savings+'%' : '+'+Math.abs(savings)+'% larger','done');
          item.el.querySelector('.detail').textContent=bytes(item.size)+' → '+bytes(item.outputSize);
          item.el.title='Saved as '+saved.filename;
          completed++; original+=item.size;compressed+=item.outputSize;
          currentVideoProgress=null;
        } else {
        const data = await api.readImage(item.id);
        const inputSize = item.size;
        const format = itemSettings.format === 'original' ? defaultOutput(item) : itemSettings.format;
        const cache=item.vectorEditor;
        let result;
        if(cache && cache.signature===(job?.signature||vectorSignature()) && format==='svg'){
          const hash=await sourceSha256(data);
          if(hash!==cache.sourceHash)
            throw new Error('Source image changed since editing. Remove and add the image again.');
          result={bytes:editedSvgBytes(cache.doc),width:cache.doc.width,height:cache.doc.height};
        }else{
          result=await encode(data, { ...itemSettings, format, sourceFormat: item.format });
        }
        const saved = await api.saveImage({ id: item.id, batchId: batch.id, format, bytes: result.bytes });
        item.outputSize = result.bytes.byteLength;
        const saving = Math.round((1 - item.outputSize / inputSize) * 100);
        updateItem(item, saving >= 0 ? `−${saving}%` : `+${Math.abs(saving)}% larger`, 'done');
        item.el.querySelector('.detail').textContent = `${bytes(inputSize)} → ${bytes(item.outputSize)} · ${result.width} × ${result.height}`;
        item.el.title = `Saved as ${saved.filename}`;
        if (result.thumbnail) { if (item.url) { URL.revokeObjectURL(item.url); urls.delete(item.url); } const url = URL.createObjectURL(new Blob([result.thumbnail], { type: 'image/webp' })); urls.add(url); item.url = url; const img = document.createElement('img'); img.src = url; img.alt = ''; item.el.querySelector('.thumbnail').replaceChildren(img); }
        completed++; original += inputSize; compressed += item.outputSize;
        }
      } catch (error) {
        currentVideoProgress=null;
        if(stopped && item.kind==='video'){
          updateItem(item,'Stopped · retry','ready');
          item.el.querySelector('.detail').textContent=bytes(item.size);
          break;
        }
        failed++; updateItem(item, 'Failed · retry', 'error'); item.el.title = error.message;
        item.el.querySelector('.detail').textContent = error.message;
      }
      $('progress').value = (completed + failed) / pending.length * 100;
    }
  } catch (error) { startupError = error.message; notice(error.message); }
  finally {
    if (batch) await api.endBatch(batch.id);
    running = false;currentVideoProgress=null; if (worker) { worker.terminate(); worker = null; }
    $('compress').hidden = false; $('cancel').hidden = true; $('progress-wrap').hidden = true;
    document.querySelectorAll('.remove').forEach(el => el.disabled = false); buttonState(); $('format').onchange();
    if(destinationCanceled){if(selectedItem())queuePreview();return;}
    if(completed>0&&!planReview)rememberRecipe();
    if(completed>0&&planReview)rememberPlannedRecipes(pending.filter(i=>i.status==='done'));
    if(guided)void analyzeBatch();
    const delta = original - compressed;
    $('summary').replaceChildren();
    const mark = document.createElement('span'); mark.className = 'summary-icon'; mark.innerHTML = icon('check');
    const text = document.createElement('div'); const title = document.createElement('strong'); title.textContent = startupError ? stopped ? 'Batch stopped' : 'Batch could not start' : stopped ? 'Batch stopped' : failed ? 'Processing finished with errors' : 'Processing complete';
    const detail = document.createElement('p'); detail.textContent = `${completed} ${outputMode === 'replace' ? 'replaced' : 'saved'}${failed ? ` · ${failed} failed` : ''}${batch?.preservedCount ? ` · ${batch.preservedCount} other files copied unchanged` : ''}${completed ? ` · ${delta >= 0 ? bytes(delta) + ' saved' : bytes(-delta) + ' larger'} · ${bytes(original)} → ${bytes(compressed)}` : ''}${stopped ? ' · Remaining files stay in the queue.' : ''}`;
    text.append(title, detail); const open = document.createElement('button'); open.className = 'button secondary'; open.innerHTML = `${icon('folder')}Open folder`; open.onclick = () => api.showOutput().catch(e => notice(e.message));
    $('summary').append(mark,text);
     if(batch)$('summary').append(open);
     const next = document.createElement('button');
     next.type = 'button'; next.className = 'button secondary';
     next.innerHTML = icon('refresh') + ' New batch';
     next.onclick = clearBatch;
     $('summary').append(next);
     $('summary').hidden=false;
    if(selectedItem())queuePreview();
  }
};
let updateState = { version: '2.5.2', mode: 'unavailable', status: 'idle', availableVersion: null, progress: 0 };
let lastUpdateNotice = '';
let updateDialogOpen = false;
let updateReturnFocus = null;
let productSelection=new Set(),productVersion=null;function renderProductChoice(state){const split=['split-offer','split-downloading','split-ready'].includes(state.status),panel=$('updates-products');panel.hidden=!split;if(!split)return;const list=$('updates-product-list');if(productVersion!==state.availableVersion){productVersion=state.availableVersion;productSelection=new Set(state.productTrack==='converter'?['converter']:[]);}list.replaceChildren();for(const product of state.products||[]){const row=document.createElement('div');row.className='update-product-row';const title=document.createElement('strong');title.textContent=product.label;const detail=document.createElement('small');detail.textContent=Math.ceil(product.size/1048576)+' MB';const label=document.createElement('label');if(state.status==='split-ready'){const b=document.createElement('button');b.type='button';b.className='button secondary';b.textContent=product.opened?'Open installer again':'Open installer';b.onclick=async()=>{b.disabled=true;try{renderUpdateState(await api.openSplitProduct(product.id));}catch(e){$('updates-product-error').textContent=e.message;b.disabled=false;}};label.append(title,detail);row.append(label,b);}else{const check=document.createElement('input');check.type='checkbox';check.checked=productSelection.has(product.id);check.disabled=state.status!=='split-offer';check.onchange=()=>{if(check.checked)productSelection.add(product.id);else productSelection.delete(product.id);$('updates-product-download').disabled=!productSelection.size;};label.append(check,title,detail);row.append(label);}list.append(row);}$('updates-product-download').hidden=state.status!=='split-offer';$('updates-product-download').disabled=!productSelection.size;$('updates-product-skip').disabled=state.status==='split-downloading';$('updates-product-skip').textContent=state.status==='split-ready'?'Finish / skip remaining installers':'Skip this release';$('updates-product-error').textContent=state.error||'';}

function syncConvertSettingsIndicator(){
 const trigger=convertWorkspace?.q('[data-settings]');if(!trigger)return;
 const available=['available','downloading','ready','split-offer','split-downloading','split-ready'].includes(updateState.status);
 trigger.querySelector('[data-update-dot]').hidden=!available;
 trigger.setAttribute('aria-label',available?'Settings — update available':'Settings');
 trigger.title=available?'Settings — update available':'Settings';
 if(focusedWorkspace){focusedWorkspace.gear.querySelector('[data-update-dot]').hidden=!available;focusedWorkspace.gear.title=trigger.title;focusedWorkspace.gear.setAttribute('aria-label',trigger.title);}
}
function renderUpdateState(state) {
  if (!state || typeof state !== 'object') return;
  updateState = state;
  syncConvertSettingsIndicator();
  renderProductChoice(state);
  $('product-track').value=state.productTrack||'follow';const transitionAvailable=!!state.productTransitionVersion&&['automatic','manual','mac'].includes(state.mode)&&!preview;$('product-track-panel').hidden=!transitionAvailable;$('product-track').disabled=!transitionAvailable||!api?.setProductTrack||['checking','downloading','ready','installing','split-downloading','split-ready'].includes(state.status);
  $('updates-channel').value=state.channel==='beta'?'beta':'stable';
  $('updates-channel').disabled=!api?.setUpdateChannel||state.mode==='store'||['checking','downloading','ready','installing','split-downloading','split-ready'].includes(state.status);
  $('updates-channel-panel').hidden=state.mode==='store'||state.product==='converter';
  $('app-version').textContent = 'v' + state.version;
  $('updates-version').textContent = (state.product==='converter'?'Chomp Convert ':'Chomp ') + state.version + (state.channel==='alpha'?' · Alpha channel':state.channel==='beta'?' · Beta channel':'');
  const available = ['available', 'downloading', 'ready','split-offer','split-downloading','split-ready'].includes(state.status);
  $('update-indicator').hidden = !available;$('update-indicator').textContent=['ready','split-ready'].includes(state.status)?'Ready':['downloading','split-downloading'].includes(state.status)?'Updating':'Update';$('update-indicator').title=available?'Chomp '+state.availableVersion+' available':'';$('updates-open').setAttribute('aria-label',available?'Settings — update '+state.availableVersion+' available':'Settings');
  const messages = {
    idle: 'Check for updates.',
    checking: 'Checking…',
    current: 'Up to date.',
    available: 'Version ' + state.availableVersion + ' is available.',
    downloading: 'Downloading…',
    installing: 'Preparing installation…',
    ready: 'Update downloaded.',
    error: state.error || 'Update check failed.',
    unavailable: state.product==='converter'?'Updates require a supported installed Chomp Convert build.':'Update checks are available in the installed app.',
    store: 'Updates are managed by Microsoft Store.',
    'move-required': state.product==='converter'?'Move Chomp Convert to Applications, then reopen it to enable updates.':'Move Chomp to Applications to enable in-app updates.',
    'split-offer':'New standalone products are available. Choose which to install.', 'split-downloading':'Downloading and verifying selected installers…','split-ready':'Downloads verified. Open each chosen installer to complete installation.','split-skipped':'This product transition release was skipped.'
  };
  $('updates-message').textContent = state.error || messages[state.status] || 'Check for updates.';
  $('updates-progress-wrap').hidden = !['downloading','split-downloading'].includes(state.status);
  $('updates-progress').value = state.progress || 0;
  $('updates-percent').textContent = (state.progress || 0) + '%';
  $('updates-check').disabled = ['checking', 'downloading', 'ready', 'installing','split-downloading','split-ready'].includes(state.status) || ['unavailable', 'store','mac-move'].includes(state.mode);
  $('updates-action').hidden = !['available', 'ready', 'move-required'].includes(state.status)||(state.product==='converter'&&state.status==='move-required');
  $('updates-action').disabled = state.status === 'downloading' || running;
  $('updates-action').textContent = state.status === 'ready' ? (state.product==='converter'&&state.mode!=='mac'?'Install update':'Restart & install') :
    state.mode === 'mac-move' ? 'Move to Applications' :
    state.product==='converter'?'Download update':state.manualChannelDownload ? 'Get installer' : ['automatic', 'mac'].includes(state.mode) ? 'Download update' : 'Get update';
  $('updates-warning').hidden = !state.manualChannelDownload && state.mode !== 'manual' && state.mode !== 'mac-move';
  $('updates-warning').textContent = state.manualChannelDownload ? 'Portable builds require manual installation. Save your work before installing.' : state.mode === 'mac-move'
    ? (state.product==='converter'?'Move Chomp Convert to Applications once to enable in-app updates.':'Move Chomp to Applications once to enable in-app updates.')
    : state.mode === 'manual' ? (state.product==='converter'?'This is a portable or ZIP build. The verified installer will install Chomp Convert.':'Portable builds require manual installation.') : '';
  if (['available','ready','split-offer','split-ready'].includes(state.status) &&
      !updateDialogOpen && state.availableVersion && lastUpdateNotice !== state.availableVersion + ':' + state.status) {
    lastUpdateNotice = state.availableVersion + ':' + state.status;
    $('updates-toast-message').textContent = state.status.startsWith('split-')?'New Chomp product choices available':state.status === 'ready' ? 'Update ready to install' : 'Chomp ' + state.availableVersion + ' available';
    $('updates-toast').hidden = false;
  }
  if (state.status === 'move-required' && lastUpdateNotice !== 'move-required') {
    lastUpdateNotice = 'move-required';
    $('updates-toast-message').textContent = 'Move Chomp to Applications';
    $('updates-toast').hidden = false;
  }
  if (['current','idle','unavailable','store','split-skipped'].includes(state.status)) $('updates-toast').hidden = true;
}

function openUpdateDialog(section='updates') { if(running||scanning){notice('Finish the current operation first.');return;}updateDialogOpen=true;$('updates-toast').hidden=true;auxiliaryWorkspace?.openSettings(section); }
function closeUpdateDialog() {if(auxiliaryWorkspace?.closeSettingsOverlay())return;updateDialogOpen=false;setWorkspace(workspaceMode);}
$('updates-open').onclick = ()=>openUpdateDialog(['available','downloading','ready','split-offer','split-downloading','split-ready'].includes(updateState.status)?'updates':'general');
$('updates-toast-open').onclick = ()=>openUpdateDialog('updates');
$('updates-toast-dismiss').onclick = () => { $('updates-toast').hidden = true; };

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && updateDialogOpen) closeUpdateDialog();
});
$('product-track').onchange=async()=>{const select=$('product-track');select.disabled=true;try{renderUpdateState(await api.setProductTrack(select.value));lastUpdateNotice='';$('updates-toast').hidden=true;if(!['unavailable','store','mac-move'].includes(updateState.mode))renderUpdateState(await api.checkForUpdates());}catch(e){renderUpdateState(updateState);$('updates-message').textContent=e.message;}};
$('updates-channel').onchange=async()=>{
  const select=$('updates-channel'),next=select.value,old=updateState.channel||'stable';
  if(next==='beta'&&!window.confirm('Join the Chomp Beta Program? Preview versions may contain bugs.')){select.value=old;return;}
  select.disabled=true;
  try{renderUpdateState(await api.setUpdateChannel(next));lastUpdateNotice='';$('updates-toast').hidden=true;if(!['unavailable','store','mac-move'].includes(updateState.mode))renderUpdateState(await api.checkForUpdates());}
  catch(error){renderUpdateState(updateState);$('updates-message').textContent=error.message;}
};
$('updates-check').onclick = async () => {
  if (!api?.checkForUpdates) return;
  try { renderUpdateState(await api.checkForUpdates()); }
  catch (error) { $('updates-message').textContent = error.message; }
};
$('updates-product-download').onclick=async()=>{try{renderUpdateState(await api.downloadSplitProducts([...productSelection]));}catch(e){$('updates-product-error').textContent=e.message;}};
$('updates-product-skip').onclick=async()=>{try{renderUpdateState(await api.skipSplitUpdate());}catch(e){$('updates-product-error').textContent=e.message;}};
$('updates-action').onclick = async () => {
  if (!api) return;
  try {
    if (updateState.status === 'ready') await api.installUpdate();
    else if (updateState.status === 'available' || updateState.status === 'move-required') renderUpdateState(await api.downloadUpdate());
  } catch (error) { $('updates-message').textContent = error.message; }
};
if (api?.getUpdateState && api?.onUpdateStatus) {
  api.onUpdateStatus(renderUpdateState);
  api.getUpdateState().then(renderUpdateState).catch(error => {
    $('updates-message').textContent = error.message;
  });
} else {
  renderUpdateState(updateState);
}

// Personal preset library is local to the Chomp application profile.
const presetKey='chomp.processing-presets.v1';let recipes=[];try{const raw=localStorage.getItem(presetKey);if(raw)recipes=parseRecipes(raw);}catch(error){console.warn('Preset library:',error.message);}
function persistRecipes(next){localStorage.setItem(presetKey,JSON.stringify({version:1,presets:next}));recipes=next;refreshRecipes(activeRecipe?.id||'');if(guide&&!guide.hidden)renderGuide();}
function captureRecipe(name,description='',favorite=false,id=crypto.randomUUID()){const values={};for(const k of recipeFields){const el=$(k);values[k]=el.type==='checkbox'?el.checked:el.value;}return cleanRecipe({id,name,description,favorite,workspace:workspaceMode,media:activeRecipe?mediaRules(activeRecipe):undefined,values,bgMode:document.querySelector('[name="bg-mode"]:checked').value});}
function refreshRecipes(selected=''){const select=$('preset-select');select.replaceChildren(new Option('Choose a preset…',''),...[...recipes].sort((a,b)=>Number(b.favorite)-Number(a.favorite)||a.name.localeCompare(b.name)).map(p=>new Option((p.favorite?'★ ':'')+p.name,p.id)));select.value=selected;$('preset-summary').textContent=recipes.find(p=>p.id===selected)?presetSummary(recipes.find(p=>p.id===selected)):'Save your current settings to reuse them in one click.';}
function applyRecipe(p){
 if(running||scanning)return;const v=resolveRecipeValues(p);const folder=document.querySelector('[name="folder-mode"][value="copy"]');if(mode()==='replace')folder.checked=true;
 activeRecipe=p;const m=mediaRules(p);setWorkspace(m.images&&m.videos?'compress':m.videos?'video':v.format==='svg'?'vectorize':p.workspace==='video'?'convert':p.workspace,true);
 for(const k of recipeFields){if(k==='pdf-import-toggle'||k==='format'||!Object.hasOwn(v,k))continue;const el=$(k),value=v[k];if(el.type==='checkbox'){if(typeof value==='boolean')el.checked=value;}else if(el.tagName==='SELECT'){if([...el.options].some(o=>o.value===value))el.value=value;}else if(el.type==='color'){if(/^#[a-f0-9]{6}$/i.test(value))el.value=value;}else if(typeof value==='string'&&Number.isFinite(Number(value))&&value.trim()&&(!el.min||Number(value)>=Number(el.min))&&(!el.max||Number(value)<=Number(el.max)))el.value=value;}
 if([...$('format').options].some(o=>o.value===v.format))$('format').value=v.format;
 document.querySelector('[name="bg-mode"][value="'+p.bgMode+'"]').checked=true;
 for(const k of ['resize','limit-size','remove-bg','bg-color-source','format','video-codec'])$(k).onchange?.();document.querySelector('[name="bg-mode"]:checked').onchange?.();for(const k of ['bg-tolerance','trace-smoothing','trace-corners','trace-cleanup'])$(k).oninput?.();
 $('pdf-import-toggle').checked=v['pdf-import-toggle']===true;
 if(!loadingPreviewRecipe&&!editingIds&&!planReview&&$('pdf-import-toggle').checked&&pendingPdfs.length)$('pdf-import-toggle').onchange?.();
 syncTraceDetail();if($('format').value!=='svg')quality();refreshRecipes(p.id);if(!loadingPreviewRecipe)notice('Workflow applied: '+p.name+' · '+(m.images?'Images':'')+(m.images&&m.videos?' + ':'')+(m.videos?'Videos':'')+'. Select Export when ready.');queuePreview();buttonState();
}
const presetDialog=document.createElement('dialog');presetDialog.className='chomp-dialog preset-dialog';presetDialog.innerHTML='<header><h2>Personal presets</h2><button data-close aria-label="Close">×</button></header><section class="extras-body"><p class="hint">Save a complete processing recipe. Applying it never starts an export or overwrites originals.</p><label>Name<input id="preset-name" maxlength="80" placeholder="Isometrics · PNG 1080"></label><label>Description<textarea id="preset-description" maxlength="240" rows="2" placeholder="Optional notes"></textarea></label><label><input id="preset-favorite" type="checkbox"> Favorite</label><button id="preset-create" class="button primary" type="button">Save current settings as new preset</button><div id="preset-library"></div><div class="preset-transfer"><button id="preset-export" type="button">Export library</button><button id="preset-import" type="button">Import library</button><input id="preset-file" type="file" accept=".json,application/json" hidden></div><p id="preset-status" role="status"></p></section>';document.body.append(presetDialog);
const pq=id=>presetDialog.querySelector('#preset-'+id),presetStatus=msg=>pq('status').textContent=msg;
function manageRecipes(){pq('library').replaceChildren();for(const p of [...recipes].sort((a,b)=>Number(b.favorite)-Number(a.favorite)||a.name.localeCompare(b.name))){const row=document.createElement('div');row.className='preset-library-row';const title=document.createElement('strong');title.textContent=(p.favorite?'★ ':'')+p.name;const desc=document.createElement('small');desc.textContent=presetSummary(p)+(p.description?' · '+p.description:'');const actions=document.createElement('div');for(const [label,fn] of [['Apply',()=>{applyRecipe(p);presetDialog.close();}],['Edit workflow',()=>{presetDialog.close();wizard.open(p,'edit');}],['Replace settings',()=>{if(window.confirm('Replace the saved procedure with the current settings?')){persistRecipes(recipes.map(a=>a.id===p.id?captureRecipe(p.name,p.description,p.favorite,p.id):a));manageRecipes();}}],['Duplicate',()=>{if(recipes.length>=100)throw Error('Preset library is full.');persistRecipes([...recipes,{...p,id:crypto.randomUUID(),name:(p.name+' copy').slice(0,80)}]);manageRecipes();}],['Delete',()=>{if(window.confirm('Delete preset '+p.name+'?')){persistRecipes(recipes.filter(a=>a.id!==p.id));manageRecipes();}}]]){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=()=>{try{fn();}catch(error){presetStatus(error.message);}};actions.append(b);}row.append(title,desc,actions);pq('library').append(row);}}
function openPresets(save=false){if(running||scanning)return;pq('name').value='';pq('description').value='';pq('favorite').checked=false;delete pq('create').dataset.edit;pq('create').textContent='Save current settings as new preset';presetStatus('');manageRecipes();presetDialog.showModal();if(save)pq('name').focus();}
presetDialog.querySelector('[data-close]').onclick=()=>presetDialog.close();
$('preset-manage').onclick=()=>openPresets();$('preset-save').onclick=()=>openPresets(true);$('preset-select').onchange=()=>{const p=recipes.find(p=>p.id===$('preset-select').value);if(p)applyRecipe(p);else{activeRecipe=null;if(preferredFormats.compress==='svg')preferredFormats.compress='webp';refreshRecipes();syncOutputFormats();buttonState();queuePreview();}};
pq('create').onclick=()=>{try{const existing=recipes.find(p=>p.id===pq('create').dataset.edit),name=pq('name').value.trim();if(!name)throw Error('Enter a preset name.');if(!existing&&recipes.length>=100)throw Error('Preset library is full.');const p=existing?cleanRecipe({...existing,name,description:pq('description').value,favorite:pq('favorite').checked}):captureRecipe(name,pq('description').value,pq('favorite').checked);persistRecipes(existing?recipes.map(a=>a.id===p.id?p:a):[...recipes,p]);refreshRecipes(activeRecipe?.id||'');manageRecipes();delete pq('create').dataset.edit;pq('create').textContent='Save current settings as new preset';pq('name').value='';pq('description').value='';pq('favorite').checked=false;presetStatus('Saved '+p.name+'.');}catch(error){presetStatus(error.message);}};
pq('export').onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify({version:1,presets:recipes},null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='Chomp-presets.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);};
pq('import').onclick=()=>pq('file').click();pq('file').onchange=async()=>{const file=pq('file').files[0];pq('file').value='';if(!file)return;try{if(file.size>1024*1024)throw Error('Preset library exceeds 1 MB.');const incoming=parseRecipes(await file.text());if(recipes.length+incoming.length>100)throw Error('Import exceeds the 100-preset limit.');persistRecipes([...recipes,...incoming.map(p=>({...p,id:crypto.randomUUID()}))]);manageRecipes();presetStatus('Imported '+incoming.length+' presets.');}catch(error){presetStatus(error.message);}};
const wizard=mountPresetWizard({optionsFor:(key,workspace)=>{if(key==='format')return (workspace==='compress'?[...outputFormats.compress,'svg']:(outputFormats[workspace]||['png'])).map(k=>[k,optionLabels.get(k)||k]);return [...$(key).options].map(o=>[o.value,o.textContent]);},onSave:(p,mode)=>{if(mode!=='edit'&&recipes.length>=100)throw Error('Preset library is full.');persistRecipes(mode==='edit'?recipes.map(a=>a.id===p.id?p:a):[...recipes,p]);refreshRecipes(activeRecipe?.id||'');notice('Saved personal workflow: '+p.name+' — select it to apply.');}});
$('preset-wizard').onclick=()=>{if(!running&&!scanning)wizard.open();};
refreshRecipes();
setWorkspace('compress');updatePreviewSplit();buttonState();
auxiliaryWorkspace=(guided&&!createEditor?mountConvertSettings:mountExtras)({api:settingsApi,product:createEditor?'unified':'converter',createEditor:createEditor?options=>createEditor({...options,api:editorApi,importSelectedMedia:queueArtworkSource({selectedItem,readImage:api?.readImage})}):null,isBusy:()=>running||scanning,notify:notice,onShow:kind=>{if(kind==='settings-overlay'){updateDialogOpen=true;return;}if(kind==='studio'){updateDialogOpen=false;if(document.documentElement.dataset.platform==='darwin'&&studioSidebarBefore===null){studioSidebarBefore=sidebarCollapsed;setSidebarCollapsed(true,false);}}else{restoreStudioSidebar();updateDialogOpen=true;}$('processing-workspace').hidden=true;document.documentElement.dataset.activeWorkspace=kind;for(const el of document.querySelectorAll('button[data-workspace],#studio-open,#updates-open')){const active=el.id===(kind==='studio'?'studio-open':'updates-open');el.classList.toggle('active',active);el.setAttribute('aria-current',active?'page':'false');}},onHide:()=>{restoreStudioSidebar();updateDialogOpen=false;},onOverlayClose:()=>{updateDialogOpen=false;},onBack:()=>setWorkspace(workspaceMode),onDefaults:p=>{converterDefaultQuality=p.defaultQuality??80;if(!running&&(!guided||!selectedItem())){$('quality').value=converterDefaultQuality;quality();}}});
if(api){api.getPreferences().then(p=>{converterDefaultQuality=p.defaultQuality??80;$('quality').value=converterDefaultQuality;quality();if(guided&&!createEditor&&p.converterStartup&&p.converterStartup!=='batch'&&workspaceCopy[p.converterStartup]&&!items.length&&!scanning){showGuide(false);setWorkspace(p.converterStartup);}else if(p.startupWorkspace==='studio'&&createEditor)auxiliaryWorkspace.openStudio();else if(!guided&&workspaceCopy[p.startupWorkspace])setWorkspace(p.startupWorkspace);}).catch(e=>notice(e.message));$('pdf-import-toggle').onchange=async()=>{if(!$('pdf-import-toggle').checked||!pendingPdfs.length)return;const ids=pendingPdfs.map(p=>p.id);await importFiles(async()=>{const result=await api.extractPendingPdfs(ids);return result;});};}else $('pdf-import-toggle').disabled=true;

  if(preview||guided){$('product-track-panel').hidden=true;$('updates-channel-panel').hidden=true;}
  if(guided)mountGuide();
  return {get workspace(){return workspaceMode;},openSettings:section=>auxiliaryWorkspace.openSettings(section),openStudio:()=>auxiliaryWorkspace.openStudio()};
}
