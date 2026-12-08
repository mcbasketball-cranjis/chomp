const fmt=n=>Number(n.toFixed(4));
const point=p=>p.map(fmt).join(' ');
export const strokeDash={solid:[],dash:[4,3],dot:[1,2],dashdot:[4,2,1,2]};
export function initialCurve(a,b,constrain=false,center=false){let dx=b[0]-a[0],dy=b[1]-a[1];if(constrain){const angle=Math.round(Math.atan2(dy,dx)/(Math.PI/4))*Math.PI/4,len=Math.hypot(dx,dy);dx=Math.cos(angle)*len;dy=Math.sin(angle)*len;}const start=center?[a[0]-dx,a[1]-dy]:a,end=[a[0]+dx,a[1]+dy];return [0,1/3,2/3,1].map(t=>[start[0]+(end[0]-start[0])*t,start[1]+(end[1]-start[1])*t]);}
export function curvePath(p,mode){if(mode==='straight')return 'M '+point(p[0])+' L '+point(p[3]);if(mode==='bezier')return 'M '+point(p[0])+' C '+p.slice(1).map(point).join(' ');let d='M '+point(p[0]);for(let i=0;i<3;i++){const a=p[Math.max(0,i-1)],b=p[i],c=p[i+1],e=p[Math.min(3,i+2)],u=b.map((v,k)=>v+(c[k]-a[k])/6),v=c.map((x,k)=>x-(e[k]-b[k])/6);d+=' C '+[u,v,c].map(point).join(' ');}return d;}
export function moveCurve(p,dx,dy){return p.map(([x,y])=>[x+dx,y+dy]);}
export function rotateCurve(p,center,delta){const c=Math.cos(delta),s=Math.sin(delta);return p.map(([x,y])=>[center[0]+(x-center[0])*c-(y-center[1])*s,center[1]+(x-center[0])*s+(y-center[1])*c]);}
export const curveCenter=p=>[(p[0][0]+p[3][0])/2,(p[0][1]+p[3][1])/2];
export function moveNub(p,i,target,shift=false){const q=p.map(a=>[...a]);if(shift&&(i===0||i===3)){const a=q[3-i],dx=target[0]-a[0],dy=target[1]-a[1],t=Math.round(Math.atan2(dy,dx)/(Math.PI/4))*Math.PI/4,d=Math.hypot(dx,dy);target=[a[0]+Math.cos(t)*d,a[1]+Math.sin(t)*d];}q[i]=target;return q;}
