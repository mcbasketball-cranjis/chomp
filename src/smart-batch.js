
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
  return classifyPixels(ctx.getImageData(0,0,64,64).data,item.name);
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
export function mountBatchWorkspace({getItems,getPreserved,getPending,getPlans,onQuick,onAdvanced,onPreview,onReview,onUnassign,isBusy}){
 const el=document.createElement('section');el.className='smart-batch';
 el.innerHTML='<header><div><h2>Build your batch</h2><p>Choose files, assign an operation, then review everything together.</p></div><button type="button" class="button secondary" data-review>Review &amp; export</button></header><nav data-groups aria-label="File groups"></nav><div class="batch-tools"><input type="search" data-search placeholder="Find a file" aria-label="Find a file"><button type="button" data-all>Select visible</button><button type="button" data-none>Clear selection</button><span data-count aria-live="polite"></span></div><div data-list class="batch-list"></div><button data-more type="button" class="text-button">Show more</button><div class="batch-actions"><button type="button" data-action="optimize">Optimize</button><button type="button" data-action="web">Optimize for web</button><button type="button" data-action="vector">Vectorize</button><button type="button" data-action="video">Compress video</button><button type="button" data-advanced>Customize…</button><button type="button" data-unassign>Keep unchanged</button></div><p data-info aria-live="polite"></p>';
 const q=s=>el.querySelector(s);let group='all',selected=new Set(),limit=80;
 const listItems=()=>getItems().filter(i=>i.kind!=='metadata');
 const groupOf=i=>i.batchGroup||initialGroup(i);
 const matching=()=>listItems().filter(i=>(group==='all'||groupOf(i)===group)&&[i.relative,i.name].filter(Boolean).join(' ').toLowerCase().includes(q('[data-search]').value.toLowerCase()));
 const selectedItems=()=>listItems().filter(i=>selected.has(i.id));
 function updateActions(){
  const n=selectedItems().length,busy=isBusy(),plans=getPlans();
  q('[data-count]').textContent=n+' selected · '+plans.size+' planned';
  for(const b of el.querySelectorAll('[data-action], [data-advanced], [data-unassign]'))b.disabled=busy||!n;
  q('[data-review]').disabled=busy||!plans.size;
  const docs=getPreserved().filter(e=>/\.(pdf|docx?|xlsx?|pptx?|odt|ods|odp|rtf|txt|csv|eps|ai)$/i.test(e.name)).length+getPending().length;
  q('[data-info]').textContent=(docs?docs+' document/artwork source(s) left intact or awaiting explicit extraction. ':'')+'Classification is a suggestion; select any file regardless of its group. Unassigned folder files are copied unchanged.';
 }
 function render(){
  const items=listItems(),plans=getPlans();el.hidden=!items.length&&!getPending().length&&!getPreserved().length;
  selected=new Set([...selected].filter(id=>items.some(i=>i.id===id)));
  for(const id of plans.keys())if(!items.some(i=>i.id===id))plans.delete(id);
  const groups=[['all','All media',items.length],...Object.entries(groupLabels).map(([id,label])=>[id,label,items.filter(i=>groupOf(i)===id).length]).filter(x=>x[2])];
  if(!groups.some(x=>x[0]===group))group='all';
  q('[data-groups]').replaceChildren(...groups.map(([id,label,n])=>{const b=document.createElement('button');b.type='button';b.textContent=label+' · '+n;b.setAttribute('aria-pressed',String(group===id));b.onclick=()=>{group=id;limit=80;render();};return b;}));
  const matches=matching();
  q('[data-list]').replaceChildren(...matches.slice(0,limit).map(i=>{
   const row=document.createElement('div');row.className='batch-file';
   const check=document.createElement('input');check.type='checkbox';check.checked=selected.has(i.id);check.setAttribute('aria-label','Select '+i.name);
   check.onchange=()=>{if(check.checked)selected.add(i.id);else selected.delete(i.id);updateActions();};
   const name=document.createElement('div'),title=document.createElement('strong'),detail=document.createElement('span');
   title.textContent=i.relative||i.name;detail.textContent=groupLabels[groupOf(i)]+' · '+i.format.toUpperCase()+' · '+(i.size/1024).toFixed(0)+' KB';name.append(title,detail);
   const plan=document.createElement('span');plan.className='batch-assignment';plan.textContent=plans.get(i.id)?.recipe.name||'Unassigned';
   const preview=document.createElement('button');preview.type='button';preview.textContent=plans.get(i.id)?.settings.format==='svg'?'Preview SVG':'Preview / edit';preview.setAttribute('aria-label',plans.get(i.id)?.settings.format==='svg'?'Preview SVG for '+i.name:'Preview / edit');preview.onclick=()=>onPreview(i);
   row.append(check,name,plan,preview);return row;
  }));
  q('[data-more]').hidden=matches.length<=limit;updateActions();
 }
 q('[data-search]').oninput=()=>{limit=80;render();};
 q('[data-more]').onclick=()=>{limit+=80;render();};
 q('[data-all]').onclick=()=>{matching().forEach(i=>selected.add(i.id));render();};
 q('[data-none]').onclick=()=>{selected.clear();render();};
 for(const b of el.querySelectorAll('[data-action]'))b.onclick=()=>{onQuick(b.dataset.action,selectedItems());render();};
 q('[data-unassign]').onclick=()=>{onUnassign(selectedItems());render();};
 q('[data-advanced]').onclick=()=>onAdvanced(selectedItems());
 q('[data-review]').onclick=onReview;
 return {el,render,reset(){selected.clear();group='all';limit=80;q('[data-search]').value='';render();}};
}
