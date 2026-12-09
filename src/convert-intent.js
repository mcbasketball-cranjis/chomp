// Pure intent suggestions; no network, uploads, or automatic processing.
export function describeBatch(items=[],pending=[],roots=[],ignored=0,skipped=0){
 const videos=items.filter(i=>i.kind==='video').length;
 const metadata=items.filter(i=>i.kind==='metadata').length;
 const vectors=items.filter(i=>i.kind!=='video'&&i.kind!=='metadata'&&i.format==='svg').length;
 const raster=items.length-videos-metadata-vectors;
 const total=items.length+pending.length;
 const summary=[raster&&raster+' raster image'+(raster===1?'':'s'),vectors&&vectors+' vector file'+(vectors===1?'':'s'),videos&&videos+' video'+(videos===1?'':'s'),metadata&&metadata+' metadata-only file'+(metadata===1?'':'s'),pending.length&&pending.length+' pending PDF(s)',roots.length&&roots.length+' folder(s)',ignored&&ignored+' unsupported/oversized (excluded from processing)',skipped&&skipped+' special file(s) skipped'].filter(Boolean).join(' · ');
 return {total,raster,vectors,videos,metadata,pending:pending.length,summary};
}
export function suggestedIntents(i){
 if(!i.total)return [];
 const out=[];
 if(i.raster||i.vectors||i.videos)out.push({title:'Reduce file size',description:'Compress supported images and videos; keep image formats when possible.',workspace:'compress',format:'original',quality:80});
 if(i.raster||i.vectors){out.push({title:'Prepare for the web',description:'Convert images to WebP, up to 1920 px. Videos are not processed in this workflow.',workspace:'convert',format:'webp',resize:1920,quality:80},{title:'Choose image formats',description:'Select the output format and optional resizing.',workspace:'convert'},{title:'Trace editable vectors',description:'Convert raster artwork into SVG paths or retain existing SVGs.',workspace:'vectorize',format:'svg'},{title:'Edit metadata',description:'Inspect or modify the selected supported photograph.',workspace:'metadata'});}
 if(i.videos)out.push({title:'Compress videos',description:'Select codec, container and quality; leave images unchanged.',workspace:'video'});
 if(i.metadata&&!out.some(x=>x.workspace==='metadata'))out.push({title:'Edit metadata',description:'Inspect supported camera metadata.',workspace:'metadata'});
 if(i.pending)out.push({title:'Process PDF artwork',description:'Review document extraction options before processing.',workspace:'convert'});
 return out;
}
