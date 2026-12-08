export const MAX_TEXT=2000;
export const fonts=['sans-serif','serif','monospace','Helvetica Neue','Arial','Avenir Next','Georgia','Times New Roman','Menlo','Courier New','Verdana','Trebuchet MS','Palatino','Futura','Gill Sans'];
export const textLines=l=>l.textBox&&Array.isArray(l.wrappedLines)?l.wrappedLines:String(l.text||'').split('\n');
export const lineHeight=l=>l.size*(l.lineSpacing??1.2);
export const fontFamily=l=>['sans-serif','serif','monospace'].includes(l.font)?l.font:'"'+(fonts.includes(l.font)?l.font:'Arial')+'", sans-serif';
export function textFont(l){return (l.italic?'italic ':'')+(l.bold?'bold ':'')+l.size+'px '+fontFamily(l);}
export function textPosition(l){const align=l.textAlign||'left';return {x:align==='center'?l.w/2:align==='right'?l.w:0,align,anchor:align==='center'?'middle':align==='right'?'end':'start'};}
export function wrapText(text,width,measure){const lines=[];for(const paragraph of String(text).split('\n')){if(!paragraph){lines.push('');continue;}let line='';for(const word of paragraph.match(/\s+|\S+/gu)||[]){if(line&&measure(line+word)>width&&word.trim()){lines.push(line.trimEnd());line='';}if(measure(line+word)<=width||!word.trim()){line+=word;continue;}for(const char of Array.from(word)){if(line&&measure(line+char)>width){lines.push(line);line='';}line+=char;}}lines.push(line.trimEnd());}return lines;}
export function measureTextLayer(l,measure){const raw=String(l.text||'').split('\n');const width=l.textBox?Math.max(1,l.w):Math.max(1,...raw.map(measure));const lines=l.textBox?wrapText(l.text,width,measure):raw;return {w:width,h:Math.max(1,lines.length*lineHeight(l)),...(l.textBox?{wrappedLines:lines}:{wrappedLines:undefined})};}
