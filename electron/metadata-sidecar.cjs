'use strict';
// SPDX-License-Identifier: Apache-2.0
function createSidecar(fields){
 if(!fields||typeof fields!=='object'||Array.isArray(fields))throw Error('Invalid metadata fields.');
 const cameraLimits={"cameraMake":256,"cameraModel":256,"cameraLensMake":256,"cameraLensModel":512,"cameraFocalLength":32,"cameraFocalLength35mm":32,"cameraAperture":32,"cameraExposure":32,"cameraISO":32,"cameraCaptured":80,"cameraOffset":16};
 const limits={title:512,description:4096,creator:512,copyright:512,keywords:2048,rating:1,...cameraLimits};
 for(const key of Object.keys(fields))if(!Object.hasOwn(limits,key)||typeof fields[key]!=='string'||fields[key].length>limits[key])throw Error('Invalid metadata field.');
 const esc=s=>s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'})[c]);
 const val=k=>esc((fields[k]||'').trim()),alt=(k,tag)=>val(k)?`<dc:${tag}><rdf:Alt><rdf:li xml:lang="x-default">${val(k)}</rdf:li></rdf:Alt></dc:${tag}>`:'';
 const seq=val('creator')?`<dc:creator><rdf:Seq><rdf:li>${val('creator')}</rdf:li></rdf:Seq></dc:creator>`:'';
 const kw=(fields.keywords||'').split(',').map(s=>s.trim()).filter(Boolean),bag=kw.length?`<dc:subject><rdf:Bag>${kw.map(s=>'<rdf:li>'+esc(s)+'</rdf:li>').join('')}</rdf:Bag></dc:subject>`:'';
 if(fields.rating&&!/^[0-5]$/.test(fields.rating))throw Error('Rating must be 0–5.');
 for(const key of ['cameraFocalLength','cameraFocalLength35mm','cameraAperture','cameraExposure','cameraISO']){
   const raw=(fields[key]||'').trim();if(raw&&!/^(?:\d+(?:\.\d+)?|\d+\/\d+)$/.test(raw))throw Error('Camera numeric corrections must be positive numbers or fractions.');
   if(raw){const [num,den='1']=raw.split('/');if(!Number.isFinite(Number(num)/Number(den))||Number(num)/Number(den)<=0)throw Error('Camera numeric corrections must be positive.');}
 }
 const corrections=Object.keys(cameraLimits).filter(k=>val(k)).map(k=>'<chomp:'+k+'>'+val(k)+'</chomp:'+k+'>').join('');
 const correctionRecord=corrections?'<chomp:CaptureAnnotationType>user-supplied correction; not original capture metadata</chomp:CaptureAnnotationType>'+corrections:'';
 return `<?xml version="1.0" encoding="UTF-8"?>\n<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmlns:chomp="urn:chomp:metadata:annotations:1">${alt('title','title')}${alt('description','description')}${seq}${alt('copyright','rights')}${bag}${fields.rating?`<xmp:Rating>${fields.rating}</xmp:Rating>`:''}${correctionRecord}</rdf:Description></rdf:RDF></x:xmpmeta>\n`;
}
module.exports={createSidecar};
