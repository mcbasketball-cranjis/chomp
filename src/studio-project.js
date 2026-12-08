import {validDocumentInfo} from './studio-new-document.js';
import {validGuides} from './studio-rulers.js';
import {parseVectorPath} from './vector-path.js';
import {shapeKinds} from './studio-shapes.js';
import {blendModes} from './studio-raster.js';
import {ranges} from './studio-adjustments.js';
import {validGradient} from './studio-gradient.js';
import {validFontName,validRuns,MAX_TEXT} from './studio-text.js';
import {validStyle} from './studio-layer-style.js';
import {validTrack} from './studio-text-track.js';
import {validLiquify} from './studio-liquify.js';
import {validWarp} from './studio-warp.js';
import {validCurves,validSelective,validEffects} from './studio-color-tools.js';
const MAX_BYTES=128*1024*1024;
const bounded=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const integer=(v,min,max)=>Number.isInteger(v)&&bounded(v,min,max);
const hex=v=>typeof v==='string'&&/^#[\da-f]{6}$/i.test(v);
const str=(v,max)=>typeof v==='string'&&v.length<=max;
const bool=v=>v===undefined||typeof v==='boolean';
const optional=(v,test)=>v===undefined||test(v);
const point=p=>Array.isArray(p)&&p.length===2&&p.every(v=>bounded(v,-32768,32768));
function fail(){throw Error('Invalid or unsupported Chomp Studio project.');}
export function validateProject(p){
  if(!p||p.format!=='chomp-studio'||p.version!==1||!integer(p.width,1,4096)||!integer(p.height,1,4096)||!Array.isArray(p.layers)||p.layers.length>200||!Array.isArray(p.assets)||p.assets.length>16)fail();
  if(!optional(p.referenceGuides,validGuides)||!optional(p.documentInfo,validDocumentInfo))fail();
  const assetIds=new Set();let pixels=0,encoded=0;
  for(const a of p.assets){
    if(!a||!integer(a.id,1,1e9)||assetIds.has(a.id)||!integer(a.width,1,16384)||!integer(a.height,1,16384)||a.width*a.height>16e6||typeof a.png!=='string'||!/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(a.png))fail();
    assetIds.add(a.id);pixels+=a.width*a.height;encoded+=a.png.length;if(pixels>48e6||encoded>MAX_BYTES)fail();
  }
  let totalPoints=0;
  for(const l of p.layers){
    if(!l||!['image','rect','ellipse','text','brush','path','shape'].includes(l.type)||!str(l.name,300)||!bounded(l.x,-32768,32768)||!bounded(l.y,-32768,32768)||!bounded(l.w,.001,32768)||!bounded(l.h,.001,32768)||!bounded(l.opacity,0,1)||!optional(l.rotation,v=>bounded(v,-36000,36000))||!bool(l.hidden)||!bool(l.locked)||!bool(l.flipX)||!bool(l.flipY)||!bool(l.noFill)||!optional(l.blend,v=>Object.hasOwn(blendModes,v)))fail();
    if(!optional(l.layerStyle,validStyle))fail();
    if(!bool(l.clipToBelow)||!optional(l.group,g=>!!g&&str(g.id,80)&&str(g.name,80)))fail();
    if(l.gradient!==undefined&&(!['rect','ellipse','shape','path','text'].includes(l.type)||!validGradient(l.gradient)))fail();
    if(l.type==='image'){
      if(!assetIds.has(l.image)||!optional(l.curves,validCurves)||!optional(l.selective,validSelective)||!optional(l.effects,validEffects)||!optional(l.warp,validWarp)||!optional(l.liquify,validLiquify))fail();
      if(l.adjust!==undefined){if(!l.adjust||typeof l.adjust!=='object'||Array.isArray(l.adjust))fail();for(const [k,v] of Object.entries(l.adjust))if(!Object.hasOwn(ranges,k)||!bounded(v,...ranges[k]))fail();}
    }else{
      if(!hex(l.color)||!optional(l.stroke,hex)||!optional(l.strokeWidth,v=>bounded(v,0,100))||!optional(l.radius,v=>bounded(v,0,2000)))fail();
      if(l.type==='shape'&&(!shapeKinds.includes(l.shapeKind)||!optional(l.sides,v=>integer(v,3,12))||!optional(l.pointsCount,v=>integer(v,3,12))||!optional(l.inner,v=>bounded(v,.15,.9))||!optional(l.arrow,v=>['filled','open','double'].includes(v))))fail();
      if(l.type==='text'&&(!str(l.text,MAX_TEXT)||!bounded(l.size,1,200)||!validFontName(l.font)||!optional(l.runs,r=>validRuns(r,l.text.length))||!bool(l.underline)||!bool(l.strike)||!optional(l.textTrack,validTrack)||!bool(l.textBox)||!optional(l.wrappedLines,a=>Array.isArray(a)&&a.length<=MAX_TEXT+1&&a.every(v=>str(v,MAX_TEXT))&&a.join('').length<=MAX_TEXT)||l.textBox&&!Array.isArray(l.wrappedLines)||!bool(l.bold)||!bool(l.italic)||!optional(l.textAlign,v=>['left','center','right'].includes(v))||!optional(l.lineSpacing,v=>bounded(v,.8,3))))fail();
      if(l.type==='brush'){if(!optional(l.hardness,v=>bounded(v,0,100))||!optional(l.smoothing,v=>bounded(v,0,90))||!optional(l.tip,v=>['round','square'].includes(v))||!Array.isArray(l.points)||!l.points.length||l.points.length>10000||!l.points.every(point)||!bounded(l.size,1,200)||!bounded(l.originalW,.001,32768)||!bounded(l.originalH,.001,32768))fail();totalPoints+=l.points.length;}
      if(l.type==='path'){if(!optional(l.lineCap,v=>['round','butt','square'].includes(v))||!optional(l.lineDash,v=>['solid','dash','dot','dashdot'].includes(v))||!str(l.d,500000)||!bounded(l.originalW,.001,32768)||!bounded(l.originalH,.001,32768)||!['evenodd','nonzero'].includes(l.fillRule||'nonzero'))fail();parseVectorPath(l.d);totalPoints+=l.d.length/8;}
    }
    if(l.mask!==undefined){if(!Array.isArray(l.mask)||l.mask.length>200)fail();for(const s of l.mask){if(!s||!bool(s.restore)||!bool(s.circular)||!optional(s.opacity,v=>bounded(v,0,1))||!optional(s.hardness,v=>bounded(v,0,100))||!optional(s.smoothing,v=>bounded(v,0,90))||!bounded(s.size,.001,2)||!Array.isArray(s.points)||!s.points.length||s.points.length>5000||!s.points.every(p=>point(p)&&p.every(v=>v>=-2&&v<=3)))fail();totalPoints+=s.points.length;}}
    if(totalPoints>150000)fail();
  }
  return p;
}
export function encodeProject(p){const text=JSON.stringify(validateProject(p));const bytes=new TextEncoder().encode(text);if(bytes.length>MAX_BYTES)throw Error('Project exceeds 128 MB.');return bytes;}
export function decodeProject(bytes){if(!(bytes instanceof Uint8Array)||bytes.length>MAX_BYTES)fail();return validateProject(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)));}
