// Context menus share the existing command catalog rather than implementing edits twice.
export function layerMenuGroups(layer,{index,count,range,below,selection}={}){
 if(!layer)return [];
 const photo=layer.type==='image',text=layer.type==='text',path=layer.type==='path',shape=['rect','ellipse','shape'].includes(layer.type),vector=shape||path||text,group=!!layer.group;
 const entries=[{ids:['rename-layer','copy-layer','cut-layer','paste-layer','duplicate']},{ids:['hide','lock','layer-properties']}];
 const submenu=(label,ids)=>({label,ids});
 entries.push({menus:[
  submenu('Arrange',['layer-top','up','down','layer-bottom','center-layer','fit-layer','fill-layer','align-left','align-right','align-top','align-bottom']),
  submenu('Transform',['transform-layer','rotate','flipx','flipy',...(photo?['perspective-warp','mesh-warp','liquify',...(layer.warp?['reset-warp']:[]),...(layer.liquify?['reset-liquify']:[])]:[])]),
  ...(photo?[submenu('Adjustments',['adjustments','curves','selective','auto-levels','copy-adjustments','paste-adjustments','reset-adjustments','preset-neutral','preset-warm','preset-cool','preset-mono','preset-fade','preset-vivid']),submenu('Effects',['effects','effect-gaussian','effect-box','effect-motion','effect-spin','effect-zoom','effect-lens','effect-tilt','effect-surface','effect-median','effect-denoise','effect-sharpen','effect-uniformNoise','effect-gaussianNoise','effect-colorNoise','effect-saltPepper','effect-speckle','effect-grain','effect-bulge','effect-pinch','effect-twirl','effect-ripple','effect-bend','effect-highPass','effect-clarity','effect-bloom'])]:[]),
  ...(text?[submenu('Text',['edit-text','text-auto-width','text-fixed-width','text-track-circle','text-track-arc','text-track-wave','text-track-custom',...(layer.textTrack?['text-straight']:[]),'text-outline'])]:[]),
  ...(vector?[submenu('Vector',['gradient-fill',...(layer.gradient?['remove-gradient']:[]),...(shape?['convert-path']:[]),...(path?['edit-points','optimize-path']:[]),...((shape||path)&&below&&!below.locked&&!below.hidden&&['rect','ellipse','shape','path'].includes(below.type)?['boolean-union','boolean-subtract','boolean-intersect','boolean-xor']:[])])]:[]),
  submenu('Layer style',['layer-style',...(layer.layerStyle?['reset-style']:[])]),
  ...(photo&&selection?[submenu('Pixel selection',['select-all','select-clear','select-invert','selection-grow','selection-shrink','selection-border','select-copy','select-delete'])]:[]),
 ]});
 entries.push({ids:[...(photo?['trace-layer']:[]),'rasterize-layer','rasterize-copy',...(layer.mask?.length?['clear-layer-mask']:[]),...(index>0?['clip-layer']:[]),...(range?['group-range']:[]),...(group?['ungroup','group-visibility','group-lock']:[])]});
 entries.push({ids:['delete']});return entries;
}
export function layerMenuLabel(id,layer,fallback){return ({hide:layer.hidden?'Show Layer':'Hide Layer',lock:layer.locked?'Unlock Layer':'Lock Layer','clip-layer':layer.clipToBelow?'Remove Clipping Mask':'Create Clipping Mask'})[id]||fallback;}
export function layerMenuAllowed(id,layer,{index,count}={}){if(['layer-top','up'].includes(id)&&index>=count-1)return false;if(['layer-bottom','down','clip-layer'].includes(id)&&index<=0)return false;if(['duplicate','paste-layer','rasterize-copy'].includes(id)&&count>=200)return false;return true;}
export function mountLayerMenu({getCommand,getState,execute,getTarget}){
 const popup=document.createElement('div');popup.className='studio-menu-popup studio-layer-menu';popup.setAttribute('role','menu');popup.setAttribute('aria-label','Layer options');popup.hidden=true;document.body.append(popup);
 let current=null,section=null;
 function close(restore=false){const old=current;current=null;section=null;popup.hidden=true;popup.replaceChildren();old?.row.setAttribute('aria-expanded','false');if(restore&&old?.row.isConnected)old.row.focus({preventScroll:true});}
 function position(){if(!current)return;popup.style.left=Math.max(4,Math.min(current.x,innerWidth-popup.offsetWidth-4))+'px';popup.style.top=Math.max(4,Math.min(current.y,innerHeight-popup.offsetHeight-4))+'px';}
 function enabled(id){const item=getCommand(id),state=getState();return !!item&&state.active&&(!item.requires||state[item.requires])&&(id!=='paste-layer'||state.paste)&&layerMenuAllowed(id,current.layer,current.context);}
 function add(id){const item=getCommand(id);if(!item)return;const b=document.createElement('button');b.type='button';b.setAttribute('role','menuitem');b.dataset.studioCommand=id;b.textContent=layerMenuLabel(id,current.layer,item.label);b.disabled=!enabled(id);if(id==='delete')b.classList.add('studio-layer-menu-danger');b.onclick=()=>{if(!current||getTarget()!==current.layer||!enabled(id)){close();return;}close();execute(id);};popup.append(b);}
 function render(focus=true,backFocus=null){if(!current)return;popup.replaceChildren();const header=document.createElement('div');header.className='studio-layer-menu-heading';header.textContent=current.layer.name;popup.append(header);
 if(section){const back=document.createElement('button');back.type='button';back.setAttribute('role','menuitem');back.className='studio-layer-menu-back';back.textContent='‹  '+section.label;back.onclick=()=>{const name=section.label;section=null;render(true,name);};popup.append(back);for(const id of section.ids)add(id);}
 else for(const [i,group] of current.groups.entries()){if(i){const sep=document.createElement('div');sep.setAttribute('role','separator');popup.append(sep);}for(const id of group.ids||[])add(id);for(const menu of group.menus||[]){const b=document.createElement('button');b.type='button';b.setAttribute('role','menuitem');b.setAttribute('aria-haspopup','menu');b.dataset.layerSubmenu=menu.label;b.textContent=menu.label;const arrow=document.createElement('span');arrow.textContent='›';arrow.setAttribute('aria-hidden','true');b.append(arrow);b.disabled=!menu.ids.some(enabled);b.onclick=()=>{section=menu;render();};popup.append(b);}}
 popup.hidden=false;popup.scrollTop=0;position();if(focus)([...popup.querySelectorAll('button:not(:disabled)')].find(b=>b.dataset.layerSubmenu===backFocus)||popup.querySelector('button:not(:disabled)'))?.focus({preventScroll:true});
 }
 function open({row,layer,context,x,y}){close();current={row,layer,context,x,y,groups:layerMenuGroups(layer,context)};row.setAttribute('aria-expanded','true');render();}
 popup.addEventListener('keydown',e=>{const buttons=[...popup.querySelectorAll('button:not(:disabled)')],index=buttons.indexOf(document.activeElement);if(e.key==='Escape'){e.preventDefault();e.stopPropagation();if(section){const name=section.label;section=null;render(true,name);}else close(true);}else if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){e.preventDefault();e.stopPropagation();buttons[e.key==='Home'?0:e.key==='End'?buttons.length-1:(index+(e.key==='ArrowDown'?1:buttons.length-1))%buttons.length]?.focus();}else if(e.key==='ArrowRight'&&document.activeElement?.dataset.layerSubmenu){e.preventDefault();document.activeElement.click();}else if(e.key==='ArrowLeft'&&section){e.preventDefault();const name=section.label;section=null;render(true,name);}else if(e.key==='Tab')close();});
 document.addEventListener('pointerdown',e=>{if(current&&!popup.contains(e.target))close();},true);window.addEventListener('resize',()=>close());window.addEventListener('blur',()=>close());
 return {open,close};
}
