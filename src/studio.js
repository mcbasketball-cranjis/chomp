// Independent local alpha workspace. All artwork stays in memory until exported.
export function mountStudio({api,selectedItem,isBusy,notify}){
  const d=document.createElement('dialog');d.className='chomp-dialog studio-dialog';
  d.innerHTML=`<header><h2>Chomp Studio <small class="brand-version">Alpha</small></h2><button data-close aria-label="Close studio">×</button></header>
  <div class="studio-body"><aside class="studio-tools"><h3>Document</h3><button id="s-new">New canvas</button><label>Width <input id="s-width" type="number" min="1" max="4096" value="1200"></label><label>Height <input id="s-height" type="number" min="1" max="4096" value="800"></label><button id="s-open">Add image layer…</button><input id="s-file" type="file" accept="image/png,image/jpeg,image/webp,image/avif" hidden><button id="s-queue">Add selected image</button>
  <h3>Draw</h3><label>Tool<select id="s-tool"><option value="move">Move</option><option value="rect">Rectangle</option><option value="ellipse">Ellipse</option><option value="brush">Brush</option><option value="text">Text</option></select></label><label>Color<input id="s-color" type="color" value="#00aa91"></label><label>Size<input id="s-size" type="number" min="1" max="200" value="24"></label><label>Text<input id="s-text" maxlength="200" value="Text"></label><button id="s-undo">Undo</button><button id="s-redo">Redo</button><button id="s-export">Export PNG…</button></aside>
  <div class="studio-board"><canvas width="1200" height="800" aria-label="Artwork canvas"></canvas></div>
  <aside class="studio-inspector"><h3>Layers</h3><div class="studio-layers" id="s-layers"></div><label>Opacity<input id="s-opacity" type="range" min="0" max="100" value="100"></label><button id="s-up">Move up</button><button id="s-down">Move down</button><button id="s-hide">Show / hide</button><button id="s-delete">Delete layer</button><p role="status" id="s-status">Alpha: save your work as PNG before closing the app.</p></aside></div>`;
  document.body.append(d);
  const q=id=>d.querySelector('#s-'+id), canvas=d.querySelector('canvas'),ctx=canvas.getContext('2d');
  let layers=[],selected=-1,history=[],future=[],gesture=null,dirty=false,serial=0,loading=false;
  const images=new Map();
  const status=msg=>q('status').textContent=msg;
  const clone=()=>({width:canvas.width,height:canvas.height,layers:structuredClone(layers),selected});
  function record(){history.push(clone());if(history.length>35)history.shift();future=[];dirty=true;}
  function restore(s){canvas.width=s.width;canvas.height=s.height;layers=s.layers;selected=s.selected;draw();}
  function draw(){
    ctx.clearRect(0,0,canvas.width,canvas.height);
    for(const l of layers){if(l.hidden)continue;ctx.save();ctx.globalAlpha=l.opacity;ctx.translate(l.x,l.y);ctx.fillStyle=l.color||'#000';ctx.strokeStyle=l.color||'#000';
      if(l.type==='image'){const im=images.get(l.image);if(im)ctx.drawImage(im,0,0,l.w,l.h);}
      if(l.type==='rect')ctx.fillRect(0,0,l.w,l.h);
      if(l.type==='ellipse'){ctx.beginPath();ctx.ellipse(l.w/2,l.h/2,Math.abs(l.w/2),Math.abs(l.h/2),0,0,Math.PI*2);ctx.fill();}
      if(l.type==='text'){ctx.font=l.size+'px sans-serif';ctx.textBaseline='top';ctx.fillText(l.text,0,0);}
      if(l.type==='brush'){ctx.lineWidth=l.size;ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();ctx.moveTo(l.points[0][0],l.points[0][1]);for(const [x,y] of l.points)ctx.lineTo(x,y);if(l.points.length===1)ctx.lineTo(l.points[0][0]+.01,l.points[0][1]);ctx.stroke();}
      ctx.restore();
    }
    q('layers').replaceChildren();for(let i=layers.length-1;i>=0;i--){const l=layers[i],b=document.createElement('button');b.textContent=(l.hidden?'Hidden · ':'')+l.name;b.setAttribute('aria-pressed',String(i===selected));b.onclick=()=>{selected=i;draw();};q('layers').append(b);}
    q('opacity').value=String(Math.round((layers[selected]?.opacity??1)*100));for(const id of ['opacity','up','down','hide','delete'])q(id).disabled=!layers[selected];
    q('undo').disabled=!history.length;q('redo').disabled=!future.length;
  }
  const mutate=fn=>{if(!layers[selected])return;record();fn();draw();};
  q('new').onclick=()=>{const w=Number(q('width').value),h=Number(q('height').value);if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w>4096||h>4096){status('Enter dimensions from 1 to 4096 pixels.');return;}record();canvas.width=w;canvas.height=h;layers=[];selected=-1;draw();};
  async function addImage(blob,name){if(loading)return;loading=true;try{if(blob.size>64*1024*1024)throw Error('Image exceeds 64 MB.');if(images.size>=16)throw Error('Alpha image-layer limit reached. Restart Studio after exporting.');const im=await createImageBitmap(blob);if(im.width*im.height>16_000_000){im.close();throw Error('Image exceeds 16 megapixels.');}const id=++serial;images.set(id,im);const scale=Math.min(1,canvas.width/im.width,canvas.height/im.height);record();layers.push({type:'image',image:id,name,x:0,y:0,w:im.width*scale,h:im.height*scale,opacity:1});selected=layers.length-1;draw();}catch(e){status(e.message);}finally{loading=false;}}
  q('open').onclick=()=>q('file').click();
  q('file').onchange=()=>{const f=q('file').files[0];if(f)addImage(f,f.name);q('file').value='';};
  q('queue').onclick=async()=>{try{const i=selectedItem();if(!i||!['jpg','png','webp','avif'].includes(i.format)||!api)throw Error('Select a raster image in the Chomp queue first.');await addImage(new Blob([await api.readImage(i.id)]),i.name);}catch(e){status(e.message);}};
  q('undo').onclick=()=>{if(history.length){future.push(clone());restore(history.pop());dirty=true;}};
  q('redo').onclick=()=>{if(future.length){history.push(clone());restore(future.pop());dirty=true;}};
  q('opacity').onchange=()=>{const value=Number(q('opacity').value)/100;mutate(()=>layers[selected].opacity=value);};
  q('hide').onclick=()=>mutate(()=>layers[selected].hidden=!layers[selected].hidden);
  q('delete').onclick=()=>mutate(()=>{layers.splice(selected,1);selected=Math.min(selected,layers.length-1);});
  const reorder=delta=>{const n=selected+delta;if(n<0||n>=layers.length)return;mutate(()=>{[layers[selected],layers[n]]=[layers[n],layers[selected]];selected=n;});};
  q('up').onclick=()=>reorder(1);q('down').onclick=()=>reorder(-1);
  function point(e){const r=canvas.getBoundingClientRect();return [(e.clientX-r.left)*canvas.width/r.width,(e.clientY-r.top)*canvas.height/r.height];}
  canvas.onpointerdown=e=>{if(e.button!==0||gesture)return;const [x,y]=point(e),type=q('tool').value;if(type==='move'&&!layers[selected])return;if(layers.length>=200&&type!=='move'){status('Alpha layer limit reached.');return;}record();canvas.setPointerCapture(e.pointerId);
    if(type==='move'){const l=layers[selected];gesture={x,y,ox:l.x,oy:l.y,id:e.pointerId,type};return;}
    const l={type,name:type[0].toUpperCase()+type.slice(1)+' '+(++serial),x,y,w:1,h:1,color:q('color').value,size:Math.max(1,Math.min(200,Number(q('size').value)||24)),text:q('text').value,points:[[0,0]],opacity:1};layers.push(l);selected=layers.length-1;gesture={x,y,id:e.pointerId,type};draw();
  };
  canvas.onpointermove=e=>{if(!gesture||gesture.id!==e.pointerId)return;const [x,y]=point(e),l=layers[selected],g=gesture;if(!l)return;if(g.type==='move'){l.x=g.ox+x-g.x;l.y=g.oy+y-g.y;}else if(g.type==='brush'){if(l.points.length<10000)l.points.push([x-g.x,y-g.y]);}else if(g.type!=='text'){l.x=Math.min(x,g.x);l.y=Math.min(y,g.y);l.w=Math.max(1,Math.abs(x-g.x));l.h=Math.max(1,Math.abs(y-g.y));}draw();};
  canvas.onpointerup=canvas.onpointercancel=()=>{gesture=null;};
  q('export').onclick=async()=>{try{if(!api)throw Error('Use the desktop app to export.');const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw Error('PNG encoding failed.');if(await api.studioSave(new Uint8Array(await blob.arrayBuffer()))){dirty=false;status('PNG exported.');}}catch(e){status(e.code==='EEXIST'?'Choose a new filename; existing artwork is never overwritten.':e.message);}};
  d.querySelector('[data-close]').onclick=()=>d.close();
  document.getElementById('studio-open').onclick=()=>{if(isBusy()){notify('Finish the current operation first.');return;}if(!d.open)d.showModal();if(dirty)status('Unsaved artwork is still in memory.');draw();};
}
