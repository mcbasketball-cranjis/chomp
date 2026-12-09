import {compileSurface} from './studio-warp.js';
import {samplePremultiplied} from './studio-filter-effects.js';
export const FIELD_SIZE=49;
export const brushKinds=['push','expand','contract','twirl','restore','freeze','thaw'];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function identityLiquify(){return {size:FIELD_SIZE,points:Array.from({length:FIELD_SIZE**2},(_,i)=>[i%FIELD_SIZE/(FIELD_SIZE-1),Math.floor(i/FIELD_SIZE)/(FIELD_SIZE-1)])};}
export function validLiquify(f){return !!f&&f.size===FIELD_SIZE&&Array.isArray(f.points)&&f.points.length===FIELD_SIZE**2&&f.points.every(p=>Array.isArray(p)&&p.length===2&&p.every(v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1))&&(f.frozen===undefined||Array.isArray(f.frozen)&&f.frozen.length===FIELD_SIZE**2&&f.frozen.every(v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1));}
function fieldSample(points,x,y){const n=FIELD_SIZE-1,xx=clamp(x,0,1)*n,yy=clamp(y,0,1)*n,i=Math.min(n-1,Math.floor(xx)),j=Math.min(n-1,Math.floor(yy)),u=xx-i,v=yy-j,a=points[j*FIELD_SIZE+i],b=points[j*FIELD_SIZE+i+1],c=points[(j+1)*FIELD_SIZE+i],d=points[(j+1)*FIELD_SIZE+i+1];return [0,1].map(k=>(a[k]*(1-u)+b[k]*u)*(1-v)+(c[k]*(1-u)+d[k]*u)*v);}
export function brushLiquify(field,options){return validLiquify(field)?dab(field,options):field;}
function dab(field,{kind,x,y,dx=0,dy=0,radius=.15,strength=.4,aspect=1}){if(!brushKinds.includes(kind)||![x,y,dx,dy,radius,strength,aspect].every(Number.isFinite)||radius<=0||aspect<=0||strength<=0)return field;const n=FIELD_SIZE-1,rx=radius/Math.max(1,aspect),ry=radius*Math.min(1,aspect),points=field.points.slice(),frozen=field.frozen?.slice()||Array(FIELD_SIZE**2).fill(0),a=clamp(strength,0,1);for(let j=Math.max(1,Math.ceil((y-ry)*n));j<=Math.min(n-1,Math.floor((y+ry)*n));j++)for(let i=Math.max(1,Math.ceil((x-rx)*n));i<=Math.min(n-1,Math.floor((x+rx)*n));i++){const u=i/n,v=j/n,nx=(u-x)/rx,ny=(v-y)/ry,r=Math.hypot(nx,ny);if(r>=1)continue;const base=(1-r*r)**2*a,index=j*FIELD_SIZE+i,p=field.points[index];if(kind==='freeze'||kind==='thaw'){frozen[index]=clamp(frozen[index]+(kind==='freeze'?base:-base),0,1);continue;}const weight=base*(1-frozen[index]);if(weight<=0)continue;if(kind==='restore'){points[index]=[p[0]+(u-p[0])*weight,p[1]+(v-p[1])*weight];continue;}let sx=u,sy=v;if(kind==='push'){sx-=clamp(dx,-rx*.5,rx*.5)*weight;sy-=clamp(dy,-ry*.5,ry*.5)*weight;}else if(kind==='expand'||kind==='contract'){const z=1+(kind==='expand'?-1:1)*weight*.15;sx=x+(u-x)*z;sy=y+(v-y)*z;}else if(kind==='twirl'){const t=-weight*.22;sx=x+(nx*Math.cos(t)-ny*Math.sin(t))*rx;sy=y+(nx*Math.sin(t)+ny*Math.cos(t))*ry;}points[index]=fieldSample(field.points,sx,sy).map(v=>clamp(v,0,1));}return {size:FIELD_SIZE,points,...(frozen.some(v=>v>0)?{frozen}:{})};}
// Resample a drag in layer space, not by pointer event frequency. Validate the
// persisted field once per segment; every generated dab is already bounded.
export function brushLiquifySegment(field,from,to,options){
 if(!validLiquify(field)||!Array.isArray(from)||!Array.isArray(to)||from.length!==2||to.length!==2||![...from,...to,options.radius,options.aspect].every(Number.isFinite)||options.radius<=0||options.aspect<=0)return field;
 const ax=Math.max(1,options.aspect),ay=1/Math.min(1,options.aspect),dx=to[0]-from[0],dy=to[1]-from[1],distance=Math.hypot(dx*ax,dy*ay);
 if(distance<1e-8)return field;
 const n=Math.min(96,Math.max(1,Math.ceil(distance/(options.radius*.22))));
 for(let i=1;i<=n;i++){const t=(i-.5)/n,x=from[0]+dx*t,y=from[1]+dy*t;if(x<0||x>1||y<0||y>1)continue;
  // Push integrates displacement. Other brushes integrate travelled distance.
  const strength=options.kind==='push'?options.strength:options.strength*Math.min(1,distance/n/(options.radius*.22));
  field=dab(field,{...options,x,y,dx:dx/n,dy:dy/n,strength});
 }return field;
}
export function applyLiquify(data,w,h,field){
 if(!validLiquify(field))return data;const n=FIELD_SIZE-1;
 if(field.points.every((p,i)=>p[0]===i%FIELD_SIZE/n&&p[1]===Math.floor(i/FIELD_SIZE)/n))return data;
 const src=new Uint8ClampedArray(data),surface=compileSurface(field.points,FIELD_SIZE),xs=new Int16Array(w),us=new Float64Array(w),row=new Float64Array(n*8);
 for(let x=0;x<w;x++){const t=(x+.5)/w*n;xs[x]=Math.min(n-1,Math.floor(t));us[x]=t-xs[x];}
 // Catmull-Rom remains identical to the final renderer; avoid evaluating unused
 // Jacobians and collapse the vertical polynomial once per cell per scanline.
 for(let y=0;y<h;y++){const t=(y+.5)/h*n,j=Math.min(n-1,Math.floor(t)),v=t-j;
  for(let i=0;i<n;i++){const c=surface.patches[j*n+i];for(let k=0;k<2;k++)for(let a=0;a<4;a++){const p=k*16+a;row[i*8+k*4+a]=((c[p+12]*v+c[p+8])*v+c[p+4])*v+c[p];}}
  for(let x=0;x<w;x++){const i=xs[x]*8,u=us[x],sx=((row[i+3]*u+row[i+2])*u+row[i+1])*u+row[i],sy=((row[i+7]*u+row[i+6])*u+row[i+5])*u+row[i+4];samplePremultiplied(src,w,h,clamp(sx,0,1)*w-.5,clamp(sy,0,1)*h-.5,data,(y*w+x)*4);}
 }return data;
}
