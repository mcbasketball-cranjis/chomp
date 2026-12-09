import {effectSurfaceSize} from './studio-effect-bounds.js';
import {layerGradient} from './studio-gradient.js';
import {shapeGeometry,isOpenShape} from './studio-shapes.js';
import {strokeDash} from './studio-curve.js';
import {textFont,textPosition,textLines,lineHeight,paintRich} from './studio-text.js';
import {paintTrack} from './studio-text-track.js';
import {strokePath} from './studio-brush.js';
import {dilateAlpha,colorMask} from './studio-layer-style.js';
import {hasAdvanced,adjustPixels} from './studio-adjustments.js';
import {applyColorTools,applyEffects} from './studio-color-tools.js';
import {applyWarp} from './studio-warp.js';
import {applyLiquify} from './studio-liquify.js';
export function createStudioRenderer({canvas,getImage,getPreview=()=>null,isHidden=()=>false}){
 const ctx=canvas.getContext('2d'),layerCanvas=document.createElement('canvas'),maskCanvas=document.createElement('canvas'),clipBase=document.createElement('canvas'),clipLayer=document.createElement('canvas');
  function transform(l,c=ctx){c.translate(l.x+l.w/2,l.y+l.h/2);c.rotate((l.rotation||0)*Math.PI/180);c.scale(l.flipX?-1:1,l.flipY?-1:1);c.translate(-l.w/2,-l.h/2);}
  const adjustmentCache=new WeakMap();
  function adjustedImage(l,im){const state=getPreview(l),preview=state?.canvas,source=preview||im;if(!source)return null;const effects=l.effects?.some(e=>e.enabled&&e.amount),advanced=hasAdvanced(l.adjust)||l.curves||l.selective?.length||l.warp||l.liquify;if(!effects&&!advanced&&!preview)return {canvas:im,pad:0,w:im.width,h:im.height};const requestedScale=preview?preview.width/im.width:state?Math.min(1,(state.edge||1024)/Math.max(im.width,im.height)):1,size=effectSurfaceSize(im.width,im.height,l.effects,requestedScale),{w,h,pad,width,height,scale}=size,key=JSON.stringify([l.adjust,l.curves,l.selective,l.effects,l.warp,l.liquify,scale]);const cached=adjustmentCache.get(l);if(!preview&&cached?.im===im&&cached.key===key)return cached.surface;
    const c=document.createElement('canvas');c.width=w;c.height=h;const cx=c.getContext('2d',{willReadFrequently:true});cx.drawImage(source,0,0,w,h);
    if(!preview&&advanced){const data=cx.getImageData(0,0,w,h);adjustPixels(data.data,l.adjust||{});applyColorTools(data.data,l.curves,l.selective);if(l.warp)applyWarp(data.data,w,h,l.warp);if(l.liquify)applyLiquify(data.data,w,h,l.liquify);cx.putImageData(data,0,0);}
    let result=c;if(effects){if(pad){result=document.createElement('canvas');result.width=width;result.height=height;result.getContext('2d',{willReadFrequently:true}).drawImage(c,pad,pad);}const ec=result.getContext('2d',{willReadFrequently:true}),data=ec.getImageData(0,0,width,height);applyEffects(data.data,width,height,l.effects,scale,{x:pad,y:pad,w,h});ec.putImageData(data,0,0);}
    const surface={canvas:result,pad,w,h};if(!preview)adjustmentCache.set(l,{im,key,surface});return surface;}
  function paintContent(l,ctx){
    ctx.save();transform(l,ctx);ctx.fillStyle=l.gradient?layerGradient(ctx,l):l.color||'#000';ctx.strokeStyle=l.stroke||'#000';ctx.lineWidth=l.strokeWidth||0;
    if(l.type==='image'){const im=getImage(l),a=l.adjust||{};ctx.filter='brightness('+(a.brightness??100)+'%) contrast('+(a.contrast??100)+'%) saturate('+(a.saturation??100)+'%) blur('+(a.blur??0)+'px) sepia('+(a.sepia??0)+'%)';if(im){const surface=adjustedImage(l,im),sx=l.w/surface.w,sy=l.h/surface.h;ctx.drawImage(surface.canvas,-surface.pad*sx,-surface.pad*sy,surface.canvas.width*sx,surface.canvas.height*sy);}}
    if(l.type==='rect'||l.type==='ellipse'){ctx.beginPath();if(l.type==='rect')ctx.roundRect(0,0,l.w,l.h,Math.min(l.radius||0,l.w/2,l.h/2));else ctx.ellipse(l.w/2,l.h/2,l.w/2,l.h/2,0,0,Math.PI*2);if(!l.noFill)ctx.fill();if(l.strokeWidth)ctx.stroke();}
    if(l.type==='shape'){const shape=new Path2D(shapeGeometry(l.shapeKind,l.w,l.h,{...l,points:l.pointsCount}));ctx.lineJoin='round';ctx.lineCap='round';if(!l.noFill&&!isOpenShape(l))ctx.fill(shape);if(l.strokeWidth||isOpenShape(l)){ctx.strokeStyle=isOpenShape(l)?(l.strokeWidth?l.stroke:l.color):l.stroke;ctx.lineWidth=l.strokeWidth||3;ctx.stroke(shape);}}
    if(l.type==='path'){ctx.scale(l.w/l.originalW,l.h/l.originalH);if(l.gradient)ctx.fillStyle=layerGradient(ctx,l);ctx.lineCap=l.lineCap||'butt';ctx.lineJoin='round';ctx.setLineDash((strokeDash[l.lineDash]||[]).map(n=>n*(l.strokeWidth||1)));const path=new Path2D(l.d);if(!l.noFill)ctx.fill(path,l.fillRule||'nonzero');if(l.strokeWidth)ctx.stroke(path);}
    if(l.type==='text'){ctx.font=textFont(l);if(l.textTrack)paintTrack(ctx,l);else if(l.runs||l.underline||l.strike)paintRich(ctx,l);else{ctx.textBaseline='top';const pos=textPosition(l);ctx.textAlign=pos.align;ctx.lineJoin='round';textLines(l).forEach((line,i)=>{if(l.strokeWidth){ctx.lineWidth=l.strokeWidth*2;ctx.strokeText(line,pos.x,i*lineHeight(l));}ctx.fillText(line,pos.x,i*lineHeight(l));});}}
    if(l.type==='brush'){ctx.scale(l.w/(l.originalW||l.w),l.h/(l.originalH||l.h));ctx.strokeStyle=l.color;ctx.lineWidth=l.size;strokePath(ctx,l.points,l.size,l.color,l.hardness??100,l.tip||'round');}
    ctx.restore();
  }
  const styleSource=document.createElement('canvas'),styleMask=document.createElement('canvas');
  const styleComposite=document.createElement('canvas');
  function paint(l,target=ctx,overrideBlend=null){const st=l.layerStyle;if(l.hidden||isHidden(l))return;if(!st||!st.outline&&!st.shadow){paintRaw(l,target,undefined,overrideBlend);return;}
    // A shadow can enter the document from an object just outside the canvas.
    // Include the complete support of the shadow/outline before final clipping.
    const pad=Math.ceil(Math.max(st.outline||0,st.shadow?3*st.shadowBlur+Math.max(Math.abs(st.shadowX),Math.abs(st.shadowY)):0))+2,region={x:-pad,y:-pad,w:canvas.width+2*pad,h:canvas.height+2*pad},w=region.w,h=region.h;
    for(const c of [styleSource,styleMask,styleComposite])if(c.width!==w||c.height!==h){c.width=w;c.height=h;}const sc=styleSource.getContext('2d',{willReadFrequently:true}),mc=styleMask.getContext('2d'),cc=styleComposite.getContext('2d');sc.clearRect(0,0,w,h);cc.clearRect(0,0,w,h);paintRaw(l,sc,1,'source-over',region);
    if(st.shadow){mc.clearRect(0,0,w,h);mc.drawImage(styleSource,0,0);mc.globalCompositeOperation='source-in';mc.fillStyle=st.shadowColor;mc.fillRect(0,0,w,h);mc.globalCompositeOperation='source-over';cc.save();cc.globalAlpha=st.shadow/100;cc.filter='blur('+st.shadowBlur+'px)';cc.drawImage(styleMask,st.shadowX,st.shadowY);cc.restore();}
    if(st.outline){const a=dilateAlpha(sc.getImageData(0,0,w,h).data,w,h,st.outline);mc.putImageData(new ImageData(colorMask(a,st.outlineColor),w,h),0,0);cc.drawImage(styleMask,0,0);}cc.drawImage(styleSource,0,0);target.save();target.globalAlpha=l.opacity;target.globalCompositeOperation=overrideBlend||l.blend||'source-over';target.drawImage(styleComposite,region.x,region.y);target.restore();}
  function paintRaw(l,target=ctx,opacityOverride,blendOverride,region={x:0,y:0,w:canvas.width,h:canvas.height}){
    if(l.hidden||isHidden(l))return;const ctx=target;ctx.save();ctx.globalAlpha=opacityOverride??l.opacity;ctx.globalCompositeOperation=blendOverride||l.blend||'source-over';
    if(!l.mask?.length){ctx.translate(-region.x,-region.y);paintContent(l,ctx);}
    else{
      const {w,h}=region;for(const c of [layerCanvas,maskCanvas]){if(c.width!==w||c.height!==h){c.width=w;c.height=h;}}
      const lc=layerCanvas.getContext('2d'),mc=maskCanvas.getContext('2d');
      lc.clearRect(0,0,w,h);lc.save();lc.translate(-region.x,-region.y);paintContent(l,lc);lc.restore();mc.clearRect(0,0,w,h);mc.fillStyle='#fff';mc.fillRect(0,0,w,h);mc.save();mc.translate(-region.x,-region.y);transform(l,mc);
      for(const s of l.mask){mc.save();mc.globalCompositeOperation=s.restore?'source-over':'destination-out';mc.globalAlpha=s.opacity??1;if(s.circular){strokePath(mc,s.points.map(([x,y])=>[x*l.w,y*l.h]),s.size*Math.max(l.w,l.h),'#fff',s.hardness??100,'round');}else{mc.scale(l.w,l.h);strokePath(mc,s.points,s.size,'#fff',100,'round');}mc.restore();}
      mc.restore();lc.save();lc.globalCompositeOperation='destination-in';lc.drawImage(maskCanvas,0,0);lc.restore();ctx.drawImage(layerCanvas,0,0);
    }ctx.restore();
  }

  function renderCompositionCore(layers){const w=canvas.width,h=canvas.height;ctx.clearRect(0,0,w,h);if(!layers.some(l=>l.clipToBelow)){layers.forEach(layer=>paint(layer));return;}for(const c of [clipBase,clipLayer])if(c.width!==w||c.height!==h){c.width=w;c.height=h;}const bc=clipBase.getContext('2d'),lc=clipLayer.getContext('2d');bc.clearRect(0,0,w,h);for(const l of layers){if(!l.clipToBelow){bc.clearRect(0,0,w,h);if(!l.hidden){paint(l,bc,'source-over');paint(l);}continue;}if(l.hidden)continue;lc.clearRect(0,0,w,h);paint(l,lc,'source-over');lc.globalCompositeOperation='destination-in';lc.drawImage(clipBase,0,0);lc.globalCompositeOperation='source-over';ctx.save();ctx.globalCompositeOperation=l.blend||'source-over';ctx.drawImage(clipLayer,0,0);ctx.restore();}}
 return {transform,adjustedImage,paint,paintRaw,renderComposition:renderCompositionCore,invalidate:l=>adjustmentCache.delete(l)};
}
