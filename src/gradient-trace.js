// Fit a continuous paint field before palette quantization. Geometry is inferred
// from coverage, never from the individual color bands of a gradient.
const hex=c=>'#'+c.map(x=>Math.max(0,Math.min(255,Math.round(x))).toString(16).padStart(2,'0')).join('');
const fmt=x=>Number(x.toFixed(4));
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const rgbDistance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);

function fit(samples,position,variation){
  let lo=Infinity,hi=-Infinity;
  const positions=samples.map(s=>{const q=position(s);lo=Math.min(lo,q);hi=Math.max(hi,q);return q;});
  const span=hi-lo;if(span<3)return null;
  const count=24,bins=Array.from({length:count},()=>[0,0,0,0]);
  for(let i=0;i<samples.length;i++){const j=clamp(Math.round((positions[i]-lo)/span*(count-1)),0,count-1),b=bins[j],s=samples[i];for(let k=0;k<3;k++)b[k]+=s[k+2];b[3]++;}
  const colors=bins.map(b=>b[3]?b.slice(0,3).map(v=>v/b[3]):null);
  for(let j=0;j<count;j++)if(!colors[j]){let l=j-1,r=j+1;while(l>=0&&!colors[l])l--;while(r<count&&!colors[r])r++;colors[j]=l<0?colors[r]:r>=count?colors[l]:colors[l].map((v,k)=>v+(colors[r][k]-v)*(j-l)/(r-l));}
  let error=0,good=0;
  for(let i=0;i<samples.length;i++){const u=clamp((positions[i]-lo)/span*(count-1),0,count-1),j=Math.min(count-2,Math.floor(u)),f=u-j;let e=0;for(let k=0;k<3;k++)e+=(samples[i][k+2]-colors[j][k]*(1-f)-colors[j+1][k]*f)**2;error+=e;if(e<22*22*3)good++;}
  const rmse=Math.sqrt(error/(samples.length*3));
  const jumps=colors.slice(1).map((c,j)=>rgbDistance(c,colors[j]));
  const total=jumps.reduce((a,b)=>a+b,0),largest=Math.max(...jumps);
  // Interpolated empty bins cannot establish a gradient. Two distant flat
  // inks otherwise look like one smooth transition across unsampled space.
  let observedTravel=0,observedChanges=0;
  for(let j=0;j<jumps.length;j++)if(bins[j][3]&&bins[j+1][3]){
    observedTravel+=jumps[j];if(jumps[j]>2)observedChanges++;
  }
  if(observedChanges<4||observedTravel<total*.65)return null;
  // Reject hard color boundaries and constant/noisy fills. A true gradient
  // must vary across space and explain almost all of the interior samples.
  if(rmse>Math.min(11,variation*.30)||good/samples.length<.97||total<24||largest>Math.min(90,total*.34))return null;
  return {lo,hi,colors,rmse};
}

function fitField(image,mask=null){
  const {width:w,height:h,data:d}=image,n=w*h,step=Math.max(1,Math.ceil(n/12000));
  let peak=0;for(let i=0;i<n;i++)if(!mask||mask[i])peak=Math.max(peak,d[i*4+3]);
  if(peak<32)return null;
  const samples=[];let minX=w,minY=h,maxX=0,maxY=0;
  for(let i=0;i<n;i+=step){const p=i*4;if((mask&&!mask[i])||d[p+3]<peak*.95)continue;const x=i%w+.5,y=Math.floor(i/w)+.5;samples.push([x,y,d[p],d[p+1],d[p+2]]);minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);}
  if(samples.length<64)return null;
  const means=[0,0,0];for(const s of samples)for(let k=0;k<3;k++)means[k]+=s[k+2]/samples.length;
  const variation=Math.sqrt(samples.reduce((e,s)=>e+means.reduce((q,v,k)=>q+(s[k+2]-v)**2,0),0)/(samples.length*3));
  if(variation<8)return null;
  // Check local continuity so a sharp two-tone logo cannot pass just because
  // a few interpolated gradient stops happen to approximate its colors.
  let edges=0,hard=0,smooth=0;
  for(let i=0;i<n;i+=step){if((mask&&!mask[i])||d[i*4+3]<peak*.95)continue;
    for(const j of [i%w+1<w?i+1:-1,i+w<n?i+w:-1]){if(j<0||(mask&&!mask[j])||d[j*4+3]<peak*.95)continue;
      const a=i*4,b=j*4,delta=Math.hypot(d[a]-d[b],d[a+1]-d[b+1],d[a+2]-d[b+2]);edges++;if(delta>45)hard++;if(delta>0.9&&delta<35)smooth++;}
  }
  if(!edges||hard/edges>.035||smooth/edges<.06)return null;
  let best=null;
  const consider=(f,geometry)=>{if(f&&(!best||f.rmse<best.rmse-.15))best={...f,...geometry};};
  // Sweep directions in actual pixel coordinates, including reversed and
  // symmetric multistop gradients whose global regression slope is zero.
  for(let a=0;a<180;a+=15){const dx=Math.cos(a*Math.PI/180),dy=Math.sin(a*Math.PI/180);consider(fit(samples,s=>s[0]*dx+s[1]*dy,variation),{type:'linear',dx,dy,angle:a});}
  if(best?.type==='linear'){const angle=best.angle;for(let a=angle-12;a<=angle+12;a+=3){const dx=Math.cos(a*Math.PI/180),dy=Math.sin(a*Math.PI/180);consider(fit(samples,s=>s[0]*dx+s[1]*dy,variation),{type:'linear',dx,dy,angle:a});}}
  // Radial candidates cover centered and offset lights. Only prefer a radial
  // field if it predicts the source better than the linear alternatives.
  const bw=maxX-minX,bh=maxY-minY;
  for(const fx of [0,.25,.5,.75,1])for(const fy of [0,.25,.5,.75,1]){
    const cx=minX+bw*fx,cy=minY+bh*fy;consider(fit(samples,s=>Math.hypot(s[0]-cx,s[1]-cy),variation),{type:'radial',cx,cy});
  }
  if(best?.type==='radial'){const {cx,cy}=best;for(const dx of [-.10,-.05,0,.05,.10])for(const dy of [-.10,-.05,0,.05,.10]){const x=cx+dx*bw,y=cy+dy*bh;consider(fit(samples,s=>Math.hypot(s[0]-x,s[1]-y),variation),{type:'radial',cx:x,cy:y});}}
  if(!best)return null;
  let stops=best.colors.map((c,i)=>({offset:fmt(i/(best.colors.length-1)),color:hex(c)}));
  let gradient;
  if(best.type==='radial'){
    // SVG radial coordinates start at the center, including any unsampled hole.
    stops=stops.map(s=>({...s,offset:fmt((best.lo+s.offset*(best.hi-best.lo))/best.hi)}));
    if(stops[0].offset>0)stops.unshift({offset:0,color:stops[0].color});
    gradient={type:'radial',cx:fmt(best.cx),cy:fmt(best.cy),r:fmt(best.hi),stops};
  }else{const {dx,dy,lo,hi}=best;gradient={type:'linear',x1:fmt(lo*dx),y1:fmt(lo*dy),x2:fmt(hi*dx),y2:fmt(hi*dy),stops};}
  const coverage=new Uint8Array(n);
  for(let i=0;i<n;i++)if(!mask||mask[i])coverage[i]=Math.round(d[i*4+3]*255/peak);
  return {gradient,coverage,opacity:peak/255};
}

export function gradientArtwork(image){
  const full=fitField(image);if(full)return full;
  // A gradient logo can have an opaque, uniform matte (e.g. a JPEG). Try
  // the foreground independently, but only with agreeing border samples.
  const {width:w,height:h,data:d}=image,n=w*h,corner=[0,w-1,(h-1)*w,n-1];
  const matte=corner.slice(0,1).map(i=>Array.from(d.slice(i*4,i*4+3)))[0];
  if(!corner.every(i=>d[i*4+3]>=245&&rgbDistance(d.subarray(i*4,i*4+3),matte)<18))return null;
  const mask=new Uint8Array(n);let background=0,foreground=0;
  for(let i=0;i<n;i++){const p=i*4;if(d[p+3]<245)return null;if(rgbDistance(d.subarray(p,p+3),matte)>25){mask[i]=1;foreground++;}else background++;}
  if(background<n*.15||foreground<64)return null;
  const result=fitField(image,mask);
  return result?{...result,background:hex(matte)}:null;
}
export function gradientMarkup(g,id='chomp-gradient'){
  const radial=g.type==='radial',tag=radial?'radialGradient':'linearGradient',keys=radial?['cx','cy','r']:['x1','y1','x2','y2'];
  return '<'+tag+' id="'+id+'" gradientUnits="userSpaceOnUse" '+keys.map(k=>k+'="'+g[k]+'"').join(' ')+'>'+g.stops.map(s=>'<stop offset="'+s.offset+'" stop-color="'+s.color+'"/>').join('')+'</'+tag+'>';
}

// Separate independent paint regions when a single field cannot explain the
// artwork. The non-gradient remainder still goes through the solid tracer.
export function gradientRegions(image){
  const {width:w,height:h,data:d}=image,n=w*h;
  if(n<128)return null;
  let transparent=0;for(let i=3;i<d.length;i+=4)if(d[i]<16)transparent++;
  let matte=null;
  if(transparent<n*.005){
    const corners=[0,w-1,(h-1)*w,n-1],seed=Array.from(d.slice(0,3));
    if(!corners.every(i=>d[i*4+3]>=245&&rgbDistance(d.subarray(i*4,i*4+3),seed)<18))return null;
    matte=seed;
  }
  const labels=new Uint32Array(n),queue=new Int32Array(n),components=[];
  const foreground=i=>d[i*4+3]>16&&(!matte||rgbDistance(d.subarray(i*4,i*4+3),matte)>25);
  let id=0;
  for(let first=0;first<n;first++){
    if(labels[first]||!foreground(first))continue;
    id++;let head=0,tail=1;queue[0]=first;labels[first]=id;
    while(head<tail){
      const i=queue[head++],x=i%w;
      for(const j of [x?i-1:-1,x+1<w?i+1:-1,i>=w?i-w:-1,i+w<n?i+w:-1]){
        if(j>=0&&!labels[j]&&foreground(j)){labels[j]=id;queue[tail++]=j;}
      }
    }
    if(tail>=Math.max(64,Math.ceil(n/1000)))components.push({id,size:tail});
  }
  if(!components.length)return null;
  // Bound work and memory for photographs and very fragmented artwork.
  const selected=components.sort((a,b)=>b.size-a.size).slice(0,Math.max(2,Math.min(8,Math.floor(6_000_000/n))));
  const layers=[],remainder=new Uint8ClampedArray(d);
  for(const part of selected){
    const mask=new Uint8Array(n);
    for(let i=0;i<n;i++)if(labels[i]===part.id)mask[i]=1;
    const fitted=fitField(image,mask);
    if(!fitted)continue;
    layers.push(fitted);
    for(let i=0;i<n;i++)if(mask[i]){
      const p=i*4;
      if(matte)remainder.set([...matte,255],p);else remainder[p+3]=0;
    }
  }
  return layers.length?{layers,remainder:{width:w,height:h,data:remainder}}:null;
}
