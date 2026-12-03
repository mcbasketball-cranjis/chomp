// SPDX-License-Identifier: Apache-2.0
// Parse only supported descriptive and explicitly user-supplied annotation fields.
export function parseSidecar(xml){
 if(typeof xml!=='string'||xml.length>1048576||/<!\s*(?:DOCTYPE|ENTITY)\b/i.test(xml))throw Error('Invalid or oversized XMP document.');
 const doc=new DOMParser().parseFromString(xml,'application/xml');
 if(doc.getElementsByTagName('parsererror').length)throw Error('Invalid XMP document.');
 const rdf='http://www.w3.org/1999/02/22-rdf-syntax-ns#',dc='http://purl.org/dc/elements/1.1/',xmp='http://ns.adobe.com/xap/1.0/',chomp='urn:chomp:metadata:annotations:1';
 const descriptions=doc.getElementsByTagNameNS(rdf,'Description');
 if(!descriptions.length)throw Error('No XMP metadata found.');
 const fields={},limits={title:512,description:4096,creator:512,copyright:512,keywords:2048,rating:1,cameraMake:256,cameraModel:256,cameraLensMake:256,cameraLensModel:512,cameraFocalLength:32,cameraFocalLength35mm:32,cameraAperture:32,cameraExposure:32,cameraISO:32,cameraCaptured:80,cameraOffset:16};
 const read=(ns,tag,kind)=>{for(const d of descriptions){const el=Array.from(d.children).find(e=>e.namespaceURI===ns&&e.localName===tag);if(el){const li=Array.from(el.getElementsByTagNameNS(rdf,'li'));if(kind==='bag')return li.map(e=>e.textContent).join(', ');return (li.find(e=>e.getAttributeNS('http://www.w3.org/XML/1998/namespace','lang')==='x-default')||li[0]||el).textContent;}if(d.hasAttributeNS(ns,tag))return d.getAttributeNS(ns,tag);}return null;};
 const spec={title:[dc,'title'],description:[dc,'description'],creator:[dc,'creator'],copyright:[dc,'rights'],keywords:[dc,'subject','bag'],rating:[xmp,'Rating']};
 for(const key of Object.keys(limits)){const value=read(...(spec[key]||[chomp,key]));if(value===null)continue;if(value.length>limits[key])throw Error('XMP field exceeds its length limit: '+key);if(key==='rating'&&!/^[0-5]$/.test(value))continue;fields[key]=value;}
 if(!Object.keys(fields).length)throw Error('No supported editable fields found.');
 return fields;
}
