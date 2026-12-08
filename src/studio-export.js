import {strokeDash} from './studio-curve.js';
import {gradientGeometry,validGradient} from './studio-gradient.js';
import {brushBlur,brushSvgPaths} from './studio-brush.js';
import {shapeGeometry,isOpenShape} from './studio-shapes.js';
import {trackPath,validTrack} from './studio-text-track.js';
import {textLines,lineHeight,textPosition,fontFamily} from './studio-text.js';
export const presets=[
  {id:'original',label:'Original size · PNG',format:'png'},
  {id:'web',label:'Web image · WebP',format:'webp',edge:1600,quality:.82},
  {id:'photo',label:'Photo · JPEG',format:'jpg',quality:.92},
  {id:'logo',label:'Transparent logo · PNG',format:'png',width:1024,height:1024},
  {id:'social',label:'Social post · 1080 × 1080',format:'png',width:1080,height:1080},
  {id:'story',label:'Story · 1080 × 1920',format:'jpg',width:1080,height:1920,quality:.92},
  {id:'thumb',label:'Video thumbnail · 1280 × 720',format:'jpg',width:1280,height:720,quality:.92},
  {id:'icon',label:'Windows app icon · ICO (7 sizes)',format:'ico'},
  {id:'favicon',label:'Website favicon · ICO (3 sizes)',format:'ico',sizes:[16,32,48]},
  {id:'vector',label:'Editable vector artwork · SVG',format:'svg'},
  {id:'custom',label:'Custom size and format',format:'png'}
];
export function exportDimensions(p,w,h){
  if(p.width&&p.height)return [p.width,p.height];
  const s=p.edge?Math.min(1,p.edge/Math.max(w,h)):1;return [Math.max(1,Math.round(w*s)),Math.max(1,Math.round(h*s))];
}
const xml=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
export function layerTransform(l){return 'translate('+l.x+' '+l.y+') translate('+l.w/2+' '+l.h/2+') rotate('+(l.rotation||0)+') scale('+(l.flipX?-1:1)+' '+(l.flipY?-1:1)+') translate('+(-l.w/2)+' '+(-l.h/2)+')';}
export function vectorSvg(layers,w,h){
  const body=[],defs=[];let clipBase=null,clipId=null;const blurAttr=(size,hardness,points)=>{const blur=brushBlur(size,hardness??100);if(!blur)return '';const id='chomp-brush-blur-'+defs.length;const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]),pad=size/2+blur*4;const x=Math.min(...xs)-pad,y=Math.min(...ys)-pad,w=Math.max(...xs)-x+pad,h=Math.max(...ys)-y+pad;defs.push('<filter id="'+id+'" filterUnits="userSpaceOnUse" x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'"><feGaussianBlur stdDeviation="'+blur+'"/></filter>');return ' filter="url(#'+id+')"';};
  for(const l of layers){if(l.hidden){if(!l.clipToBelow){clipBase=null;clipId=null;}continue;}if(l.type==='image')throw Error('SVG export supports shape, text and brush layers only. Choose PNG for photo or imported image layers.');
    let fill=l.noFill?'none':xml(l.color);const stroke=xml(l.stroke||'none'),sw=l.strokeWidth||0;let node;if(!l.noFill&&validGradient(l.gradient)){const g=l.gradient,id='chomp-gradient-'+defs.length,w=l.type==='path'?l.originalW:l.w,h=l.type==='path'?l.originalH:l.h,stops=g.stops.map(s=>'<stop offset="'+s.offset+'" stop-color="'+xml(s.color)+'"/>').join('');if(g.kind==='radial'){defs.push('<radialGradient id="'+id+'" gradientUnits="userSpaceOnUse" cx="'+w/2+'" cy="'+h/2+'" r="'+Math.hypot(w,h)/2+'">'+stops+'</radialGradient>');}else{const [x1,y1,x2,y2]=gradientGeometry(w,h,g.angle);defs.push('<linearGradient id="'+id+'" gradientUnits="userSpaceOnUse" x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'">'+stops+'</linearGradient>');}fill='url(#'+id+')';}
    if(l.type==='rect')node='<rect width="'+l.w+'" height="'+l.h+'" rx="'+Math.min(l.radius||0,l.w/2,l.h/2)+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+sw+'"/>';
    else if(l.type==='ellipse')node='<ellipse cx="'+l.w/2+'" cy="'+l.h/2+'" rx="'+l.w/2+'" ry="'+l.h/2+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+sw+'"/>';
    else if(l.type==='shape'){const open=isOpenShape(l);node='<path d="'+xml(shapeGeometry(l.shapeKind,l.w,l.h,{...l,points:l.pointsCount}))+'" fill="'+(open?'none':fill)+'" stroke="'+(open&&!sw?xml(l.color):stroke)+'" stroke-width="'+(open?sw||3:sw)+'" stroke-linecap="round" stroke-linejoin="round"/>';}
    else if(l.type==='path')node='<path transform="scale('+(l.w/l.originalW)+' '+(l.h/l.originalH)+')" d="'+xml(l.d)+'" fill="'+fill+'" fill-rule="'+xml(l.fillRule||'nonzero')+'" stroke="'+stroke+'" stroke-width="'+sw+'" stroke-linecap="'+xml(l.lineCap||'butt')+'" stroke-linejoin="round" stroke-dasharray="'+(strokeDash[l.lineDash]||[]).map(n=>n*sw).join(' ')+'"/>';
    else if(l.type==='text'){const style=' font-family="'+xml(fontFamily(l))+'" font-size="'+l.size+'" font-weight="'+(l.bold?'bold':'normal')+'" font-style="'+(l.italic?'italic':'normal')+'" fill="'+fill+'"'+(sw?' stroke="'+stroke+'" stroke-width="'+sw*2+'" stroke-linejoin="round" paint-order="stroke fill"':'');if(validTrack(l.textTrack)){const id='chomp-text-track-'+defs.length;defs.push('<path id="'+id+'" d="'+xml(trackPath(l))+'"/>');node='<text'+style+' text-anchor="middle" letter-spacing="'+l.textTrack.spacing+'"><textPath href="#'+id+'" startOffset="'+l.textTrack.offset+'%">'+xml(l.text.replace(/\r?\n/g,' '))+'</textPath></text>';}else{const pos=textPosition(l);node='<text x="'+pos.x+'" y="0" dominant-baseline="text-before-edge" text-anchor="'+pos.anchor+'"'+style+'>'+textLines(l).map((line,i)=>'<tspan x="'+pos.x+'" y="'+i*lineHeight(l)+'">'+xml(line)+'</tspan>').join('')+'</text>';}}
    else if(l.type==='brush'||l.type==='line'){const tip=l.tip==='square'?'square':'round';node='<polyline transform="scale('+(l.w/(l.originalW||l.w))+' '+(l.h/(l.originalH||l.h))+')" points="'+(l.type==='line'?'0,0 '+l.w+','+l.h:brushSvgPaths(l.points))+'" fill="none" stroke="'+fill+'" stroke-width="'+l.size+'" stroke-linecap="'+tip+'" stroke-linejoin="'+(tip==='square'?'bevel':'round')+'"'+blurAttr(l.size,l.hardness,l.type==='line'?[[0,0],[l.w,l.h]]:l.points)+'/>';}
    else continue;
    let mask='';if(l.mask?.length){const id='chomp-mask-'+defs.length;const strokes=l.mask.map(s=>{const pts=s.circular?s.points.map(([x,y])=>[x*l.w,y*l.h]):s.points;const size=s.circular?s.size*Math.max(l.w,l.h):s.size;return '<polyline '+(s.circular?'':'transform="scale('+l.w+' '+l.h+')" ')+'points="'+brushSvgPaths(pts)+'" fill="none" stroke="'+(s.restore?'white':'black')+'" opacity="'+(s.opacity??1)+'" stroke-width="'+size+'" stroke-linecap="round" stroke-linejoin="round"'+blurAttr(size,s.circular?s.hardness:100,pts)+'/>';}).join('');defs.push('<mask id="'+id+'" maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse" x="'+(-l.w)+'" y="'+(-l.h)+'" width="'+(3*l.w)+'" height="'+(3*l.h)+'"><rect x="'+(-l.w)+'" y="'+(-l.h)+'" width="'+(3*l.w)+'" height="'+(3*l.h)+'" fill="white"/>'+strokes+'</mask>');mask=' mask="url(#'+id+')"';}
    const blend=l.blend&&l.blend!=='source-over'?' style="mix-blend-mode:'+xml(l.blend)+'"':'';
    const markup='<g opacity="'+l.opacity+'" transform="'+layerTransform(l)+'"'+mask+blend+'>'+node+'</g>';if(l.clipToBelow){if(!clipBase)continue;if(!clipId){clipId='chomp-clip-'+defs.length;defs.push('<mask id="'+clipId+'" maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse" x="0" y="0" width="'+w+'" height="'+h+'" style="mask-type:alpha">'+clipBase+'</mask>');}body.push('<g mask="url(#'+clipId+')">'+markup+'</g>');}else{clipBase=markup;clipId=null;body.push(markup);}
  }return '<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'">'+ (defs.length?'<defs>'+defs.join('')+'</defs>':'')+body.join('')+'</svg>';
}
