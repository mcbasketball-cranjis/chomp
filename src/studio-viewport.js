// Geometry only: all sizes are CSS pixels except the document dimensions.
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
export const MIN_ZOOM=.1,MAX_ZOOM=3200;
export function fitPercent(width,height,viewport,insets){return Math.min(Math.max(1,viewport.width-insets.left-insets.right)/width,Math.max(1,viewport.height-insets.top-insets.bottom)/height,4)*100;}
export function canvasGeometry(width,height,viewport,insets,percent){
 const scale=percent/100,w=Math.max(1,width*scale),h=Math.max(1,height*scale);
 // Ignore floating-point noise at integral pixel boundaries, but retain real scroll overflow.
 const pixelCeil=n=>Math.ceil(n-1e-7);
 const stageWidth=Math.max(viewport.width,pixelCeil(w+insets.left+insets.right)),stageHeight=Math.max(viewport.height,pixelCeil(h+insets.top+insets.bottom));
 const left=insets.left+Math.max(0,(stageWidth-insets.left-insets.right-w)/2),top=insets.top+Math.max(0,(stageHeight-insets.top-insets.bottom-h)/2);
 return {w,h,left,top,stageWidth,stageHeight,viewport:{...viewport},insets:{...insets}};
}
export function viewportCenter(g){return {x:(g.viewport.width+g.insets.left-g.insets.right)/2,y:(g.viewport.height+g.insets.top-g.insets.bottom)/2};}
export function zoomAnchor(g,scroll,x,y){return {fx:(scroll.left+x-g.left)/g.w,fy:(scroll.top+y-g.top)/g.h,x,y};}
export function scrollForAnchor(g,a){return {left:clamp(g.left+a.fx*g.w-a.x,0,Math.max(0,g.stageWidth-g.viewport.width)),top:clamp(g.top+a.fy*g.h-a.y,0,Math.max(0,g.stageHeight-g.viewport.height))};}
export function stepZoom(percent,direction){const levels=[.1,.25,.5,1,2,3,5,6.25,10,12.5,16.67,25,33.33,50,66.67,75,100,125,150,200,300,400,600,800,1200,1600,2400,3200];return direction>0?(levels.find(v=>v>percent+.005)??MAX_ZOOM):([...levels].reverse().find(v=>v<percent-.005)??MIN_ZOOM);}
