import {icon} from './app-icons.js';
// Compose the same processing primitives into the Convert 3 focused workspace.
// Move the real nodes, not clones: IDs, event handlers, workers and drafts survive.
const tools=[['compress','Compress'],['convert','Convert formats'],['vectorize','Vectorize'],['video','Video'],['metadata','Metadata']];
export function mountFocusedWorkspace({onHome,onTool,onSettings,onClear,onAddFolder}){
 const main=document.querySelector('#processing-workspace'),header=main.querySelector(':scope>.intro'),workspace=main.querySelector(':scope>.workspace'),title=header.querySelector('#workspace-title'),actions=header.querySelector('.header-actions');
 const q=id=>document.getElementById(id);
 header.classList.add('convert-focused-header');workspace.classList.add('convert-focused-body');
 const heading=document.createElement('div');heading.className='focused-heading';heading.innerHTML='<span data-focus-context>CONVERT / TOOLS</span>';title.before(heading);heading.append(title);
 const home=document.createElement('button');home.type='button';home.className='focused-home button secondary';home.innerHTML='<span aria-hidden="true">‹</span> Library';home.title='Back to batch library';home.setAttribute('aria-label','← Batch');home.onclick=onHome;heading.before(home);
 const toolSelect=document.createElement('select');toolSelect.className='focused-tool-select';toolSelect.setAttribute('aria-label','Conversion tool');for(const [key,name] of tools)toolSelect.append(new Option(name,key));toolSelect.onchange=()=>onTool(toolSelect.value);
 const toolLabel=document.createElement('label');toolLabel.className='focused-tool-picker';toolLabel.append(toolSelect);actions.prepend(toolLabel);
 const gear=document.createElement('button');gear.type='button';gear.className='convert-settings-trigger';gear.setAttribute('aria-label','Settings');gear.title='Settings';gear.innerHTML=icon('settings')+'<span data-update-dot hidden></span>';gear.onclick=onSettings;actions.append(gear);
 const clear=q('new-batch');clear.className='convert-settings-trigger convert-clear-trigger';clear.title='Clear batch';clear.setAttribute('aria-label','Clear batch');clear.onclick=onClear;
 const folder=document.createElement('button');folder.type='button';folder.className='button secondary focused-folder';folder.innerHTML=icon('folder')+'<span>Add folder</span>';folder.onclick=onAddFolder;q('add').after(folder);
 const media=document.createElement('section');media.className='focused-media';media.hidden=true;media.setAttribute('aria-label','Batch files');media.innerHTML='<div class="focused-media-heading"><strong>Files</strong><span data-focus-count></span><small data-focus-hint>Select a file to inspect its result.</small></div>';
 const queue=q('queue');media.append(queue);header.after(media);
 const settings=workspace.querySelector('.settings-panel'),scroll=settings.querySelector('.settings-scroll'),footer=settings.querySelector('.settings-footer');
 const presets=q('processing-presets'),presetDetails=document.createElement('details');presetDetails.className='focused-presets';presetDetails.innerHTML='<summary>Workflows &amp; presets</summary>';presets.before(presetDetails);presetDetails.append(presets);
 // Output policy belongs to the export area, outside the fieldset disabled for review.
 const folderPolicy=q('quick-panel');footer.prepend(folderPolicy);
 const context=document.createElement('p');context.className='focused-panel-context';scroll.querySelector('h2').after(context);
 return {gear,sync({tool,review,editing,count,eligible,busy,hasBatch,updateAvailable}){
  header.dataset.focusMode=review?'review':editing?'selection':'tool';
  workspace.dataset.focusMode=header.dataset.focusMode;
  heading.querySelector('[data-focus-context]').textContent=review?'CONVERT / EXPORT REVIEW':editing?'CONVERT / FILE ADJUSTMENTS':'CONVERT / TOOLS';
  if(review)title.textContent='Review & export';else title.textContent=tools.find(([key])=>key===tool)?.[1]||'Conversion';
  toolSelect.value=tool;toolLabel.hidden=review;toolSelect.disabled=busy;for(const option of toolSelect.options)option.disabled=editing&&option.value==='metadata';
  home.disabled=busy;gear.disabled=busy;folder.disabled=busy;folder.hidden=review||editing;q('add').hidden=review||editing;
  clear.hidden=!hasBatch;clear.disabled=busy;clear.innerHTML=icon('trash');
  media.hidden=!count;media.querySelector('[data-focus-count]').textContent=count+' '+(count===1?'file':'files');media.querySelector('[data-focus-hint]').textContent=review?'Only planned files are shown.':editing?'Only the current selection is shown.':'Select a file to inspect its result.';
  context.textContent=review?'Each file keeps its own operation and settings.':editing?'Tune only this selection. Apply changes to return to the library.':'Adjust your result. Originals are retained by default.';
  presetDetails.hidden=review||tool==='metadata';gear.querySelector('[data-update-dot]').hidden=!updateAvailable;
  gear.title=updateAvailable?'Settings — update available':'Settings';
  gear.setAttribute('aria-label',gear.title);
 }};
}
