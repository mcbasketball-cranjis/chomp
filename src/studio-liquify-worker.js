import {applyLiquify} from './studio-liquify.js';
let source=null,w=0,h=0;
self.onmessage=({data:m})=>{try{
 if(m.type==='source'){w=m.w;h=m.h;source=new Uint8ClampedArray(m.buffer);return;}
 if(m.type!=='render'||!source)return;
 const pixels=source.slice();applyLiquify(pixels,w,h,m.field);self.postMessage({id:m.id,buffer:pixels.buffer},[pixels.buffer]);
 }catch(e){self.postMessage({id:m.id,error:e.message||'Liquify preview failed.'});}
};
