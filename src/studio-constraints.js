// Canvas-space snapping and angle constraints, independent of zoom or layer rotation.
export function snapCanvasPoint(point,guides,width,height,tolerance=0,pixel=false){
 if(!(tolerance>0))return [...point];
 return point.map((v,i)=>{const axis=i?'y':'x',size=i?height:width,targets=[0,size/2,size,...guides.filter(g=>g.axis===axis).map(g=>g.value)];if(pixel)targets.push(Math.round(v));let best=tolerance,result=v;for(const t of targets){if(Math.abs(t-v)<=best){best=Math.abs(t-v);result=t;}}return result;});
}
export function anglePoint(anchor,target,step=Math.PI/4,angle=null){
 const dx=target[0]-anchor[0],dy=target[1]-anchor[1],a=angle??Math.round(Math.atan2(dy,dx)/step)*step,ux=Math.cos(a),uy=Math.sin(a),length=dx*ux+dy*uy;
 return [anchor[0]+ux*length,anchor[1]+uy*length].map(v=>Math.round(v*1e8)/1e8);
}
// Hold Shift to lock the first intentional stroke direction; release it to
// resume freehand. Use a new anchor each time Shift is pressed.
export function strokePoint(state,point,shift,threshold=1){
 const last=state.last||point;
 if(!shift){state.anchor=null;state.angle=null;state.last=[...point];return [...point];}
 if(!state.anchor){state.anchor=[...last];state.angle=null;}
 const dx=point[0]-state.anchor[0],dy=point[1]-state.anchor[1];
 if(state.angle===null&&Math.hypot(dx,dy)>=threshold)state.angle=Math.round(Math.atan2(dy,dx)/(Math.PI/4))*Math.PI/4;
 const next=state.angle===null?[...state.anchor]:anglePoint(state.anchor,point,Math.PI/4,state.angle);
 state.last=next;return next;
}
