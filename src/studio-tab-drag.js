// Pointer-based horizontal sorting. Keep real tab nodes in the strip so keyboard
// focus, previews and the active document survive a drag. No HTML drag image.
export function mountTabDrag(bar,{canStart,onCommit,onRefresh}){
 let drag=null,frame=0,suppressClick=false;
 const rows=()=>[...bar.children].filter(el=>el.classList.contains('studio-document-tab'));
 const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
 const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
 const extent=el=>{const css=getComputedStyle(el);return el.offsetWidth+(parseFloat(css.marginLeft)||0)+(parseFloat(css.marginRight)||0);};
 const animations=new Map();
 function cancelAnimation(el){animations.get(el)?.cancel();animations.delete(el);}
 function moveNeighbor(el,oldLeft){cancelAnimation(el);const delta=oldLeft-el.getBoundingClientRect().left;if(reduced()||!Number.isFinite(delta)||Math.abs(delta)<.5)return;const animation=el.animate([{transform:'translateX('+delta+'px)'},{transform:'translateX(0px)'}],{duration:155,easing:'cubic-bezier(.2,.75,.25,1)'});animations.set(el,animation);animation.onfinish=()=>{if(animations.get(el)===animation)animations.delete(el);};}
 function arrange(){
  const d=drag;if(!d?.active||!d.row.isConnected)return;
  const list=rows(),first=list[0],last=list.at(-1),rect=bar.getBoundingClientRect(),margin=parseFloat(getComputedStyle(d.row).marginLeft)||0;
  // Offset positions are layout positions, unaffected by the FLIP animation.
  const min=first.offsetLeft,max=Math.max(min,last.offsetLeft+last.offsetWidth-d.row.offsetWidth);
  const left=clamp(d.x-rect.left-bar.clientLeft+bar.scrollLeft-d.grab,min,max);
  const oldPositions=new Map(list.filter(el=>el!==d.row).map(el=>[el,el.getBoundingClientRect().left]));
  let changed=false;
  for(let n=0;n<list.length;n++){const order=rows(),i=order.indexOf(d.row),prev=order[i-1],next=order[i+1],slot=d.row.offsetLeft;
   if(next&&left>slot+extent(next)/2){bar.insertBefore(next,d.row);changed=true;}
   else if(prev&&left<slot-extent(prev)/2){bar.insertBefore(d.row,prev);changed=true;}
   else break;
  }
  if(changed){for(const [el,x] of oldPositions)moveNeighbor(el,x);bar.dataset.dragIndex=String(rows().indexOf(d.row));}
  d.row.style.transform='translateX('+(left-d.row.offsetLeft)+'px)';
 }
 function tick(){frame=0;if(!drag?.active)return;const r=bar.getBoundingClientRect(),edge=Math.min(44,r.width*.2),x=drag.x-r.left;
  if(bar.scrollWidth>bar.clientWidth&&edge>0){const speed=x<edge?-Math.min(24,Math.max(0,(edge-x)/edge*15)):x>r.width-edge?Math.min(24,Math.max(0,(x-r.width+edge)/edge*15)):0;if(speed)bar.scrollLeft+=speed;}
  arrange();frame=requestAnimationFrame(tick);
 }
 function finish(commit=false){
  const d=drag;if(!d)return;drag=null;if(frame){cancelAnimationFrame(frame);frame=0;}
  if(!d.active)return;
  const finalOrder=rows(),to=finalOrder.indexOf(d.row),visualPositions=new Map(finalOrder.map(el=>[el,el.getBoundingClientRect().left])),scroll=bar.scrollLeft;
  suppressClick=true;delete bar.dataset.dragIndex;bar.classList.remove('is-reordering');
  for(const el of finalOrder){cancelAnimation(el);el.classList.remove('tab-dragging');el.style.transform='';}
  if(!commit){for(const el of d.original)if(el.isConnected)bar.append(el);bar.scrollLeft=d.scroll;}
  if(bar.hasPointerCapture(d.id))bar.releasePointerCapture(d.id);
  if(commit&&to!==d.from&&to>=0){onCommit(d.from,to);bar.scrollLeft=scroll;const settled=rows();if(settled.length===finalOrder.length)settled.forEach((el,i)=>moveNeighbor(el,visualPositions.get(finalOrder[i])));}
  else{onRefresh?.();if(commit&&d.row.isConnected)moveNeighbor(d.row,visualPositions.get(d.row));}

 }
 bar.addEventListener('pointerdown',e=>{suppressClick=false;if(drag||e.button!==0||e.isPrimary===false)return;const button=e.target.closest('.studio-tab-select'),row=button?.closest('.studio-document-tab');if(!row||rows().length<2||bar.inert)return;const r=row.getBoundingClientRect();drag={id:e.pointerId,row,button,x:e.clientX,start:e.clientX,grab:e.clientX-r.left,active:false};});
 window.addEventListener('pointermove',e=>{const d=drag;if(!d||e.pointerId!==d.id)return;if(e.pointerType==='mouse'&&!(e.buttons&1)){finish(false);return;}d.x=e.clientX;if(!d.active){if(Math.abs(d.x-d.start)<5)return;if(!canStart()||!d.row.isConnected||bar.inert){drag=null;return;}for(const el of rows())cancelAnimation(el);d.original=rows();d.from=d.original.indexOf(d.row);d.scroll=bar.scrollLeft;d.active=true;bar.classList.add('is-reordering');bar.dataset.dragIndex=String(d.from);d.row.classList.add('tab-dragging');try{bar.setPointerCapture(d.id);}catch{finish(false);return;}frame=requestAnimationFrame(tick);}e.preventDefault();arrange();},{passive:false});
 window.addEventListener('pointerup',e=>{if(drag?.id===e.pointerId)finish(true);});
 window.addEventListener('pointercancel',e=>{if(drag?.id===e.pointerId)finish(false);});
 bar.addEventListener('lostpointercapture',e=>{if(drag?.id===e.pointerId)finish(false);});
 bar.addEventListener('click',e=>{if(suppressClick){suppressClick=false;e.preventDefault();e.stopImmediatePropagation();}},true);
 window.addEventListener('keydown',e=>{if(!drag?.active)return;if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();finish(false);}},true);
 window.addEventListener('blur',()=>finish(false));
 return {get active(){return !!drag?.active;},cancel:()=>finish(false)};
}
