// Mac Studio panels keep their DOM controls and move independently of artwork.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function panelPosition(x,y,w,h,b,{snap=true,threshold=12}={}){
 const maxX=Math.max(b.x,b.x+b.width-w),maxY=Math.max(b.y,b.y+b.height-h);
 const axis=(v,lo,hi)=>{v=clamp(v,lo,hi);if(!snap)return v;const spots=[lo,(lo+hi)/2,hi];const best=spots.reduce((a,c)=>Math.abs(c-v)<Math.abs(a-v)?c:a);return Math.abs(best-v)<=threshold?best:v;};
 return {x:axis(x,b.x,maxX),y:axis(y,b.y,maxY)};
}
export function panelFractions(p,w,h,b){return {x:clamp((p.x-b.x)/Math.max(1,b.width-w),0,1),y:clamp((p.y-b.y)/Math.max(1,b.height-h),0,1)};}
export function positionFromFractions(p,w,h,b){return panelPosition(b.x+p.x*Math.max(0,b.width-w),b.y+p.y*Math.max(0,b.height-h),w,h,b,{snap:false});}
export function mountFloatingPanels({workspace,board,header,onMove,onFinish}){
 if(!workspace.classList.contains('studio-mac-layout'))return {reset(){}};
 const body=workspace.querySelector('.studio-body'),storageKey='chomp.studio.mac.panelPositions.v1';
 const defs=[['layers','.studio-layers-panel','.studio-layer-header'],['inspector','.studio-inspector','.studio-panel-heading'],['tools','.studio-tools',null],['files','.studio-file-group',null],['commands','.studio-header-actions',null]];
 let saved={};try{const data=JSON.parse(localStorage.getItem(storageKey)||'{}');for(const [key] of defs){const p=data?.[key];if(p&&Number.isFinite(p.x)&&Number.isFinite(p.y))saved[key]={x:clamp(p.x,0,1),y:clamp(p.y,0,1)};}}catch{}
 let active=null,frame=0;
 const entries=defs.map(([key,selector,heading])=>({key,el:workspace.querySelector(selector),heading,dx:0,dy:0})).filter(p=>p.el);
 const persist=()=>{try{localStorage.setItem(storageKey,JSON.stringify(saved));}catch{}};
 const visible=p=>!workspace.hidden&&p.el.getClientRects().length>0;
 const bounds=p=>{const r=body.getBoundingClientRect(),b=board.getBoundingClientRect(),h=header.getBoundingClientRect(),top=p.key==='files'||p.key==='commands'?h.top+4:Math.max(r.top,b.top)+5;return {x:r.left+5,y:top,width:Math.max(0,r.width-10),height:Math.max(0,r.bottom-5-top)};};
 function place(p,pos){const r=p.el.getBoundingClientRect();p.dx=pos.x-(r.x-p.dx);p.dy=pos.y-(r.y-p.dy);p.el.style.translate=p.dx+'px '+p.dy+'px';}
 function clear(p){p.el.removeAttribute('data-studio-panel-custom');p.el.style.removeProperty('translate');p.dx=p.dy=0;}
 function restore(p){if(!visible(p))return;if(!saved[p.key]){clear(p);return;}p.el.dataset.studioPanelCustom='true';const r=p.el.getBoundingClientRect(),b=bounds(p);if(b.width<1||b.height<1)return;place(p,positionFromFractions(saved[p.key],r.width,r.height,b));}
 function sync(){frame=0;if(active)return;for(const p of entries)restore(p);onMove?.();}
 function schedule(){if(!frame)frame=requestAnimationFrame(sync);}
 function finish(p){if(active?.p!==p)return;active=null;workspace.classList.remove('studio-panel-moving');persist();onFinish?.();schedule();}
 function resetOne(p){delete saved[p.key];clear(p);persist();onFinish?.();schedule();}
 for(const p of entries){
  const grip=document.createElement('button');grip.type='button';grip.className='studio-panel-grip';grip.textContent='⠿';grip.title='Move panel · Option disables snapping · Double-click to reset';grip.setAttribute('aria-label','Move '+p.key+' panel; arrow keys move, Home resets');(p.heading?p.el.querySelector(p.heading):p.el)?.prepend(grip);
  grip.addEventListener('pointerdown',e=>{if(e.button!==0||active||p.el.closest('[inert]')||workspace.classList.contains('studio-live-edit'))return;e.preventDefault();e.stopPropagation();const r=p.el.getBoundingClientRect();active={p,id:e.pointerId,x:e.clientX,y:e.clientY,baseX:r.x,baseY:r.y,prior:saved[p.key],started:false};grip.setPointerCapture(e.pointerId);});
  grip.addEventListener('pointermove',e=>{const a=active;if(!a||a.p!==p||a.id!==e.pointerId)return;const dx=e.clientX-a.x,dy=e.clientY-a.y;if(!a.started&&Math.hypot(dx,dy)<4)return;if(!a.started){a.started=true;p.el.dataset.studioPanelCustom='true';workspace.classList.add('studio-panel-moving');}
   const r=p.el.getBoundingClientRect(),b=bounds(p),pos=panelPosition(a.baseX+dx,a.baseY+dy,r.width,r.height,b,{snap:!e.altKey});place(p,pos);saved[p.key]=panelFractions(pos,r.width,r.height,b);onMove?.();});
  grip.addEventListener('pointerup',e=>{if(active?.id===e.pointerId)finish(p);});
  const cancel=e=>{if(active?.id!==e.pointerId)return;const prior=active.prior;if(prior)saved[p.key]=prior;else delete saved[p.key];restore(p);finish(p);};grip.addEventListener('pointercancel',cancel);grip.addEventListener('lostpointercapture',cancel);
  grip.addEventListener('dblclick',e=>{e.preventDefault();resetOne(p);});
  grip.addEventListener('keydown',e=>{if(e.key==='Home'){e.preventDefault();e.stopPropagation();resetOne(p);return;}const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];if(!delta)return;e.preventDefault();e.stopPropagation();p.el.dataset.studioPanelCustom='true';const r=p.el.getBoundingClientRect(),b=bounds(p),step=e.shiftKey?24:8,pos=panelPosition(r.x+delta[0]*step,r.y+delta[1]*step,r.width,r.height,b,{snap:false});place(p,pos);saved[p.key]=panelFractions(pos,r.width,r.height,b);persist();onFinish?.();schedule();});
 }
 const observer=new ResizeObserver(schedule);for(const el of [workspace,body,board,header,...entries.map(p=>p.el)])observer.observe(el);
 new MutationObserver(schedule).observe(workspace,{attributes:true,attributeFilter:['class','hidden']});
 schedule();return {reset(){saved={};for(const p of entries)clear(p);persist();schedule();}};
}
