// Extract vector markup from clipboard strings without attaching untrusted HTML
// to the live document or fetching any external URL.
const LIMIT=2e6;
function decodeEntities(s){return s.replace(/&(#x[0-9a-f]+|#\d+|lt|gt|quot|apos|amp);/gi,(all,key)=>{const k=key.toLowerCase();if(k[0]==='#'){const n=k[1]==='x'?parseInt(k.slice(2),16):parseInt(k.slice(1),10);return n>0&&n<=0x10ffff?String.fromCodePoint(n):all;}return ({lt:'<',gt:'>',quot:'"',apos:"'",amp:'&'})[k]||all;});}
export function readClipboardSvg(...values){
 for(let value of values){if(typeof value!=='string'||value.length>LIMIT)continue;value=value.trim().replace(/\0+$/,'');
  if(/^data:image\/svg\+xml(?:;[^,]*)?,/i.test(value)){try{const comma=value.indexOf(','),header=value.slice(0,comma),data=value.slice(comma+1);value=/;base64/i.test(header)?new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(atob(data),c=>c.charCodeAt(0))):decodeURIComponent(data);}catch{continue;}}
  // Only discard the standard external SVG declaration; never expand entities.
  if(/<!ENTITY|<!DOCTYPE[^>]*\[/i.test(value))continue;
  value=value.replace(/<!DOCTYPE\s+svg\s+PUBLIC\s+["']-\/\/W3C\/\/DTD SVG 1\.[01]\/\/EN["']\s+["']https?:\/\/www\.w3\.org\/Graphics\/SVG\/1\.[01]\/DTD\/svg1[01]\.dtd["']\s*>/i,'');
  if(/<!DOCTYPE/i.test(value))continue;
  if(!/<(?:[\w.-]+:)?svg[\s>]/i.test(value)&&/&lt;svg[\s&]/i.test(value))value=decodeEntities(value);
  const first=value.search(/<(?:[\w.-]+:)?svg[\s>]/i);if(first>=0){const tail=value.slice(first),close=/<\/(?:[\w.-]+:)?svg\s*>/gi;let last=-1;for(const hit of tail.matchAll(close))last=hit.index+hit[0].length;const self=tail.match(/^<(?:[\w.-]+:)?svg\b[^>]*\/\s*>/i);let candidate=last>=0?tail.slice(0,last):self?.[0];if(candidate){if(!/<svg[\s>]/i.test(candidate)&&/^<([\w.-]+):svg/i.test(candidate)){const prefix=candidate.match(/^<([\w.-]+):svg/i)[1];candidate=candidate.replaceAll('<'+prefix+':','<').replaceAll('</'+prefix+':','</').replace('xmlns:'+prefix+'=','xmlns=');}if(!/<!DOCTYPE|<!ENTITY/i.test(candidate))return candidate;}}
  const data=value.match(/\b(?:src|href)\s*=\s*["'](data:image\/svg\+xml[^"']+)["']/i);if(data){const svg=readClipboardSvg(decodeEntities(data[1]));if(svg)return svg;}
 }
 return null;
}
export function vectorBounds(layers){let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;for(const l of layers){left=Math.min(left,l.x);top=Math.min(top,l.y);right=Math.max(right,l.x+l.w);bottom=Math.max(bottom,l.y+l.h);}return {left,top,right,bottom};}
export function fitVectorLayers(layers,w,h,targetW,targetH){const s=Math.min(1,targetW/w,targetH/h),dx=(targetW-w*s)/2,dy=(targetH-h*s)/2;return layers.map(l=>({...l,x:l.x*s+dx,y:l.y*s+dy,w:l.w*s,h:l.h*s}));}
