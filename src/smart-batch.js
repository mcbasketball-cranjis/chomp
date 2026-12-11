
import {normalizeTraceOptions} from './trace-options.js';
export const groupLabels={logo:'Likely logos & icons',photo:'Likely photographs',graphic:'Graphics & other images',vector:'Vector artwork',video:'Videos',metadata:'Metadata only',unknown:'Unclassified images'};
export function initialGroup(item){
 if(item.kind==='video'||item.kind==='metadata')return item.kind;
 if(item.format==='svg')return 'vector';
 if(item.format==='ico')return 'logo';
 return 'unknown';
}
// Low resolution, local visual heuristics. These are suggestions, not identification.
export function classifyPixels(data,name=''){
 const colors=new Map();let opaque=0,transparent=0;
 for(let i=0;i<data.length;i+=4){
  if(data[i+3]<32){transparent++;continue;}
  opaque++;const k=((data[i]>>4)<<8)|((data[i+1]>>4)<<4)|(data[i+2]>>4);
  colors.set(k,(colors.get(k)||0)+1);
 }
 if(!opaque)return 'graphic';
 const top=[...colors.values()].sort((a,b)=>b-a).slice(0,8).reduce((a,b)=>a+b,0)/opaque;
 const alpha=transparent/(opaque+transparent);
 const named=/(?:^|[\W_])(?:logo|wordmark|favicon|icon|brandmark)(?:[\W_]|$)/i.test(name);
 if((named&&top>.55)||(alpha>.12&&top>.82&&colors.size<160))return 'logo';
 if(top<.35&&colors.size>120&&alpha<.04)return 'photo';
 if(top>.68||alpha>.1)return 'graphic';
 return 'unknown';
}
export async function inspectImage(item,read){
 if(initialGroup(item)!=='unknown'||item.size>8*1024*1024)return initialGroup(item);
 let bitmap;
 try{
  const raw=await read(item.id);
  bitmap=await createImageBitmap(new Blob([raw]),{resizeWidth:64,resizeHeight:64,resizeQuality:'low'});
  const c=document.createElement('canvas');c.width=c.height=64;
  const ctx=c.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(bitmap,0,0,64,64);
  item.batchThumbnail=c.toDataURL('image/png');return classifyPixels(ctx.getImageData(0,0,64,64).data,item.name);
 }catch{return 'unknown';}finally{bitmap?.close();}
}
export function quickRecipe(action,item){
 const video=item.kind==='video', web=action==='web', vector=action==='vector';
 if(item.kind==='metadata'||(video&&vector)||(!video&&action==='video'))return null;
 const format=vector?'svg':web&&!video?'webp':'original';
 return {id:'batch-'+action,name:{web:'Optimize for web',vector:'Vectorize',video:'Compress video',optimize:'Reduce file size'}[action],workspace:video?'video':vector?'vectorize':web?'convert':'compress',media:{images:!video,videos:video},bgMode:'edges',values:{
  format,quality:'80',resize:web&&!video,'resize-mode':'edge','max-size':'1920','target-width':'1080','target-height':'1080',
  'limit-size':false,'max-bytes':'500','size-unit':'1024','remove-bg':false,'bg-tolerance':'28','bg-color-source':'auto','bg-color':'#ffffff',
  'trace-detail':'balanced','trace-mode':vector&&item.batchGroup==='logo'?'logo':'auto','trace-colors':'0','trace-smoothing':'50','trace-corners':'50','trace-cleanup':'50','trace-resolution':'standard',
  'pdf-import-toggle':false,'video-preset':'balanced','video-format':web?'webm':'mp4','video-codec':web?'vp9':'h264'
 }};
}
export function jobFromRecipe(recipe){
 const v=recipe.values,format=v.format||'original';
 const resizeRecipe=v.resize&&v['resize-mode']!=='edge'?{mode:v['resize-mode'],width:Number(v['target-width']),height:Number(v['target-height'])}:null;
 const maxSize=v.resize?Number(v['max-size']):null;
 const maxBytes=v['limit-size']&&format!=='svg'?Math.floor(Number(v['max-bytes'])*Number(v['size-unit'])):null;
 if(v.resize&&(!Number.isInteger(maxSize)||maxSize<64||maxSize>32768)&&!resizeRecipe)throw Error('Maximum edge must be between 64 and 32,768 pixels.');
 if(resizeRecipe&&(!Number.isInteger(resizeRecipe.width)||!Number.isInteger(resizeRecipe.height)||resizeRecipe.width<1||resizeRecipe.height<1||resizeRecipe.width>32768||resizeRecipe.height>32768||resizeRecipe.width*resizeRecipe.height>160000000))throw Error('Invalid target dimensions.');
 if(maxBytes!==null&&(!Number.isInteger(maxBytes)||maxBytes<1024||maxBytes>512*1024*1024))throw Error('Set a file size between 1 KB and 512 MB.');
 const traceOptions=normalizeTraceOptions({mode:v['trace-mode'],colors:v['trace-colors'],smoothing:v['trace-smoothing'],corners:v['trace-corners'],cleanup:v['trace-cleanup'],resolution:v['trace-resolution']});
 const settings={format,quality:Number(v.quality),maxSize,resizeRecipe,maxBytes,traceDetail:v['trace-detail'],traceOptions,removeBackground:v['remove-bg']===true,bgTolerance:Number(v['bg-tolerance']),bgMode:recipe.bgMode,bgColor:v['bg-color-source']==='manual'?v['bg-color']:null};
 return {recipe,settings,video:{format:v['video-format'],preset:v['video-preset'],codec:v['video-codec']},signature:JSON.stringify({detail:settings.traceDetail,options:traceOptions,removeBackground:settings.removeBackground,tolerance:v['bg-tolerance'],area:recipe.bgMode,background:settings.bgColor,resize:v.resize?[v['max-size'],resizeRecipe]:null})};
}
export function canStage(item,job){
 if(item.kind==='metadata')return false;
 if(item.kind==='video')return job.recipe.media.videos;
 if(!job.recipe.media.images)return false;
 const target=job.settings.format==='original'?item.format:job.settings.format;
 if(target==='jpg'&&job.settings.removeBackground)throw Error('JPEG cannot preserve transparency. Choose another output format.');
 return true;
}
export function mountBatchWorkspace({getItems,getPreserved,getPending,getExclusions=()=>[],getPlans,onQuick,onAdvanced,onPreview,onReview,onUnassign,isBusy}){
 const el=document.createElement('section');el.className='smart-batch';
 el.innerHTML='<nav data-groups aria-label="File groups"></nav><div class="batch-toolbar"><div class="batch-tools"><input type="search" data-search placeholder="Search files" aria-label="Find a file"><button type="button" data-all>Select all</button><button type="button" data-none>Clear selection</button></div><span data-count aria-live="polite"></span></div><div class="batch-column-head"><span></span><span>File</span><span>Operation</span><span></span></div><div data-list class="batch-list"></div><button data-more type="button" class="text-button">Show more</button><div class="batch-footer"><div class="batch-context"><strong data-scope></strong><div class="batch-actions"><button type="button" data-action="optimize">Optimize</button><button type="button" data-action="web">For web</button><button type="button" data-action="vector">Vectorize</button><button type="button" data-action="video">Compress video</button><button type="button" data-advanced>Customize…</button><button type="button" data-unassign>Keep unchanged</button></div></div><button type="button" class="button primary" data-review>Review &amp; export</button></div><p data-info aria-live="polite"></p>';
 const q=s=>el.querySelector(s);let group='all',selected=new Set(),limit=80;
 const listItems=()=>getItems().filter(i=>i.kind!=='metadata');
 const groupOf=i=>i.batchGroup||initialGroup(i);
 const preserved=()=>[...getPreserved().map(e=>({...e,status:'Keep unchanged'})),...getPending().map(e=>({...e,status:'Awaiting optional extraction'}))];
 const matching=()=>listItems().filter(i=>(group==='all'||groupOf(i)===group)&&[i.relative,i.name].filter(Boolean).join(' ').toLowerCase().includes(q('[data-search]').value.toLowerCase()));
 const selectedItems=()=>listItems().filter(i=>selected.has(i.id));
 const scopeItems=()=>selected.size?selectedItems():matching();
 const compatible=(action,i)=>!!quickRecipe(action,i);
 const actionScope=action=>{const scope=scopeItems().filter(i=>compatible(action,i));return action==='vector'&&!selected.size&&group==='all'?scope.filter(i=>groupOf(i)==='logo'||groupOf(i)==='vector'):scope;};
 function updateActions(){
  const n=selectedItems().length,busy=isBusy(),plans=getPlans(),scope=scopeItems();
  q('[data-count]').textContent=n+' selected · '+plans.size+' planned';
  q('[data-scope]').textContent=n?n+' selected file'+(n===1?'':'s'):scope.length?scope.length+' visible media file'+(scope.length===1?'':'s'):'No media selected';
  for(const b of el.querySelectorAll('[data-action]')){const count=actionScope(b.dataset.action).length;b.hidden=!count;b.disabled=busy||!count;b.title=b.dataset.action==='vector'&&!selected.size&&group==='all'?'Trace likely logos and vector artwork only':'Apply to '+count+' compatible file(s)';}
  q('[data-advanced]').hidden=!scope.length;q('[data-advanced]').disabled=busy||!scope.length;
  q('[data-unassign]').hidden=!scope.some(i=>plans.has(i.id));q('[data-unassign]').disabled=busy||!scope.length;
  q('[data-review]').disabled=busy||!plans.size;
  q('[data-all]').hidden=!matching().length;q('[data-none]').hidden=!n;
  q('[data-info]').textContent=group==='issues'?'These files were not imported. Review their individual reasons.':group==='preserved'?'Folder files remain intact when exporting a complete copy. Individually added documents can be extracted explicitly.':'Groups are suggestions. Select any file to override the recommended operation.';
 }
 function showGroup(id){group=id;limit=80;selected.clear();q('[data-search]').value='';render();}
 function render(){
  const items=listItems(),plans=getPlans(),kept=preserved(),issues=getExclusions();el.hidden=!items.length&&!kept.length&&!issues.length;
  const ids=new Set(items.map(i=>i.id));selected=new Set([...selected].filter(id=>ids.has(id)));
  for(const id of plans.keys())if(!ids.has(id))plans.delete(id);
  const groups=[['all','Media',items.length],...Object.entries(groupLabels).map(([id,label])=>[id,label.replace('Likely ','').replace(' photographs',' photos'),items.filter(i=>groupOf(i)===id).length]).filter(x=>x[2]),['preserved','Preserved files',kept.length],['issues','Import issues',issues.length]].filter(x=>x[2]||x[0]==='all');
  if(!groups.some(x=>x[0]===group))group='all';
  q('[data-groups]').replaceChildren(...groups.map(([id,label,n])=>{const b=document.createElement('button');b.type='button';const name=document.createElement('span'),count=document.createElement('span');name.textContent=label;count.textContent=n;count.className='batch-group-count';b.append(name,count);b.setAttribute('aria-pressed',String(group===id));b.onclick=()=>showGroup(id);return b;}));
  const term=q('[data-search]').value.toLowerCase(),matches=matching();
  const entries=group==='preserved'?kept:group==='issues'?issues:[];
  const visibleEntries=entries.filter(e=>[e.root,e.name,e.reason,e.status].filter(Boolean).join(' ').toLowerCase().includes(term));
  const list=q('[data-list]'),scroll=list.scrollTop;list.replaceChildren();
  if(group==='preserved'||group==='issues'){
   for(const e of visibleEntries.slice(0,limit)){
    const row=document.createElement('div');row.className='batch-preserved';
    const glyph=document.createElement('span');glyph.className='batch-thumb document-thumb';glyph.textContent=(e.name.split('.').at(-1)||'FILE').slice(0,5).toUpperCase();
    const name=document.createElement('div'),title=document.createElement('strong'),detail=document.createElement('span');title.textContent=e.name;title.title=[e.root,e.name].filter(Boolean).join(' / ');detail.textContent=[e.root,e.reason].filter(Boolean).join(' · ');name.append(title,detail);
    const status=document.createElement('span');status.className='batch-assignment';status.textContent=e.status||'Not added';row.append(glyph,name,status);list.append(row);
   }
  }else for(const i of matches.slice(0,limit)){
   const row=document.createElement('div');row.className='batch-file';row.dataset.selected=String(selected.has(i.id));
   const check=document.createElement('input');check.type='checkbox';check.checked=selected.has(i.id);check.setAttribute('aria-label','Select '+i.name);
   check.onchange=()=>{if(check.checked)selected.add(i.id);else selected.delete(i.id);row.dataset.selected=String(check.checked);updateActions();};
   const name=document.createElement('button');name.type='button';name.className='batch-filename';name.onclick=()=>onPreview(i);
   const thumb=document.createElement('span');thumb.className='batch-thumb';
   if(i.batchThumbnail||i.url){const img=document.createElement('img');img.src=i.batchThumbnail||i.url;img.alt='';thumb.append(img);}else thumb.textContent=i.format.toUpperCase();
   const copy=document.createElement('span'),title=document.createElement('strong'),detail=document.createElement('span');
   title.textContent=i.relative||i.name;title.title=title.textContent;detail.textContent=groupLabels[groupOf(i)]+' · '+i.format.toUpperCase()+' · '+(i.size/1024).toFixed(0)+' KB';copy.append(title,detail);name.append(thumb,copy);
   const plan=document.createElement('span');plan.className='batch-assignment';plan.dataset.assigned=String(plans.has(i.id));plan.textContent=plans.get(i.id)?.recipe.name||'Not set';
   const preview=document.createElement('button');preview.type='button';preview.className='batch-preview';preview.textContent='Inspect ›';preview.setAttribute('aria-label',plans.get(i.id)?.settings.format==='svg'?'Preview SVG for '+i.name:'Preview / edit');preview.onclick=()=>onPreview(i);
   row.append(check,name,plan,preview);list.append(row);
  }
  if(!list.childElementCount){const empty=document.createElement('p');empty.className='batch-empty';empty.textContent='No matching files';list.append(empty);}
  list.scrollTop=scroll;q('[data-more]').hidden=(group==='preserved'||group==='issues'?visibleEntries.length:matches.length)<=limit;updateActions();
 }
 q('[data-search]').oninput=()=>{limit=80;render();};
 q('[data-more]').onclick=()=>{limit+=80;render();};
 q('[data-all]').onclick=()=>{matching().forEach(i=>selected.add(i.id));render();};
 q('[data-none]').onclick=()=>{selected.clear();render();};
 for(const b of el.querySelectorAll('[data-action]'))b.onclick=()=>{onQuick(b.dataset.action,actionScope(b.dataset.action));render();};
 q('[data-unassign]').onclick=()=>{onUnassign(scopeItems());render();};
 q('[data-advanced]').onclick=()=>onAdvanced(scopeItems());
 q('[data-review]').onclick=onReview;
 return {el,render,showGroup,reset(){selected.clear();group='all';limit=80;q('[data-search]').value='';render();}};
}
