// Bounded deterministic tracing segmentation, no external dependencies.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const lum=(r,g,b)=>.2126*r+.7152*g+.0722*b;
const rgbDistance=(a,b)=>.30*(a[0]-b[0])**2+.59*(a[1]-b[1])**2+.11*(a[2]-b[2])**2;
const alphaDistance=(a,b)=>rgbDistance(a,b)+.35*(a[3]-b[3])**2;
export function analyzeTrace(image){
 const {width:w,height:h,data:d}=image,n=w*h,step=Math.max(1,Math.floor(n/16000));let transparent=0,opaque=0,gray=0,count=0,edges=0,edgeSum=0;const bins=new Set();
 for(let i=0;i<n;i+=step){const p=i*4,a=d[p+3];count++;if(a<16){transparent++;continue;}if(a>239)opaque++;const r=d[p],g=d[p+1],b=d[p+2];if(Math.max(r,g,b)-Math.min(r,g,b)<22)gray++;bins.add((r>>5)*64+(g>>5)*8+(b>>5));if(i%w+1<w){const q=p+4;if(d[q+3]>16){edgeSum+=Math.abs(lum(r,g,b)-lum(d[q],d[q+1],d[q+2]));edges++;}}}
 return {transparent:transparent/count,opaque:opaque/count,gray:gray/Math.max(1,count-transparent),colors:bins.size,edgeVariation:edgeSum/Math.max(1,edges)};
}
export function lineArtLayer(image,thresholdOverride=null){
 const {width:w,height:h,data:d}=image,n=w*h,field=new Uint8Array(n),hist=new Float64Array(256),border=[];let total=0,sum=0,alphaCount=0,min=255,max=0;
 for(let i=0;i<n;i++){const p=i*4,a=d[p+3];if(a<8)continue;const v=Math.round(lum(d[p],d[p+1],d[p+2]));hist[v]+=a/255;total+=a/255;sum+=v*a/255;alphaCount++;min=Math.min(min,v);max=Math.max(max,v);const x=i%w,y=(i-x)/w;if(x===0||y===0||x===w-1||y===h-1)border.push(v);}
 if(!total)return {coverage:field,color:[0,0,0,255],threshold:127};
 let low=0,weighted=0,best=-1,threshold=127;for(let t=0;t<255;t++){low+=hist[t];weighted+=t*hist[t];if(!low||low===total)continue;const variance=low*(total-low)*(weighted/low-(sum-weighted)/(total-low))**2;if(variance>best){best=variance;threshold=t;}}
 // Otsu plateaus for two-color ink: choose midpoint between class means.
 let loN=0,loS=0;for(let t=0;t<=threshold;t++){loN+=hist[t];loS+=t*hist[t];}
 if(loN&&loN<total)threshold=Math.round((loS/loN+(sum-loS)/(total-loN))/2);
 if(Number.isFinite(thresholdOverride))threshold=clamp(thresholdOverride,0,255);
 border.sort((a,b)=>a-b);const matte=border.length?border[border.length>>1]:255,lightInk=matte<threshold,transparent=alphaCount/n<.9;
 let sr=0,sg=0,sb=0,weight=0;
 for(let i=0;i<n;i++){const p=i*4,a=d[p+3]/255,v=lum(d[p],d[p+1],d[p+2]);const coverage=transparent?a:lightInk?clamp(.5+(v-threshold)/Math.max(16,(max-min)*.7),0,1):clamp(.5+(threshold-v)/Math.max(16,(max-min)*.7),0,1);field[i]=Math.round(coverage*255);if(coverage>.8){sr+=d[p]*coverage;sg+=d[p+1]*coverage;sb+=d[p+2]*coverage;weight+=coverage;}}
 return {coverage:field,color:weight?[sr,sg,sb].map(v=>Math.round(v/weight)).concat(255):lightInk?[255,255,255,255]:[0,0,0,255],threshold};
}
export function quantizeArtwork(image,count,{photo=false,cleanup=50}={}){
 const {width:w,height:h,data:d}=image,n=w*h,indices=new Int16Array(n).fill(-1),hist=new Map();let peak=0;for(let i=3;i<d.length;i+=4)peak=Math.max(peak,d[i]);if(!peak)return {palette:[],indices};
 const alphaFloor=Math.max(8,peak*.12),stride=Math.max(1,Math.floor(n/64000));
 // Histogram sampling avoids a fixed-coordinate bias on thin periodic artwork.
 for(let i=0;i<n;i+=stride){const p=i*4,a=d[p+3];if(a<alphaFloor)continue;const key=((d[p]>>3)*32768+(d[p+1]>>3)*1024+(d[p+2]>>3)*32+(a>>3));let b=hist.get(key);if(!b){b=[0,0,0,0,0];hist.set(key,b);}for(let k=0;k<4;k++)b[k]+=d[p+k];b[4]++;}
 const bins=[...hist.values()].map(b=>({c:b.slice(0,4).map(v=>v/b[4]),n:b[4]}));if(!bins.length)return {palette:[],indices};
 const k=Math.min(count,bins.length),distance=alphaDistance;bins.sort((a,b)=>b.n-a.n);const palette=[bins[0].c.slice()],nearest=new Float64Array(bins.length).fill(Infinity);
 // Weighted farthest-point initialization then Lloyd refinement.
 while(palette.length<k){let best=-1,score=-1;const last=palette.at(-1);for(let i=0;i<bins.length;i++){nearest[i]=Math.min(nearest[i],distance(bins[i].c,last));const v=nearest[i]*Math.sqrt(bins[i].n);if(v>score){best=i;score=v;}}if(score<=0)break;palette.push(bins[best].c.slice());}
 const choose=color=>{let best=Infinity,index=0;for(let i=0;i<palette.length;i++){const v=distance(color,palette[i]);if(v<best){best=v;index=i;}}return index;};
 for(let iter=0;iter<5;iter++){const sums=palette.map(()=>[0,0,0,0,0]);for(const b of bins){const s=sums[choose(b.c)];for(let j=0;j<4;j++)s[j]+=b.c[j]*b.n;s[4]+=b.n;}for(let i=0;i<palette.length;i++)if(sums[i][4])palette[i]=sums[i].slice(0,4).map(v=>v/sums[i][4]);}
 const cache=new Map();for(let i=0;i<n;i++){const p=i*4,a=d[p+3];if(a<alphaFloor)continue;const key=((d[p]>>3)*32768+(d[p+1]>>3)*1024+(d[p+2]>>3)*32+(a>>3));let c=cache.get(key);if(c===undefined){c=choose([d[p],d[p+1],d[p+2],a]);cache.set(key,c);}indices[i]=c;}
 // Use spatial support, not just color distance. A rare pixel shade surrounded
 // by a coherent paint region is often JPEG noise, not an intentional object.
 // Preserve boundaries, holes, long thin marks and high-contrast details.
 if(cleanup>0){
   const prior=indices.slice(),limit=80+cleanup*7;
   const support=new Uint32Array(palette.length);
   for(const id of prior)if(id>=0)support[id]++;
   for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
     const i=y*w+x,c=prior[i];if(c<0)continue;
     const ns=[prior[i-1],prior[i+1],prior[i-w],prior[i+w],prior[i-w-1],prior[i-w+1],prior[i+w-1],prior[i+w+1]];
     if(ns.includes(-1)||ns.filter(v=>v===c).length>=2)continue;
     const votes=new Map();for(const v of ns)if(v!==c)votes.set(v,(votes.get(v)||0)+1);
     const [q,count]=[...votes].sort((a,b)=>b[1]-a[1]||a[0]-b[0])[0]||[-1,0];
     if(count<6||q<0)continue;
     const dist=distance(palette[c],palette[q]);
     const rare=support[c]<Math.max(3,n*.00015);
     if(dist<limit||(cleanup>=65&&rare&&count===8&&dist<limit*4))indices[i]=q;
   }
 }
 return {palette:palette.map(c=>c.map(v=>Math.round(v))),indices};
}

// Remove tiny, unsupported coverage islands without erasing the fractional
// pixels next to a real stroke. Work in place on a copy only when necessary.
export function cleanTraceCoverage(coverage,w,h,cleanup=50){
  if(cleanup<=0)return coverage;
  const n=w*h,minimum=cleanup>=85?3:cleanup>=35?2:1;
  if(minimum===1||n<256)return coverage;
  const seen=new Uint8Array(n),queue=new Int32Array(n),result=coverage.slice();
  for(let first=0;first<n;first++){
    if(seen[first]||coverage[first]<128)continue;
    let head=0,tail=1;queue[0]=first;seen[first]=1;
    let peak=0;
    while(head<tail){
      const i=queue[head++],x=i%w,y=(i-x)/w;peak=Math.max(peak,coverage[i]);
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
        if((!dx&&!dy)||x+dx<0||x+dx>=w||y+dy<0||y+dy>=h)continue;
        const j=i+dy*w+dx;if(!seen[j]&&coverage[j]>=128){seen[j]=1;queue[tail++]=j;}
      }
    }
    // Weak isolated fragments are artifacts; strong isolated dots survive by
    // default (periods, accents, fine decorative details).
    if(tail<minimum&&(peak<220||cleanup>=90))for(let k=0;k<tail;k++)result[queue[k]]=0;
  }
  return result;
}
