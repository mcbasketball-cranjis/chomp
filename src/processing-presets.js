// Only explicitly supported processing settings may be persisted or imported.
export const recipeFields=['format','quality','resize','resize-mode','max-size','target-width','target-height','limit-size','max-bytes','size-unit','remove-bg','bg-tolerance','bg-color-source','bg-color','trace-detail','trace-mode','trace-colors','trace-smoothing','trace-corners','trace-cleanup','trace-resolution','pdf-import-toggle','video-preset','video-codec','video-format'];
export const workspaces=['compress','convert','vectorize','video'];
export function mediaRules(p){const m=p?.media;if(m&&typeof m==='object')return {images:m.images!==false,videos:m.videos===true};return {images:p?.workspace!=='video',videos:['compress','video'].includes(p?.workspace)};}
export function matchesRecipe(item,recipe){if(item.kind==='metadata')return false;const m=mediaRules(recipe);return item.kind==='video'?m.videos:m.images;}
export function cleanRecipe(p){
 if(!p||typeof p!=='object'||typeof p.name!=='string'||!p.name.trim()||!workspaces.includes(p.workspace)||!p.values||typeof p.values!=='object')throw Error('Invalid processing preset.');
 const values={};for(const k of recipeFields){const v=p.values[k];if(typeof v==='boolean'||typeof v==='string'&&v.length<=100)values[k]=v;}
 const media=mediaRules(p);if(!media.images&&!media.videos)throw Error('Enable at least one media type.');
 return {media,id:typeof p.id==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(p.id)?p.id:crypto.randomUUID(),name:p.name.trim().slice(0,80),description:typeof p.description==='string'?p.description.slice(0,240):'',favorite:p.favorite===true,workspace:p.workspace,values,bgMode:p.bgMode==='all'?'all':'edges'};
}
export function parseRecipes(raw){const d=typeof raw==='string'?JSON.parse(raw):raw;if(!d||d.version!==1||!Array.isArray(d.presets)||d.presets.length>100)throw Error('Invalid preset library (maximum 100 presets).');const ids=new Set();return d.presets.map(cleanRecipe).filter(p=>{if(ids.has(p.id))return false;ids.add(p.id);return true;});}
export function presetSummary(p){const v=p.values;const m=mediaRules(p);if(!m.images)return [v['video-format']?.toUpperCase(),v['video-codec'],v['video-preset']].filter(Boolean).join(' · ');return [v.format?.toUpperCase()||'Original',v.resize?(v['resize-mode']&&v['resize-mode']!=='edge'?v['target-width']+' × '+v['target-height']+' '+v['resize-mode']:'Max '+v['max-size']+' px'):'Original size',v['remove-bg']?'Remove background':'Keep background',v['limit-size']?'Size limit '+v['max-bytes']+(v['size-unit']==='1048576'?' MB':' KB'):null,m.videos?'Video: '+(v['video-format']||'mp4').toUpperCase()+' / '+(v['video-codec']||'h264'):null].filter(Boolean).join(' · ');}

// Imported and guided recipes may omit controls. Resolve them against a clean
// baseline, never against the previously inspected file or tool.
export function resolveRecipeValues(recipe){
 const workspace=recipe?.workspace||'compress';
 const defaults={format:workspace==='vectorize'?'svg':workspace==='convert'?'png':'original',quality:'80',resize:false,'resize-mode':'edge','max-size':'2400','target-width':'1080','target-height':'1080','limit-size':false,'max-bytes':'500','size-unit':'1024','remove-bg':false,'bg-tolerance':'28','bg-color-source':'auto','bg-color':'#ffffff','trace-detail':'balanced','trace-mode':'auto','trace-colors':'0','trace-smoothing':'50','trace-corners':'50','trace-cleanup':'50','trace-resolution':'standard','pdf-import-toggle':false,'video-preset':'balanced','video-codec':'h264','video-format':'mp4'};
 return {...defaults,...recipe?.values};
}
