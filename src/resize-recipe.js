export function resizeGeometry(sw,sh,maxSize,recipe){
 if(!recipe||recipe.mode==='edge'){const scale=maxSize?Math.min(1,maxSize/Math.max(sw,sh)):1;const w=Math.max(1,Math.round(sw*scale)),h=Math.max(1,Math.round(sh*scale));return {w,h,x:0,y:0,dw:w,dh:h};}
 const {width:w,height:h,mode}=recipe;
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w>32768||h>32768||w*h>160000000||!['fit','pad','crop','stretch'].includes(mode))throw Error('Invalid target dimensions (160 megapixel limit).');
 if(mode==='stretch')return {w,h,x:0,y:0,dw:w,dh:h};
 const scale=(mode==='crop'?Math.max:Math.min)(w/sw,h/sh),dw=Math.max(1,Math.round(sw*scale)),dh=Math.max(1,Math.round(sh*scale));
 if(mode==='fit')return {w:dw,h:dh,x:0,y:0,dw,dh};
 return {w,h,x:Math.round((w-dw)/2),y:Math.round((h-dh)/2),dw,dh};
}
