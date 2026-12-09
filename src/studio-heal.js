// Local, deterministic content-aware retouching. Source pixels are immutable
// for the entire stroke. Alpha is never synthesized; selection limits writes,
// not access to surrounding intact texture.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=x=>x*x*(3-2*x);
export function healingDabs(points,spacing){
 const out=[];let remaining=spacing,last=null;
 for(const p of points){if(!p||!p.every(Number.isFinite))continue;
  if(!last){out.push([...p]);last=p;continue;}
  let a=last,dx=p[0]-a[0],dy=p[1]-a[1],len=Math.hypot(dx,dy);
  while(len>=remaining&&len>0){a=[a[0]+dx*remaining/len,a[1]+dy*remaining/len];out.push(a);if(out.length>12000)throw Error('Healing stroke is too long; use shorter strokes.');dx=p[0]-a[0];dy=p[1]-a[1];len=Math.hypot(dx,dy);remaining=spacing;}
  remaining-=len;last=p;
 }
 if(last&&Math.hypot(last[0]-out.at(-1)[0],last[1]-out.at(-1)[1])>.01)out.push([...last]);
 return out;
}
const offsets=(r,n)=>Array.from({length:n},(_,i)=>[Math.cos(i*2*Math.PI/n)*r,Math.sin(i*2*Math.PI/n)*r]);
export function healPixels(data,w,h,points,radius,strength=1,selection=null,options={}){
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||data.length!==w*h*4||selection&&selection.length!==w*h)throw Error('Invalid healing image dimensions.');
 if(!points.length)return 0;
 radius=clamp(Number(radius)||2,2,256);strength=clamp(Number(strength)||0,0,1);
 if(!strength)return 0;
 const hardness=clamp(options.hardness??.72,0,1),texture=clamp(options.texture??1,0,1),source=options.source,progress=options.progress||(()=>{});
 const dabs=healingDabs(points,Math.max(1,radius*.48));if(!dabs.length)return 0;
 if(dabs.length*Math.PI*radius*radius>160e6)throw Error('Healing stroke is too large; use a smaller brush or shorter stroke.');
 const x0=clamp(Math.floor(Math.min(...dabs.map(p=>p[0]))-radius-1),0,w-1),y0=clamp(Math.floor(Math.min(...dabs.map(p=>p[1]))-radius-1),0,h-1);
 const x1=clamp(Math.ceil(Math.max(...dabs.map(p=>p[0]))+radius+1),0,w-1),y1=clamp(Math.ceil(Math.max(...dabs.map(p=>p[1]))+radius+1),0,h-1);
 const rw=x1-x0+1,rh=y1-y0+1,area=rw*rh;
 if(area>24e6)throw Error('Healing stroke spans too much of the image; use shorter strokes.');
 const original=new Uint8ClampedArray(data),mask=new Uint8Array(area),weight=new Float32Array(area);
 const index=(x,y)=>x>=0&&y>=0&&x<w&&y<h?(y*w+x)*4:-1;
 const local=(x,y)=>x>=x0&&y>=y0&&x<=x1&&y<=y1?(y-y0)*rw+x-x0:-1;
 const blocked=(x,y)=>{const j=local(x,y);return j>=0&&mask[j]>0;};
 const known=(x,y)=>{const i=index(x,y);return i>=0&&original[i+3]>=32&&!blocked(x,y)?i:-1;};
 const visit=(px,py,fn)=>{for(let y=Math.max(0,Math.ceil(py-radius-.5));y<=Math.min(h-1,Math.floor(py+radius+.5));y++)for(let x=Math.max(0,Math.ceil(px-radius-.5));x<=Math.min(w-1,Math.floor(px+radius+.5));x++){const dist=Math.hypot(x-px,y-py);if(dist<=radius+.5)fn(x,y,dist,local(x,y));}};
 // Build the complete target exclusion mask, including the feather. Do not
 // let a selected subregion or a previous dab leak the blemish back in.
 for(const [px,py] of dabs)visit(px,py,(x,y,d,j)=>{const a=smooth(clamp((radius+.5-d)/Math.max(1,radius*(1-hardness)+.5),0,1));mask[j]=Math.max(mask[j],Math.max(1,Math.round(a*255)));});
 progress(.08);
 const rings=[...offsets(radius*1.22,24),...offsets(radius*1.65,16)],probes=[[0,0],...offsets(radius*.52,8),...offsets(radius*.88,12)];
 const luminance=i=>.2126*original[i]+.7152*original[i+1]+.0722*original[i+2];
 function boundary(cx,cy){
  const result=[],seen=new Set();
  for(const [dx,dy] of rings){const x=Math.round(cx+dx),y=Math.round(cy+dy),i=known(x,y);if(i<0||seen.has(i))continue;seen.add(i);result.push({dx:x-cx,dy:y-cy,i,x,y});}
  return result;
 }
 // Compare texture/edge arrangement after estimating a robust local tone
 // shift. Penalize large shifts and low-validity/contaminated source patches.
 function candidate(cx,cy,sx,sy,b){
  sx=Math.round(sx);sy=Math.round(sy);
  if(index(sx,sy)<0)return null;
  let valid=0,total=0;for(const [dx,dy] of probes){const tx=Math.round(cx+dx),ty=Math.round(cy+dy);if(index(tx,ty)<0)continue;total++;if(known(Math.round(sx+dx),Math.round(sy+dy))>=0)valid++;}
  if(!total||valid<total*.90)return null;
  const pairs=[];let dr=0,dg=0,db=0;
  for(const q of b){const j=known(sx+q.dx,sy+q.dy);if(j<0)continue;const i=q.i,p=[original[i]-original[j],original[i+1]-original[j+1],original[i+2]-original[j+2]];pairs.push({i,j,p});dr+=p[0];dg+=p[1];db+=p[2];}
  if(pairs.length<Math.max(3,b.length*.6))return null;
  const mean=[dr/pairs.length,dg/pairs.length,db/pairs.length];
  // Huber-like reweighting reduces outlier influence at real edges.
  const tone=[0,0,0];let n=0;for(const {p} of pairs){const err=Math.hypot(p[0]-mean[0],p[1]-mean[1],p[2]-mean[2]),a=1/Math.max(1,err/36);for(let k=0;k<3;k++)tone[k]+=p[k]*a;n+=a;}for(let k=0;k<3;k++)tone[k]=clamp(tone[k]/n,-96,96);
  let cost=0,mt=0,ms=0;for(const {i,j,p} of pairs){for(let k=0;k<3;k++){const v=p[k]-tone[k];cost+=Math.abs(v)<24?v*v:48*Math.abs(v)-576;}mt+=luminance(i);ms+=luminance(j);}
  mt/=pairs.length;ms/=pairs.length;let vt=0,vs=0,corr=0;for(const {i,j} of pairs){const a=luminance(i)-mt,b=luminance(j)-ms;vt+=a*a;vs+=b*b;corr+=a*b;}
  cost=cost/pairs.length+.12*tone.reduce((s,v)=>s+v*v,0)+.65*(Math.sqrt(vt/pairs.length)-Math.sqrt(vs/pairs.length))**2;
  if(vt>pairs.length*25&&vs>pairs.length*25)cost+=90*(1-corr/Math.sqrt(vt*vs));
  cost+=2.2*Math.hypot(sx-cx,sy-cy)/radius+250*(1-valid/total);
  return {sx,sy,tone,cost};
 }
 function find(cx,cy,b,px,py){
  if(source){const sx=Math.round(px+source[0]-points[0][0]),sy=Math.round(py+source[1]-points[0][1]);return candidate(cx,cy,sx,sy,b);}
  let best=null;const seen=new Set();function offer(x,y){x=Math.round(x);y=Math.round(y);const key=y*w+x;if(seen.has(key))return;seen.add(key);const c=candidate(cx,cy,x,y,b);if(c&&(!best||c.cost<best.cost))best=c;}
  // Local first; wider candidates help long scratches and repeated texture.
  for(const d of [2.1,3.1,4.7,6.5,9])for(const [dx,dy] of offsets(radius*d,16))offer(cx+dx,cy+dy);
  // Edge/corner images and tiny images may need nearer intact material.
  for(const [dx,dy] of offsets(radius*1.6,12))offer(cx+dx,cy+dy);
  if(best)for(const step of [Math.max(1,Math.round(radius*.3)),Math.max(1,Math.round(radius*.12)),1]){const a=best.sx,b=best.sy;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)offer(a+dx*step,b+dy*step);}
  return best;
 }
 // Direction-aware boundary interpolation is a conservative fallback when
 // there is no valid donor (e.g. small images or a stroke near an edge).
 function estimate(x,y,b,out){
  let sum=0;out[0]=out[1]=out[2]=0;
  for(const q of b){const dx=q.x-x,dy=q.y-y,a=1/(dx*dx+dy*dy+Math.max(1,radius*.12)**2);sum+=a;for(let k=0;k<3;k++)out[k]+=original[q.i+k]*a;}
  if(sum)for(let k=0;k<3;k++)out[k]/=sum;return sum>0;
 }
 const toneAt=[0,0,0],sample=[0,0,0];
 for(let d=0;d<dabs.length;d++){
  const [px,py]=dabs[d],cx=Math.round(px),cy=Math.round(py),b=boundary(cx,cy);
  if(b.length>=3){
   const best=find(cx,cy,b,px,py);
   // Sampled mode never silently substitutes a different source.
   if(best||!source)visit(px,py,(x,y,dist,j)=>{
    const o=index(x,y);if(!original[o+3]||selection&&!selection[o/4])return;
    const q=best?known(best.sx+x-cx,best.sy+y-cy):-1;
    if(q>=0){for(let k=0;k<3;k++)sample[k]=clamp(original[q+k]+best.tone[k],0,255);if(texture<1&&estimate(x,y,b,toneAt))for(let k=0;k<3;k++)sample[k]=sample[k]*texture+toneAt[k]*(1-texture);}
    else{if(source||!estimate(x,y,b,sample))return;}
    // Overlapping patches crossfade smoothly, instead of strongest dab wins.
    const a=Math.max(.015,1-dist/(radius+.501))**2,previous=weight[j],next=previous+a;
    for(let k=0;k<3;k++)data[o+k]=Math.round((data[o+k]*previous+sample[k]*a)/next);
    weight[j]=next;
   });
  }
  if(d%8===0)progress(.08+.86*(d+1)/dabs.length);
 }
 let changed=0;for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const j=local(x,y);if(!weight[j])continue;const o=index(x,y),a=strength*mask[j]/255;let differs=false;for(let k=0;k<3;k++){const v=Math.round(original[o+k]*(1-a)+data[o+k]*a);data[o+k]=v;differs||=v!==original[o+k];}if(differs)changed++;}
 progress(1);return changed;
}
