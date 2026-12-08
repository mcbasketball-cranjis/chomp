// Native-resolution pixel operations. A null mask means unrestricted editing.
export const blendModes={ 'source-over':'Normal',darken:'Darken',multiply:'Multiply','color-burn':'Color burn',lighten:'Lighten',screen:'Screen','color-dodge':'Color dodge',overlay:'Overlay','soft-light':'Soft light','hard-light':'Hard light',difference:'Difference',exclusion:'Exclusion',hue:'Hue',saturation:'Saturation',color:'Color',luminosity:'Luminosity'};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function combineSelection(old,next,mode){if(!old||mode==='replace')return mode==='subtract'&&!old?new Uint8Array(next.length):next;const out=new Uint8Array(next.length);for(let i=0;i<out.length;i++)out[i]=mode==='add'?(old[i]||next[i]?1:0):(old[i]&&!next[i]?1:0);return out;}
export function regionMask(w,h,points,kind){
 const out=new Uint8Array(w*h);if(!points.length)return out;
 const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]),x0=clamp(Math.floor(Math.min(...xs)),0,w),x1=clamp(Math.ceil(Math.max(...xs)),0,w),y0=clamp(Math.floor(Math.min(...ys)),0,h),y1=clamp(Math.ceil(Math.max(...ys)),0,h);
 if(kind==='lasso'){if(points.length<3)return out;for(let y=y0;y<y1;y++){const intersections=[];for(let i=0,j=points.length-1;i<points.length;j=i++){const [ax,ay]=points[i],[bx,by]=points[j];if((ay>y+.5)!==(by>y+.5))intersections.push(ax+(y+.5-ay)*(bx-ax)/(by-ay));}intersections.sort((a,b)=>a-b);for(let i=0;i+1<intersections.length;i+=2){const a=clamp(Math.ceil(intersections[i]-.5),0,w),b=clamp(Math.ceil(intersections[i+1]-.5),0,w);out.fill(1,y*w+a,y*w+b);}}return out;}
 const cx=(x0+x1)/2,cy=(y0+y1)/2,rx=(x1-x0)/2,ry=(y1-y0)/2;
 if(!rx||!ry)return out;
 for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)if(kind!=='ellipse'||((x+.5-cx)/rx)**2+((y+.5-cy)/ry)**2<=1)out[y*w+x]=1;return out;
}
export function wandMask(data,w,h,x,y,tolerance=32,contiguous=true,allowed=null){
 const out=new Uint8Array(w*h);x=Math.floor(x);y=Math.floor(y);if(x<0||x>=w||y<0||y>=h)return out;
 const seed=y*w+x,offset=seed*4;if(allowed&&!allowed[seed])return out;
 const matches=i=>{if(allowed&&!allowed[i])return false;const o=i*4;if(Math.abs(data[o+3]-data[offset+3])>tolerance)return false;if(data[offset+3]===0&&data[o+3]===0)return true;return Math.max(Math.abs(data[o]-data[offset]),Math.abs(data[o+1]-data[offset+1]),Math.abs(data[o+2]-data[offset+2]))<=tolerance;};
 if(!contiguous){for(let i=0;i<out.length;i++)if(matches(i))out[i]=1;return out;}
 const queue=new Int32Array(w*h);let head=0,tail=0;const visit=i=>{if(!out[i]&&matches(i)){out[i]=1;queue[tail++]=i;}};visit(seed);
 while(head<tail){const i=queue[head++],col=i%w;if(col>0)visit(i-1);if(col+1<w)visit(i+1);if(i>=w)visit(i-w);if(i+w<out.length)visit(i+w);}return out;
}
export function fillPixels(data,mask,rgba){let changed=0;for(let i=0;i<data.length/4;i++)if(mask[i]){const o=i*4;if(data[o]!==rgba[0]||data[o+1]!==rgba[1]||data[o+2]!==rgba[2]||data[o+3]!==rgba[3]){data.set(rgba,o);changed++;}}return changed;}
// Interpolate fast pointer strokes so no holes are left between dabs.
function strokeDabs(points,step){const out=[];for(let i=0;i<points.length;i++){const a=points[i-1],b=points[i];if(!a){out.push(b);continue;}const n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/step));for(let k=1;k<=n;k++)out.push([a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n]);}return out;}
export function clonePixels(data,w,h,points,radius,opacity,source,selection=null,hardness=.65){
 if(!points.length||!source)return 0;radius=clamp(radius,1,128);const original=new Uint8ClampedArray(data),dx=source[0]-points[0][0],dy=source[1]-points[0][1],coverage=new Uint8Array(w*h);let changed=0;
 for(const [px,py] of strokeDabs(points,Math.max(1,radius*.35)))for(let y=Math.max(0,Math.ceil(py-radius));y<=Math.min(h-1,Math.floor(py+radius));y++)for(let x=Math.max(0,Math.ceil(px-radius));x<=Math.min(w-1,Math.floor(px+radius));x++){const i=y*w+x;if(selection&&!selection[i])continue;const d=Math.hypot(x-px,y-py)/radius;if(d>=1)continue;const a=opacity*(d<=hardness?1:(1-d)/Math.max(.001,1-hardness));if(Math.ceil(a*255)<=coverage[i])continue;const sx=Math.round(x+dx),sy=Math.round(y+dy);if(sx<0||sx>=w||sy<0||sy>=h)continue;coverage[i]=Math.ceil(a*255);const o=i*4,j=(sy*w+sx)*4;for(let k=0;k<4;k++){const v=Math.round(original[o+k]*(1-a)+original[j+k]*a);if(data[o+k]!==v){data[o+k]=v;changed++;}}}return changed;
}
// Patch matching: compare intact boundary samples, then transplant nearby texture with local tone correction.
export function healPixels(data,w,h,points,radius,strength=1,selection=null){
 const original=new Uint8ClampedArray(data);radius=Math.round(clamp(radius,2,128));let changed=0;const coverage=new Uint8Array(w*h),dabs=strokeDabs(points,Math.max(2,radius*.65));const ring=Array.from({length:24},(_,i)=>[Math.cos(i*Math.PI/12),Math.sin(i*Math.PI/12)]);const idx=(x,y)=>x>=0&&x<w&&y>=0&&y<h?(y*w+x)*4:-1;
 for(const [px,py] of dabs){const x0=Math.round(px),y0=Math.round(py);const boundary=ring.map(([u,v])=>[Math.round(u*radius*1.25),Math.round(v*radius*1.25)]).filter(([x,y])=>{const j=idx(x0+x,y0+y);return j>=0&&original[j+3]>31;});if(boundary.length<4)continue;
 let best=null,score=Infinity;for(const distance of [2.5,3.75,5.5])for(let a=0;a<12;a++){const sx=x0+Math.round(Math.cos(a*Math.PI/6)*radius*distance),sy=y0+Math.round(Math.sin(a*Math.PI/6)*radius*distance);if(sx-radius<0||sx+radius>=w||sy-radius<0||sy+radius>=h)continue;const diff=[0,0,0],sq=[0,0,0];let n=0;for(const [x,y] of boundary){const j=idx(sx+x,sy+y),i=idx(x0+x,y0+y);if(j<0||original[j+3]<32)continue;n++;for(let k=0;k<3;k++){const v=original[i+k]-original[j+k];diff[k]+=v;sq[k]+=v*v;}}if(n<boundary.length*.75)continue;const tone=diff.map(v=>v/n),cost=sq.reduce((z,v,k)=>z+v/n-.85*tone[k]*tone[k],0)+distance*2;if(cost<score){score=cost;best={sx,sy,tone};}}
 const avg=[0,0,0];for(const [x,y] of boundary){const i=idx(x0+x,y0+y);for(let k=0;k<3;k++)avg[k]+=original[i+k]/boundary.length;}
 for(let y=Math.max(0,y0-radius);y<=Math.min(h-1,y0+radius);y++)for(let x=Math.max(0,x0-radius);x<=Math.min(w-1,x0+radius);x++){const i=y*w+x,o=i*4;if(selection&&!selection[i]||!original[o+3])continue;const d=Math.hypot(x-px,y-py)/radius;if(d>=1)continue;const a=strength*(1-d*d)**2;if(Math.ceil(a*255)<=coverage[i])continue;coverage[i]=Math.ceil(a*255);const j=best?idx(best.sx+x-x0,best.sy+y-y0):-1;for(let k=0;k<3;k++){const sample=j>=0&&original[j+3]>31?clamp(original[j+k]+best.tone[k],0,255):avg[k],v=Math.round(original[o+k]*(1-a)+sample*a);if(data[o+k]!==v){data[o+k]=v;changed++;}}}
 }return changed;
}

export function dragTolerance(start,dx,dy){return Math.max(0,Math.min(255,Math.round(start+(dx-dy)*1.25)));}
export function selectionPreview(mask,w,h,outlineOnly=false){const out=new Uint8ClampedArray(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;if(!mask[i])continue;const border=x===0||x===w-1||y===0||y===h-1||!mask[i-1]||!mask[i+1]||!mask[i-w]||!mask[i+w];const p=i*4;if(border){const light=((x+y)>>2)%2===0;out[p]=out[p+1]=out[p+2]=light?255:10;out[p+3]=255;}else if(!outlineOnly){out[p]=0;out[p+1]=195;out[p+2]=255;out[p+3]=60;}}return out;}

// A swept circular eraser. Maximum coverage within each stroke makes opacity
// independent of pointer event frequency; separate strokes accumulate.
export function eraseSegment(data,original,coverage,w,h,a,b,radius,opacity=1,hardness=1,selection=null){
 const x0=Math.max(0,Math.floor(Math.min(a[0],b[0])-radius-1)),x1=Math.min(w-1,Math.ceil(Math.max(a[0],b[0])+radius+1)),y0=Math.max(0,Math.floor(Math.min(a[1],b[1])-radius-1)),y1=Math.min(h-1,Math.ceil(Math.max(a[1],b[1])+radius+1));
 const dx=b[0]-a[0],dy=b[1]-a[1],len=dx*dx+dy*dy,inner=Math.max(0,radius*Math.min(1,Math.max(0,hardness))-.5),outer=radius+.5;let changed=0;
 for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const i=y*w+x,k=i*4;if(selection&&!selection[i]||!original[k+3])continue;const px=x+.5-a[0],py=y+.5-a[1],t=len?Math.max(0,Math.min(1,(px*dx+py*dy)/len)):0,d=Math.hypot(px-t*dx,py-t*dy),v=Math.max(0,Math.min(1,(outer-d)/(outer-inner))),amount=Math.round(v*Math.max(0,Math.min(1,opacity))*255);if(amount<=coverage[i])continue;coverage[i]=amount;const alpha=Math.round(original[k+3]*(1-amount/255));if(alpha===data[k+3])continue;data[k+3]=alpha;if(!alpha)data.fill(0,k,k+3);changed++;}
 return {changed,x:x0,y:y0,width:Math.max(0,x1-x0+1),height:Math.max(0,y1-y0+1)};
}
