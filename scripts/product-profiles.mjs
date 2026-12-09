// Development-only build descriptors. No production identity or licensing change.
export const productProfiles=Object.freeze({
 unified:Object.freeze({entry:'index.html',outDir:'dist',brand:'Chomp',distribution:'current'}),
 editor:Object.freeze({entry:'editor-preview.html',outDir:'dist-preview/editor',brand:'Chomp',distribution:'store-only-planned'}),
 converter:Object.freeze({entry:'converter-preview.html',outDir:'dist-preview/converter',brand:'Chomp Convert',distribution:'direct-planned'})
});
export function buildProfile(mode){const id=mode==='editor-preview'?'editor':mode==='converter-preview'?'converter':'unified';return productProfiles[id];}
