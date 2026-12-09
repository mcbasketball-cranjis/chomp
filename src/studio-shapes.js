// Geometry is shared by the canvas, shape picker, project validation and SVG export.
export const shapeNames={rect:'Rectangle',roundRect:'Rounded rectangle',ellipse:'Ellipse',line:'Line',arrow:'Arrow',triangle:'Triangle',polygon:'Polygon',star:'Star',bubble:'Speech bubble',heart:'Heart'};
export const shapeKinds=Object.keys(shapeNames);
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const num=n=>Number(n.toFixed(6));
const polygonPath=points=>points.map(([x,y],i)=>(i?'L':'M')+num(x)+' '+num(y)).join(' ')+' Z';
function radialPoints(n,inner=1){
 return Array.from({length:inner===1?n:n*2},(_,i)=>{const a=-Math.PI/2+i*2*Math.PI/(inner===1?n:n*2),r=inner===1||i%2===0?1:inner;return [Math.cos(a)*r,Math.sin(a)*r];});
}
function bounds(points){const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);return [Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)];}
function normalized(points,w,h){const [x,y,X,Y]=bounds(points);return polygonPath(points.map(p=>[(p[0]-x)*w/(X-x),(p[1]-y)*h/(Y-y)]));}
export function shapeRatio(kind,options={}){
 if(!['triangle','polygon','star'].includes(kind))return 1;
 const p=radialPoints(kind==='triangle'?3:kind==='polygon'?clamp(Math.round(options.sides||6),3,12):clamp(Math.round(options.points||5),3,12),kind==='star'?clamp(options.inner??.5,.15,.9):1);
 const [x,y,X,Y]=bounds(p);return (X-x)/(Y-y);
}
export function isLinearShape(kind){return kind==='line'||kind==='arrow';}
export function shapeGeometry(kind,w,h,options={}){
 const X=n=>num(w*n),Y=n=>num(h*n),p=(x,y)=>X(x)+' '+Y(y);
 if(kind==='triangle'||kind==='polygon'||kind==='star')return normalized(radialPoints(kind==='triangle'?3:kind==='polygon'?clamp(Math.round(options.sides||6),3,12):clamp(Math.round(options.points||5),3,12),kind==='star'?clamp(options.inner??.5,.15,.9):1),w,h);
 if(kind==='line')return 'M '+p(0,.5)+' L '+p(1,.5);
 if(kind==='arrow'){
  const head=Math.min(.48,h*.65/Math.max(w,1));
  if(options.arrow==='open')return 'M '+p(0,.5)+' L '+p(1,.5)+' M '+p(1-head,.04)+' L '+p(1,.5)+' L '+p(1-head,.96);
  if(options.arrow==='double')return polygonPath([[0,h/2],[head*w,0],[head*w,h*.32],[(1-head)*w,h*.32],[(1-head)*w,0],[w,h/2],[(1-head)*w,h],[(1-head)*w,h*.68],[head*w,h*.68],[head*w,h]]);
  return polygonPath([[0,h*.32],[(1-head)*w,h*.32],[(1-head)*w,0],[w,h/2],[(1-head)*w,h],[(1-head)*w,h*.68],[0,h*.68]]);
 }
 if(kind==='bubble')return 'M '+p(.12,0)+' L '+p(.88,0)+' Q '+p(1,0)+' '+p(1,.12)+' L '+p(1,.66)+' Q '+p(1,.78)+' '+p(.88,.78)+' L '+p(.42,.78)+' L '+p(.18,1)+' L '+p(.23,.78)+' L '+p(.12,.78)+' Q '+p(0,.78)+' '+p(0,.66)+' L '+p(0,.12)+' Q '+p(0,0)+' '+p(.12,0)+' Z';
 if(kind==='heart')return 'M '+p(.5,1)+' C '+p(.35,.85)+' '+p(0,.58)+' '+p(0,.29)+' C '+p(0,-.02)+' '+p(.36,-.08)+' '+p(.5,.2)+' C '+p(.64,-.08)+' '+p(1,-.02)+' '+p(1,.29)+' C '+p(1,.58)+' '+p(.65,.85)+' '+p(.5,1)+' Z';
 if(kind==='ellipse')return 'M '+p(.5,0)+' A '+X(.5)+' '+Y(.5)+' 0 1 1 '+p(.5,1)+' A '+X(.5)+' '+Y(.5)+' 0 1 1 '+p(.5,0)+' Z';
 if(kind==='roundRect'){const r=Math.min(options.radius??12,w/2,h/2);return 'M '+num(r)+' 0 H '+num(w-r)+' Q '+w+' 0 '+w+' '+num(r)+' V '+num(h-r)+' Q '+w+' '+h+' '+num(w-r)+' '+h+' H '+num(r)+' Q 0 '+h+' 0 '+num(h-r)+' V '+num(r)+' Q 0 0 '+num(r)+' 0 Z';}
 return polygonPath([[0,0],[w,0],[w,h],[0,h]]);
}
export function shapeDrag(kind,x0,y0,x,y,{shift=false,alt=false,options={},click=false,defaultSize=120}={}){
 let dx=x-x0,dy=y-y0;
 if(isLinearShape(kind)){
  if(click){dx=defaultSize;dy=0;}
  let angle=Math.atan2(dy,dx);if(shift)angle=Math.round(angle/(Math.PI/4))*Math.PI/4;
  let length=clamp(Math.hypot(dx,dy),1,8192/(alt?2:1)),w=length*(alt?2:1),h=kind==='line'?Math.max(8,options.strokeWidth||3):Math.max(18,options.strokeWidth*3||18);
  const cx=x0+(alt?0:Math.cos(angle)*length/2),cy=y0+(alt?0:Math.sin(angle)*length/2);
  return {x:cx-w/2,y:cy-h/2,w,h,rotation:angle*180/Math.PI};
 }
 const ratio=shapeRatio(kind,options);
 if(click){dx=defaultSize;dy=defaultSize/ratio;}
 if(shift){const w=Math.max(Math.abs(dx),Math.abs(dy)*ratio);dx=Math.sign(dx||1)*w;dy=Math.sign(dy||1)*w/ratio;}
 const max=8192/(alt?2:1),w=clamp(Math.abs(dx),1,max)*(alt?2:1),h=clamp(Math.abs(dy),1,max)*(alt?2:1);
 return {x:alt?x0-w/2:x0+(dx<0?-w:0),y:alt?y0-h/2:y0+(dy<0?-h:0),w,h,rotation:0};
}
export function shapeIcon(kind){return '<path d="'+shapeGeometry(kind,16,16,{radius:4,arrow:'filled'})+'" transform="translate(4 4)" '+(isLinearShape(kind)&&kind==='line'?'stroke-width="2"':'')+'/>';}
export function isOpenShape(l){return l.shapeKind==='line'||(l.shapeKind==='arrow'&&l.arrow==='open');}
