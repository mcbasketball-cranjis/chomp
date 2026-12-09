import {healPixels} from './studio-heal.js';
self.onmessage=({data:{buffer,w,h,points,radius,strength,mask,options}})=>{
 try{
  const pixels=new Uint8ClampedArray(buffer);let last=-1;
  const changed=healPixels(pixels,w,h,points,radius,strength,mask?new Uint8Array(mask):null,{...options,progress:value=>{const p=Math.floor(value*100);if(p>=last+4||p===100){last=p;self.postMessage({progress:p});}}});
  self.postMessage({changed,buffer:pixels.buffer},[pixels.buffer]);
 }catch(error){self.postMessage({error:String(error.message||error)});}
};
