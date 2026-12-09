// Renderer-side capability boundaries. This is not an entitlement system.
// Native IPC continues to authenticate sender and validate operation arguments.
import capabilities from '../electron/product-capabilities.json' with {type:'json'};
export function scopeDesktop(bridge,groups){
 if(!bridge)return undefined;
 const keys=new Set(groups.flatMap(group=>{if(!Object.hasOwn(capabilities,group))throw Error('Unknown product capability: '+group);return capabilities[group];}));
 return Object.freeze(Object.fromEntries([...keys].filter(k=>typeof bridge[k]==='function').map(k=>[k,bridge[k].bind(bridge)])));
}
// The unified shell owns the optional handoff from the conversion queue.
// Studio itself never needs queue IDs or the converter's media registry.
export function queueArtworkSource({selectedItem,readImage}){
 return async()=>{const item=selectedItem();if(!item||!['jpg','png','webp','avif','ico','svg'].includes(item.format)||!readImage)throw Error('Select an image in the Chomp queue first.');
 return {blob:new Blob([await readImage(item.id)]),name:item.name};};
}
