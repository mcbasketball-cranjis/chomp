export const textLines=l=>String(l.text||'').split('\n');
export const lineHeight=l=>l.size*(l.lineSpacing??1.2);
export function textFont(l){return (l.italic?'italic ':'')+(l.bold?'bold ':'')+l.size+'px '+(l.font||'sans-serif');}
export function textPosition(l){const align=l.textAlign||'left';return {x:align==='center'?l.w/2:align==='right'?l.w:0,align,anchor:align==='center'?'middle':align==='right'?'end':'start'};}
export function measureTextLayer(l,measure){const lines=textLines(l);return {w:Math.max(1,...lines.map(measure)),h:Math.max(1,lines.length*lineHeight(l))};}
