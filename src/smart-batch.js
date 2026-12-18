import {resolveRecipeValues} from './processing-presets.js';

import {normalizeTraceOptions} from './trace-options.js';
export const groupLabels={logo:'Likely logos & icons',photo:'Likely photographs',graphic:'Graphics & other images',vector:'Vector artwork',video:'Videos',metadata:'Metadata only',unknown:'Unclassified images'};
export function initialGroup(item){
 if(item.kind==='video'||item.kind==='metadata')return item.kind;
 if(item.format==='svg')return 'vector';
 if(item.format==='ico')return 'logo';
 return 'unknown';
}
// Local advisory classification; no network or model downloads. Compare
// foreground color structure, edge strengths and layout rather than counting
// raw colors across the background. Filename/folder hints are supporting evidence.
export function classifyPixels(data,name='',width=0,height=0){
 const total=data.length/4;if(!total)return 'unknown';
 if(!width||!height||width*height!==total){width=Math.sqrt(total);if(!Number.isInteger(width))width=total;height=total/width;}
 const tokens=name.toLowerCase().split(/[\\/_.\s-]+/);
 const logoHint=tokens.some(x=>/^(?:logos?|icons?|wordmarks?|brandmarks?|branding|marks?|stamps?|favicons?|emblems?|badges?)$/.test(x));
 const photoHint=tokens.some(x=>/^(?:photos?|photographs?|camera|dsc|img|portraits?)$/.test(x));
 const artHint=tokens.some(x=>/^(?:illustrations?|artwork|graphics?|banners?|posters?|designs?)$/.test(x));
 const quant=i=>((data[i]>>5)<<6)|((data[i+1]>>5)<<3)|(data[i+2]>>5);
 const delta=(i,j)=>Math.max(Math.abs(data[i]-data[j]),Math.abs(data[i+1]-data[j+1]),Math.abs(data[i+2]-data[j+2]));
 let transparent=0,opaque=0,edgeTotal=0,sharp=0,smooth=0,flat=0;
 const border=new Map();
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const i=4*(y*width+x);if(data[i+3]<32){transparent++;continue;}opaque++;
  if(x===0||y===0||x===width-1||y===height-1){const k=quant(i);border.set(k,(border.get(k)||0)+1);}
 }
 if(!opaque)return 'graphic';
 const borderTotal=[...border.values()].reduce((a,b)=>a+b,0),dominant=[...border].sort((a,b)=>b[1]-a[1])[0];
 const matte=dominant&&dominant[1]/Math.max(1,borderTotal)>.68?dominant[0]:null;
 const alpha=transparent/total,colors=new Map();let fg=0,matteCount=0;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const i=4*(y*width+x);if(data[i+3]<48)continue;const k=quant(i);
  if(matte!==null&&alpha<.08&&k===matte){matteCount++;continue;}
  fg++;colors.set(k,(colors.get(k)||0)+1);
  for(const j of [x+1<width?i+4:-1,y+1<height?i+4*width:-1]){
   if(j<0||data[j+3]<48)continue;const d=delta(i,j);edgeTotal++;if(d<=8)flat++;else if(d>=55)sharp++;else smooth++;
  }
 }
 const top=[...colors.values()].sort((a,b)=>b-a).slice(0,12).reduce((a,b)=>a+b,0)/Math.max(1,fg);
 const coverage=fg/total,flatRatio=flat/Math.max(1,edgeTotal),sharpRatio=sharp/Math.max(1,edgeTotal),smoothRatio=smooth/Math.max(1,edgeTotal);
 const isolated=alpha>.08||matteCount/total>.25,wide=width/height>2.2||height/width>2.2;
 const natural=colors.size>90&&top<.48&&smoothRatio>.30&&!isolated;
 if(natural||(!isolated&&photoHint&&colors.size>70&&top<.60))return 'photo';
 if(logoHint&&(isolated||wide||top>.60||flatRatio>.50)&&!natural)return 'logo';
 if(isolated&&coverage>.015&&(top>.83||flatRatio>.68)&&colors.size<100&&!artHint)return 'logo';
 if(wide&&isolated&&top>.65&&sharpRatio>smoothRatio*.65)return 'logo';
 if(artHint||isolated||top>.66||flatRatio>.55)return 'graphic';
 if(colors.size>100&&top<.48&&smoothRatio>.24)return 'photo';
 return 'unknown';
}
export async function inspectImage(item,read){
 if(initialGroup(item)!=='unknown')return initialGroup(item);
 // Keep memory bounded; large/unsupported sources remain manually classifiable.
 if(item.size>32*1024*1024)return 'unknown';
 let bitmap,sample;
 try{
  const raw=await read(item.id);
  bitmap=await createImageBitmap(new Blob([raw]));
  item.sourceWidth=bitmap.width;item.sourceHeight=bitmap.height;
  const scale=Math.min(1,128/Math.max(bitmap.width,bitmap.height)),w=Math.max(1,Math.round(bitmap.width*scale)),h=Math.max(1,Math.round(bitmap.height*scale));
  const c=document.createElement('canvas');c.width=w;c.height=h;
  const ctx=c.getContext('2d',{willReadFrequently:true});ctx.imageSmoothingQuality='high';ctx.drawImage(bitmap,0,0,w,h);
  item.batchThumbnail=c.toDataURL('image/png');
  const pixels=ctx.getImageData(0,0,w,h).data;item.sourceHasAlpha=false;for(let i=3;i<pixels.length;i+=4)if(pixels[i]<250){item.sourceHasAlpha=true;break;}
  return classifyPixels(pixels,item.relative||item.name,w,h);
 }catch{return 'unknown';}finally{sample?.close();bitmap?.close();}
}
// Advisory, reversible settings; never remove a background or change source
// dimensions on the user's behalf. Used by quick actions and Smart reset.
// Suggestions never change a job until the user applies them.
export function recommendedImageFormat(item={}){
 const group=item.batchGroup||initialGroup(item);
 if(item.kind!=='image'||['svg','ico'].includes(item.format))return null;
 if(group==='logo')return {format:'png',label:'PNG',reason:'Lossless edges and transparency'};
 if(group==='photo')return {format:'webp',label:'WebP',reason:'Efficient photo compression'};
 if(group==='graphic')return {format:'png',label:'PNG',reason:'Preserve colors and sharp edges'};
 return {format:'webp',label:'WebP',reason:'Compact general-purpose image format'};
}
// A quality suggestion is a starting point, not an estimate of visual
// similarity or byte savings. Never silently change dimensions or format.
export function recommendedCompression(item={},target='original'){
 if(item.kind!=='image')return null;
 const format=target==='original'?item.format:target;
 if(!['jpg','webp','avif'].includes(format))return null;
 const group=item.batchGroup||initialGroup(item);
 const pixels=(item.sourceWidth||0)*(item.sourceHeight||0);
 const density=pixels&&item.size>0?item.size/pixels:null;
 const alreadyCompact=density!==null&&density<.15&&['jpg','webp','avif'].includes(item.format);
 const quality=group==='logo'||group==='graphic'?92:alreadyCompact?90:group==='photo'?82:85;
 const reason=group==='logo'||group==='graphic'?'Preserve fine lettering and sharp edges':alreadyCompact?'Already compact; avoid aggressive recompression':group==='photo'?'Balance photographic detail and file size':'Conservative starting quality for unclassified artwork';
 return {quality,reason,alphaWarning:format==='jpg'&&item.sourceHasAlpha===true};
}
export function recommendedTraceValues(item={}){
 const group=item.batchGroup||initialGroup(item),edge=Math.max(item.sourceWidth||0,item.sourceHeight||0);
 const base={'trace-detail':'balanced','trace-mode':'auto','trace-colors':'0','trace-smoothing':'50','trace-corners':'50','trace-cleanup':'50','trace-resolution':'standard'};
 if(group==='logo')return {...base,'trace-mode':'logo','trace-detail':'detailed','trace-corners':'70','trace-cleanup':'65','trace-resolution':edge>=1200?'high':'standard'};
 if(group==='photo')return {...base,'trace-mode':'photo','trace-smoothing':'65','trace-corners':'35','trace-cleanup':'65'};
 if(group==='graphic')return {...base,'trace-mode':'artwork','trace-corners':'60'};
 return base;
}
export function traceRecommendationLabel(item={}){
 const group=item.batchGroup||initialGroup(item);
 return ({logo:'Logo or lettering · crisp outlines',photo:'Photograph · simplified vector illustration',graphic:'Artwork · smooth curves and preserved colors',vector:'Existing vector · no tracing needed'})[group]||'Automatic · adapts to the artwork';
}
export function summarizeTraceSvg(svg){
 if(typeof svg!=='string'||svg.length>12_000_000)return null;
 const shapes=(svg.match(/<path\s/g)||[]).length;
 const gradients=(svg.match(/<(?:linearGradient|radialGradient)\s/g)||[]).length;
 const regions=(svg.match(/\bd="[^"]*"/g)||[]).reduce((n,d)=>n+(d.match(/M/g)||[]).length,0);
 return {shapes,gradients,regions};
}
export function importedVector(item={}){
 return item.kind==='image'&&item.format==='svg'&&['ai','eps'].includes(item.documentSource);
}
export function quickRecipe(action,item){
 const video=item.kind==='video', web=action==='web', vector=action==='vector',convert=action==='convert';
 if(!['optimize','web','vector','video','convert','export-svg'].includes(action))return null;
 if(action==='export-svg'&&!importedVector(item))return null;
 if(item.kind==='metadata'||(video&&(vector||convert))||(!video&&action==='video'))return null;
 const format=vector||action==='export-svg'?'svg':convert?(item.format==='png'?'webp':'png'):web&&!video?'webp':(['heic','heif'].includes(item.format)?'png':'original');
 return {id:'batch-'+action,name:{'export-svg':'Export SVG',web:'Optimize for web',vector:'Vectorize',video:'Compress video',optimize:'Reduce file size',convert:'Convert format'}[action],workspace:video?'video':vector||action==='export-svg'?'vectorize':web||convert?'convert':'compress',media:{images:!video,videos:video},bgMode:'edges',values:{
  format,quality:'80',resize:web&&!video,'resize-mode':'edge','max-size':'1920','target-width':'1080','target-height':'1080',
  'limit-size':false,'max-bytes':'500','size-unit':'1024','remove-bg':false,'bg-tolerance':'28','bg-color-source':'auto','bg-color':'#ffffff',
  ...recommendedTraceValues(vector?item:{}),
  'pdf-import-toggle':false,'video-preset':'balanced','video-format':web?'webm':'mp4','video-codec':web?'vp9':'h264'
 }};
}
export function jobFromRecipe(recipe){
 const v=resolveRecipeValues(recipe),format=v.format||'original';
 const resizeRecipe=v.resize&&v['resize-mode']!=='edge'?{mode:v['resize-mode'],width:Number(v['target-width']),height:Number(v['target-height'])}:null;
 const maxSize=v.resize?Number(v['max-size']):null;
 const maxBytes=v['limit-size']&&format!=='svg'?Math.floor(Number(v['max-bytes'])*Number(v['size-unit'])):null;
 if(v.resize&&(!Number.isInteger(maxSize)||maxSize<64||maxSize>32768)&&!resizeRecipe)throw Error('Maximum edge must be between 64 and 32,768 pixels.');
 if(resizeRecipe&&(!Number.isInteger(resizeRecipe.width)||!Number.isInteger(resizeRecipe.height)||resizeRecipe.width<1||resizeRecipe.height<1||resizeRecipe.width>32768||resizeRecipe.height>32768||resizeRecipe.width*resizeRecipe.height>160000000))throw Error('Invalid target dimensions.');
 if(maxBytes!==null&&(!Number.isInteger(maxBytes)||maxBytes<1024||maxBytes>512*1024*1024))throw Error('Set a file size between 1 KB and 512 MB.');
 const traceOptions=normalizeTraceOptions({mode:v['trace-mode'],colors:v['trace-colors'],smoothing:v['trace-smoothing'],corners:v['trace-corners'],cleanup:v['trace-cleanup'],resolution:v['trace-resolution']});
 const settings={format,quality:Number(v.quality),maxSize,resizeRecipe,maxBytes,traceDetail:v['trace-detail'],traceOptions,removeBackground:v['remove-bg']===true,bgTolerance:Number(v['bg-tolerance']),bgMode:recipe.bgMode,bgColor:v['bg-color-source']==='manual'?v['bg-color']:null};
 return {recipe:{...recipe,values:v},settings,video:{format:v['video-format'],preset:v['video-preset'],codec:v['video-codec']},signature:JSON.stringify({detail:settings.traceDetail,options:traceOptions,removeBackground:settings.removeBackground,tolerance:v['bg-tolerance'],area:recipe.bgMode,background:settings.bgColor,resize:v.resize?[v['max-size'],resizeRecipe]:null})};
}
export function canStage(item,job){
 if(item.kind==='metadata')return false;
 if(item.kind==='video')return job.recipe.media.videos;
 if(!job.recipe.media.images)return false;
 const target=job.settings.format==='original'?(['heic','heif'].includes(item.format)?'png':item.format):job.settings.format;
 if(target==='jpg'&&job.settings.removeBackground)throw Error('JPEG cannot preserve transparency. Choose another output format.');
 return true;
}
export function mountBatchWorkspace({getItems,getPreserved,getPending,getExclusions=()=>[],getPlans,getFocus=()=>null,onFocus,onCategory,getFolderMode=()=> 'copy',onQuick,onAdvanced,onPreview,onReview,onUnassign,onExtract,isBusy}){
 const el=document.createElement('section');el.className='smart-batch';
 el.innerHTML='<div class="batch-nav"><span class="batch-nav-title">Library</span><nav data-groups aria-label="File groups"></nav></div><div class="batch-main"><header class="batch-toolbar"><div><h2 data-group-title>All files</h2><span data-group-note></span></div><div class="batch-tools"><input type="search" data-search placeholder="Search" aria-label="Find a file"><button type="button" data-all>Select all</button><button type="button" data-none>Clear selection</button></div></header><div class="batch-column-head"><span></span><span>Name</span><span>Action</span><span></span></div><div data-list class="batch-list"></div><button data-more type="button" class="text-button">Show more</button><footer class="batch-footer"><div class="batch-context"><strong data-scope></strong><div class="batch-actions"><button type="button" data-action="export-svg" hidden>Export SVG</button><button type="button" data-action="optimize">Optimize</button><button type="button" data-action="web">For web</button><button type="button" data-action="convert">Convert format</button><button type="button" data-action="vector">Vectorize</button><button type="button" data-action="video">Compress video</button><button type="button" data-advanced>Customize…</button><button type="button" data-unassign>Keep unchanged</button></div><p data-info aria-live="polite"></p></div><div class="batch-export"><span data-count aria-live="polite"></span><button type="button" class="button primary" data-review>Review &amp; export</button></div></footer></div>';
 const q=s=>el.querySelector(s);let group='all',selected=new Set(),limit=100;
 const groupOf=i=>i.batchGroup||initialGroup(i);
 const media=()=>getItems().filter(i=>i.kind!=='metadata');
 const preserved=()=>[...getPreserved().map(e=>({...e,status:getFolderMode()==='copy'?'Keep unchanged':'Not exported'})),...getPending().map(e=>({...e,status:'Awaiting optional extraction',pending:true}))];
 const search=()=>q('[data-search]').value.trim().toLowerCase();
 const matchesText=(...parts)=>parts.filter(Boolean).join(' ').toLowerCase().includes(search());
 const matching=()=>media().filter(i=>(group==='all'||group==='media'||groupOf(i)===group)&&matchesText(i.relative,i.name,i.format,i.documentName));
 const selectedItems=()=>media().filter(i=>selected.has(i.id));
 const scopeItems=()=>selected.size?selectedItems():matching();
 const actions=['export-svg','optimize','convert','web','vector','video'];
 const names={'export-svg':'Export SVG',optimize:'Optimize',convert:'Convert format',web:'Optimize for web',vector:'Vectorize',video:'Compress video'};
 const compatible=(action,i)=>!!quickRecipe(action,i);
 const actionScope=action=>{const scope=scopeItems().filter(i=>compatible(action,i));return action==='vector'&&!selected.size&&['all','media'].includes(group)?scope.filter(i=>['logo','vector'].includes(groupOf(i))):scope;};
 function updateActions(){
  const n=selectedItems().length,busy=isBusy(),plans=getPlans(),scope=scopeItems();
  const matchingIds=new Set(matching().map(i=>i.id));const hidden=selectedItems().filter(i=>!matchingIds.has(i.id)).length;
  q('[data-count]').textContent=(n?n+' selected · ':'')+plans.size+' planned';
  q('[data-scope]').textContent=n?n+' selected'+(hidden?' · '+hidden+' outside filter':''):scope.length?'Apply to '+scope.length+' matching file'+(scope.length===1?'':'s'):'No matching media';
  for(const b of el.querySelectorAll('[data-action]')){
   const count=actionScope(b.dataset.action).length;b.hidden=!count;b.disabled=busy||!count;
   b.textContent=names[b.dataset.action]+(count>1?' · '+count:'');b.title='Apply to '+count+' compatible file(s)';b.setAttribute('aria-label',names[b.dataset.action]+' · '+count+' compatible file'+(count===1?'':'s'));
  }
  q('[data-advanced]').hidden=!scope.length;q('[data-advanced]').disabled=busy||!scope.length;
  q('[data-unassign]').hidden=!scope.some(i=>plans.has(i.id));q('[data-unassign]').disabled=busy||!scope.length;
  q('[data-review]').disabled=busy||!plans.size;
  q('[data-all]').hidden=!matching().length;q('[data-none]').hidden=!n;
  q('[data-all]').disabled=busy||matching().every(i=>selected.has(i.id));q('[data-none]').disabled=busy;
  q('[data-info]').textContent=group==='issues'?'These files could not be added. See the reason beside each file.':group==='preserved'?(getFolderMode()==='copy'?'Preserved in complete folder copy.':'Excluded from media-only output; sources unchanged.'):group==='metadata'?'Open a file to inspect or edit its metadata.':'Select files for targeted operations, or use suggestions on the current group.';
 }
 function showGroup(id){group=id;limit=100;selected.clear();q('[data-search]').value='';render();}
 function render(){
  const items=media(),metadata=getItems().filter(i=>i.kind==='metadata'),plans=getPlans(),kept=preserved(),issues=getExclusions();el.hidden=!items.length&&!metadata.length&&!kept.length&&!issues.length;
  const ids=new Set(items.map(i=>i.id));selected=new Set([...selected].filter(id=>ids.has(id)));for(const id of plans.keys())if(!ids.has(id))plans.delete(id);
  const groups=[['all','All files',items.length+metadata.length+kept.length+issues.length],['media','Media',items.length],...Object.entries(groupLabels).filter(([id])=>id!=='metadata').map(([id,label])=>[id,label,items.filter(i=>groupOf(i)===id).length]),['metadata','Metadata',metadata.length],['preserved','Preserved files',kept.length],['issues','Import issues',issues.length]].filter(x=>x[2]||x[0]==='all');
  if(!groups.some(x=>x[0]===group))group='all';
  const chosen=groups.find(x=>x[0]===group);
  q('[data-group-title]').textContent=chosen[1];q('[data-group-note]').textContent=chosen[2]+' file'+(chosen[2]===1?'':'s');
  q('[data-groups]').replaceChildren(...groups.map(([id,label,n])=>{const b=document.createElement('button');b.type='button';const name=document.createElement('span'),count=document.createElement('span');name.textContent=label;count.textContent=n;count.className='batch-group-count';b.append(name,count);b.setAttribute('aria-pressed',String(group===id));b.onclick=()=>showGroup(id);return b;}));
  const matches=matching(),list=q('[data-list]'),scroll=list.scrollTop;
  const active=document.activeElement,activeRow=active?.closest?.('.batch-file'),focusId=activeRow?.dataset.fileId;
  const focusControl=activeRow&&active?.matches?.('input,button,select')?Array.from(activeRow.querySelectorAll('input,button,select')).indexOf(active):-1;
  const meta=(group==='all'||group==='metadata')?metadata.filter(i=>matchesText(i.name,i.relative)):[];
  const entries=[...(group==='all'||group==='preserved'?kept:[]),...(group==='all'||group==='issues'?issues.map(e=>({...e,status:'Not added'})):[])].filter(e=>matchesText(e.root,e.name,e.reason,e.status));
  list.replaceChildren();
  const fileRows=[...matches,...meta].slice(0,limit);
  for(const i of fileRows){
   const row=document.createElement('div');row.className='batch-file';row.dataset.fileId=i.id;row.dataset.selected=String(selected.has(i.id));row.dataset.focused=String(getFocus()===i.id);
   const check=document.createElement('input');check.type='checkbox';check.checked=selected.has(i.id);check.hidden=i.kind==='metadata';check.disabled=isBusy();check.setAttribute('aria-label','Select '+i.name);
   check.onchange=()=>{if(check.checked)selected.add(i.id);else selected.delete(i.id);row.dataset.selected=String(check.checked);updateActions();};
   const name=document.createElement('div');name.className='batch-filename';
   const thumb=document.createElement('span');thumb.className='batch-thumb';
   if(i.batchThumbnail||i.url){const img=document.createElement('img');img.src=i.batchThumbnail||i.url;img.alt='';thumb.append(img);}else thumb.textContent=i.format.toUpperCase();
   const copy=document.createElement('span'),title=document.createElement('strong'),detail=document.createElement('span');
   title.textContent=i.relative||i.name;title.title=title.textContent;const size=i.size<1048576?Math.max(1,Math.round(i.size/1024))+' KB':(i.size/1048576).toFixed(1)+' MB';detail.textContent=(i.documentName?i.documentName+' → '+i.format.toUpperCase():i.format.toUpperCase())+' · '+size+(i.sourceWidth&&i.sourceHeight?' · '+i.sourceWidth+' × '+i.sourceHeight:'');if(i.status==='done'||i.status==='error'){const state=document.createElement('span');state.className='batch-file-state';state.dataset.state=i.status;state.textContent=i.status==='done'?'Exported':'Failed · retry';detail.append(' · ',state);}copy.append(title,detail);const focus=document.createElement('button');focus.type='button';focus.disabled=isBusy();focus.setAttribute('aria-label','Preview '+i.name);focus.className='batch-file-focus';focus.append(thumb,copy);focus.onclick=()=>i.kind==='metadata'?onPreview(i):onFocus(i);name.append(focus);name.addEventListener('click',e=>{if(e.target===name&&!isBusy())focus.click();});name.title=(i.relative||i.name)+' · '+groupLabels[groupOf(i)];
   const operation=document.createElement('select');operation.className='batch-operation';operation.setAttribute('aria-label','Operation for '+i.name);operation.disabled=isBusy()||i.kind==='metadata';
   operation.append(new Option(i.kind==='metadata'?'Metadata only':'Keep original','keep'));
   for(const a of actions.filter(a=>compatible(a,i)))operation.append(new Option(names[a],a));
   const job=plans.get(i.id),quick=job?.recipe.id?.startsWith('batch-')?job.recipe.id.slice(6):null;
   if(job&&(!quick||![...operation.options].some(o=>o.value===quick)))operation.append(new Option(job.recipe.name,'custom'));
   operation.value=job?(quick&&[...operation.options].some(o=>o.value===quick)?quick:'custom'):'keep';
   operation.onchange=()=>{if(operation.value==='keep')onUnassign([i]);else if(operation.value!=='custom'){onQuick(operation.value,[i]);onFocus(i);}render();};
   const preview=document.createElement('button');preview.type='button';preview.className='batch-preview';preview.textContent='Adjust';preview.disabled=isBusy();preview.setAttribute('aria-label',job?.settings.format==='svg'?'Preview SVG for '+i.name:'Preview / edit');preview.onclick=()=>onPreview(i);
   row.append(check,name,operation,preview);if(i.kind==='image'&&!['svg','ico'].includes(i.format)){const category=document.createElement('select');category.className='batch-category';category.setAttribute('aria-label','Category for '+i.name);category.title='Correct detected artwork type';for(const id of ['logo','photo','graphic','unknown'])category.append(new Option({logo:'Logo / icon',photo:'Photo',graphic:'Graphic',unknown:'Uncertain'}[id],id));category.value=groupOf(i);category.disabled=isBusy();category.onchange=()=>{onCategory?.(i,category.value);render();};name.append(category);}list.append(row);
  }
  for(const e of entries.slice(0,Math.max(0,limit-fileRows.length))){
   const row=document.createElement('div');row.className='batch-preserved';
   const glyph=document.createElement('span');glyph.className='batch-thumb document-thumb';glyph.textContent=(e.name.split('.').at(-1)||'FILE').slice(0,5).toUpperCase();
   const name=document.createElement('div'),title=document.createElement('strong'),detail=document.createElement('span');title.textContent=e.name;title.title=[e.root,e.name].filter(Boolean).join(' / ');detail.textContent=[e.root,e.documentHint||e.reason].filter(Boolean).join(' · ');name.append(title,detail);
   const status=document.createElement('span');status.className='batch-assignment';status.textContent=e.status;
   row.append(glyph,name,status);
   if((e.pending||e.extractId)&&onExtract){const b=document.createElement('button');b.type='button';b.className='batch-preview';const vectorDoc=/\.(ai|eps)$/i.test(e.name);b.textContent=vectorDoc?'To SVG':'Extract';b.title=vectorDoc?'Import vector artwork for SVG export; keep the original unchanged':'Create separate artwork files; keep the original document unchanged';b.disabled=isBusy();b.onclick=()=>onExtract([e.extractId||e.id]);row.append(b);}
   list.append(row);
  }
  if(!list.childElementCount){const empty=document.createElement('p');empty.className='batch-empty';empty.textContent='No matching files';list.append(empty);}
  list.scrollTop=scroll;
  if(focusId&&focusControl>=0&&document.activeElement===document.body){const restored=[...list.querySelectorAll('.batch-file')].find(row=>row.dataset.fileId===focusId);restored?.querySelectorAll('input,button,select')[focusControl]?.focus({preventScroll:true});}
  q('[data-more]').hidden=matches.length+meta.length+entries.length<=limit;updateActions();
 }
 q('[data-search]').oninput=()=>{limit=100;render();};q('[data-more]').onclick=()=>{limit+=100;render();};
 q('[data-all]').onclick=()=>{matching().forEach(i=>selected.add(i.id));render();};q('[data-none]').onclick=()=>{selected.clear();render();};
 for(const b of el.querySelectorAll('[data-action]'))b.onclick=()=>{onQuick(b.dataset.action,actionScope(b.dataset.action));render();};
 q('[data-unassign]').onclick=()=>{onUnassign(scopeItems());render();};q('[data-advanced]').onclick=()=>onAdvanced(scopeItems());q('[data-review]').onclick=onReview;
 return {el,render,showGroup,reset(){selected.clear();group='all';limit=100;q('[data-search]').value='';render();}};
}
