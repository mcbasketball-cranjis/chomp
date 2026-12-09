// Actual AppKit glass is acknowledged by the main process before making
// the Chromium material transparent. Controls stay real DOM elements.
// Floating controls overlap the full artwork scrollport. The native mirror
// uses the same scroll geometry; CSS fallback blurs the actual DOM artwork.
const selectors=['.studio-file-group','.studio-header-actions','.studio-layers-panel','.studio-inspector','.studio-tools'];
const rect=el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};};
const visible=el=>!!el&&el.getClientRects().length>0&&getComputedStyle(el).visibility!=='hidden'&&el.getBoundingClientRect().width>0&&el.getBoundingClientRect().height>0;
const round=n=>Math.round(n*100)/100;
export function cutoutPath(bounds,panels){const w=round(bounds.width),h=round(bounds.height);let p='M0 0H'+w+'V'+h+'H0Z';for(const r of panels){if(r.x>=bounds.x+bounds.width||r.y>=bounds.y+bounds.height||r.x+r.width<=bounds.x||r.y+r.height<=bounds.y)continue;const x=round(r.x-bounds.x),y=round(r.y-bounds.y),right=round(x+r.width),bottom=round(y+r.height),a=round(Math.min(r.radius,r.width/2,r.height/2));p+=' M'+(x+a)+' '+y+'H'+(right-a)+'Q'+right+' '+y+' '+right+' '+(y+a)+'V'+(bottom-a)+'Q'+right+' '+bottom+' '+(right-a)+' '+bottom+'H'+(x+a)+'Q'+x+' '+bottom+' '+x+' '+(bottom-a)+'V'+(y+a)+'Q'+x+' '+y+' '+(x+a)+' '+y+'Z';}return 'path(evenodd,"'+p+'")';}
export function mountGlassPanels({api,workspace,canvas,board,header}) {
 if(!api?.setGlassPanels||!/Mac/.test(navigator.platform))return {layout(){},artwork(){}};
 const root=document.documentElement,preview=document.createElement('canvas'),elements=[...selectors.map(s=>workspace.querySelector(s)),document.getElementById('app-sidebar')].filter(Boolean);
 let scheduled=0,inflight=false,again=false,revision=0,sentRevision=-1,lastImage=0,imageTimer=0,lastGeometry='',native=false;
 const enabled=()=>root.dataset.platform==='darwin'&&root.dataset.glass==='native'&&!workspace.hidden&&!workspace.classList.contains('studio-canvas-only')&&!workspace.classList.contains('studio-live-edit')&&!workspace.classList.contains('studio-panel-moving')&&!document.querySelector('dialog[open]')&&!matchMedia('(prefers-reduced-transparency: reduce)').matches;
 function clearVisual(){workspace.removeAttribute('data-native-panels');for(const el of elements)el.removeAttribute('data-native-glass-panel');board.style.removeProperty('--native-board-clip');header.style.removeProperty('--native-header-clip');}
 function schedule(){if(inflight){again=true;return;}if(!scheduled)scheduled=requestAnimationFrame(sync);}
 function artwork(){revision++;schedule();}
 function makeImage(){const z=Math.min(1,1024/Math.max(canvas.width,canvas.height));preview.width=Math.max(1,Math.round(canvas.width*z));preview.height=Math.max(1,Math.round(canvas.height*z));const c=preview.getContext('2d');const checker=workspace.dataset.checker;c.fillStyle=checker==='dark'?'#30353b':checker==='light'?'#ffffff':'#ffffff';c.fillRect(0,0,preview.width,preview.height);if(checker!=='dark'&&checker!=='light'){const tile=Math.max(2,10*z);c.fillStyle='#dddddd';for(let y=0;y<preview.height;y+=tile)for(let x=0;x<preview.width;x+=tile)if((Math.round(x/tile)+Math.round(y/tile))%2)c.fillRect(x,y,tile,tile);}c.drawImage(canvas,0,0,preview.width,preview.height);return preview.toDataURL('image/png');}
 async function sync(){scheduled=0;if(inflight){again=true;return;}inflight=true;try{
   if(!enabled()||!visible(board)||!visible(canvas)){clearVisual();if(native||lastGeometry){await api.setGlassPanels(null);native=false;lastGeometry='';sentRevision=-1;}return;}
   const active=elements.filter(visible),panels=active.map(el=>{const r=rect(el);return {...r,radius:Math.min(40,parseFloat(getComputedStyle(el).borderTopLeftRadius)||0)};});
   if(!panels.length){clearVisual();if(native)await api.setGlassPanels(null);native=false;lastGeometry='';sentRevision=-1;return;}
   const bounds=rect(board),headerBounds=rect(header);
   // Even-odd cutouts cannot represent overlapping glass rectangles. Use the real DOM backdrop in that case or when a moved group crosses material boundaries.
   const overlap=(a,b)=>a.x<b.x+b.width&&b.x<a.x+a.width&&a.y<b.y+b.height&&b.y<a.y+a.height;
   const contains=(a,b)=>b.x>=a.x&&b.y>=a.y&&b.x+b.width<=a.x+a.width&&b.y+b.height<=a.y+a.height;
   if(panels.some((p,i)=>panels.slice(i+1).some(q=>overlap(p,q)))||active.some((el,i)=>el.hasAttribute('data-studio-panel-custom')&&!contains(bounds,panels[i])&&!contains(headerBounds,panels[i]))){clearVisual();if(native||lastGeometry)await api.setGlassPanels(null);native=false;lastGeometry='';sentRevision=-1;return;}
   const art=rect(canvas),geometry={panels,board:bounds,artwork:art,dark:root.dataset.theme==='dark'},key=JSON.stringify(geometry),now=performance.now();
   const needImage=sentRevision!==revision,sendImage=needImage&&(sentRevision<0||now-lastImage>=120),sending=revision;
   if(needImage&&!sendImage&&!imageTimer)imageTimer=setTimeout(()=>{imageTimer=0;schedule();},Math.max(1,120-(now-lastImage)));
   if(key===lastGeometry&&!sendImage&&native&&workspace.dataset.nativePanels==='true')return;
   if(key!==lastGeometry)clearVisual();
   const payload=sendImage?{...geometry,png:makeImage()}:geometry,ok=await api.setGlassPanels(payload);
   if(!ok){clearVisual();await api.setGlassPanels(null);native=false;lastGeometry='';sentRevision=-1;return;}
   native=true;lastGeometry=key;if(sendImage){sentRevision=sending;lastImage=now;}
   if(!enabled()){clearVisual();await api.setGlassPanels(null);native=false;lastGeometry='';sentRevision=-1;return;}
   // Recheck geometry after asynchronous IPC, avoiding stale holes on resize.
   if(elements.filter(visible).length!==active.length||active.some((el,i)=>JSON.stringify(rect(el))!==JSON.stringify({x:panels[i].x,y:panels[i].y,width:panels[i].width,height:panels[i].height}))||JSON.stringify(rect(board))!==JSON.stringify(bounds)||JSON.stringify(rect(canvas))!==JSON.stringify(art)){clearVisual();again=true;return;}
   board.style.setProperty('--native-board-clip',cutoutPath(bounds,panels));header.style.setProperty('--native-header-clip',cutoutPath(rect(header),panels));for(const el of elements)el.toggleAttribute('data-native-glass-panel',active.includes(el));workspace.dataset.nativePanels='true';
 }catch{clearVisual();try{await api.setGlassPanels(null);}catch{}native=false;lastGeometry='';sentRevision=-1;}finally{inflight=false;if(again){again=false;schedule();}}}
 const observer=new ResizeObserver(schedule);for(const el of [workspace,board,header,canvas,...elements])observer.observe(el);
 const mutation=new MutationObserver(schedule);mutation.observe(root,{attributes:true,attributeFilter:['data-glass','data-theme','data-platform','data-sidebar','data-active-workspace']});mutation.observe(workspace,{attributes:true,attributeFilter:['class','hidden','data-checker']});for(const el of elements)mutation.observe(el,{attributes:true,attributeFilter:['hidden','class']});const dialogs=new MutationObserver(records=>{if(records.some(r=>r.target instanceof HTMLDialogElement))schedule();});dialogs.observe(document.body,{subtree:true,attributes:true,attributeFilter:['open']});
 board.addEventListener('scroll',schedule,{passive:true});window.addEventListener('resize',schedule);matchMedia('(prefers-reduced-transparency: reduce)').addEventListener('change',schedule);schedule();return {layout:schedule,artwork};
}
