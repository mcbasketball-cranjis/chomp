// Pure geometry shared by the viewport and direct manipulation.
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const radians=l=>(l.rotation||0)*Math.PI/180;
const rotate=(x,y,a)=>[x*Math.cos(a)-y*Math.sin(a),x*Math.sin(a)+y*Math.cos(a)];
export function layerHandles(l,scale=1){
 const a=radians(l),cx=l.x+l.w/2,cy=l.y+l.h/2;
 const handles=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([sx,sy])=>{const [x,y]=rotate(sx*l.w/2,sy*l.h/2,a);return {kind:'resize',sx,sy,x:cx+x,y:cy+y};});
 if(l.type==='text'&&!l.textTrack)for(const sx of [-1,1]){const [x,y]=rotate(sx*l.w/2,0,a);handles.push({kind:'text-width',sx,sy:0,x:cx+x,y:cy+y});}
 const [x,y]=rotate(0,-l.h/2-24/scale,a);handles.push({kind:'rotate',x:cx+x,y:cy+y});
 return handles;
}
export function resizeLayer(l,sx,sy,x,y,keepAspect=false,fromCenter=false){
 const a=radians(l),cx=l.x+l.w/2,cy=l.y+l.h/2;
 const [ax,ay]=rotate(-sx*l.w/2,-sy*l.h/2,a),anchor=fromCenter?[cx,cy]:[cx+ax,cy+ay];
 const [dx,dy]=rotate(x-anchor[0],y-anchor[1],-a);
 let w=clamp(dx*sx*(fromCenter?2:1),1,8192),h=clamp(dy*sy*(fromCenter?2:1),1,8192);
 if(keepAspect){const scale=clamp(Math.max(w/l.w,h/l.h),Math.max(1/l.w,1/l.h),Math.min(8192/l.w,8192/l.h));w=l.w*scale;h=l.h*scale;}
 const [mx,my]=rotate(sx*w/2,sy*h/2,a);
 return {x:clamp(anchor[0]+(fromCenter?0:mx)-w/2,-32768,32768),y:clamp(anchor[1]+(fromCenter?0:my)-h/2,-32768,32768),w,h};
}
export function rotateLayer(l,x,y,startX,startY,snap=false){
 const cx=l.x+l.w/2,cy=l.y+l.h/2;
 const delta=(Math.atan2(y-cy,x-cx)-Math.atan2(startY-cy,startX-cx))*180/Math.PI;
 const angle=((l.rotation||0)+delta+540)%360-180;
 return snap?Math.round(angle/15)*15:Math.round(angle*10)/10;
}
export function moveLayer(l,dx,dy,canvasWidth,canvasHeight,tolerance=0,referenceGuides=[],pixelSnap=false){
 let x=l.x+dx,y=l.y+dy;const guides=[];
 if(tolerance>0){
  const snap=(v,size,total,axis)=>{const offsets=[0,size/2,size],targets=[0,total/2,total,...referenceGuides.filter(g=>g.axis===axis).map(g=>g.value)];if(pixelSnap)for(const offset of offsets)targets.push(Math.round(v+offset));let best=null;for(const target of targets)for(const offset of offsets){const distance=target-(v+offset);if(Math.abs(distance)<=tolerance&&(!best||Math.abs(distance)<Math.abs(best.distance)))best={distance,target};}if(best){guides.push({axis,value:best.target});return v+best.distance;}return v;};
  const a=radians(l),w=Math.abs(Math.cos(a))*l.w+Math.abs(Math.sin(a))*l.h,h=Math.abs(Math.sin(a))*l.w+Math.abs(Math.cos(a))*l.h,ox=(l.w-w)/2,oy=(l.h-h)/2;
  x=snap(x+ox,w,canvasWidth,'x')-ox;y=snap(y+oy,h,canvasHeight,'y')-oy;
 }
 return {x:clamp(x,-32768,32768),y:clamp(y,-32768,32768),guides};
}
