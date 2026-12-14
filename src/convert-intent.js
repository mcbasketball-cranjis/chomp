// Pure intent suggestions; no network, uploads, or automatic processing.
export function describeBatch(items=[],pending=[],roots=[],ignored=0,skipped=0){
 const videos=items.filter(i=>i.kind==='video').length;
 const metadata=items.filter(i=>i.kind==='metadata').length;
 const vectors=items.filter(i=>i.kind!=='video'&&i.kind!=='metadata'&&i.format==='svg').length;
 const raster=items.length-videos-metadata-vectors;
 const total=items.length+pending.length;
 const preserved=roots.reduce((sum,root)=>sum+(root.preserved||0),0);
 const summary=[raster&&raster+' raster image'+(raster===1?'':'s'),vectors&&vectors+' vector file'+(vectors===1?'':'s'),videos&&videos+' video'+(videos===1?'':'s'),metadata&&metadata+' metadata-only file'+(metadata===1?'':'s'),pending.length&&pending.length+' document(s) available for optional extraction',roots.length&&roots.length+' folder(s)',preserved&&preserved+' other file'+(preserved===1?'':'s')+' to keep unchanged',ignored&&ignored+' individual file(s) not added',skipped&&skipped+' special file(s) skipped'].filter(Boolean).join(' · ');
 return {total,raster,vectors,videos,metadata,pending:pending.length,preserved,folders:roots.length,summary};
}
export function suggestedIntents(i){
 if(!i.total)return [];
 const out=[];
 if(i.raster||i.vectors||i.videos)out.push({title:i.folders?'Reduce file size · optimize folder':'Reduce file size',description:i.folders?'Keep the complete folder structure; optimize media and preserve everything else by default.':'Compress supported images and videos; keep image formats when possible.',workspace:'compress',format:'original',quality:80});
 if(i.raster||i.vectors){out.push({title:'Prepare for the web',description:'Convert images to WebP, up to 1920 px. Videos are not processed in this workflow.',workspace:'convert',format:'webp',resize:1920,quality:80},{title:'Choose image formats',description:'Select the output format and optional resizing.',workspace:'convert'},{title:'Trace editable vectors',description:'Convert raster artwork into SVG paths or retain existing SVGs.',workspace:'vectorize',format:'svg'},{title:'Edit metadata',description:'Inspect or modify the selected supported photograph.',workspace:'metadata'});}
 if(i.videos)out.push({title:'Compress videos',description:'Select codec, container and quality; leave images unchanged.',workspace:'video'});
 if(i.metadata&&!out.some(x=>x.workspace==='metadata'))out.push({title:'Edit metadata',description:'Inspect supported camera metadata.',workspace:'metadata'});
 if(!i.folders&&i.videos&&(i.raster||i.vectors))out.unshift({title:'Optimize mixed media',description:'Set image and video rules independently in one batch.',workspace:'compress',format:'webp',resize:1920,quality:80});
 if(i.pending)out.push({title:'Extract document artwork',description:'Optional: extract pictures or artwork from individually selected documents.',workspace:'convert'});
 return out;
}

export function defaultIntentAnswers(intent,i){
 const image=!!(i.raster||i.vectors),video=!!i.videos;
 return {images:image&&intent.workspace!=='video',videos:video&&['compress','video'].includes(intent.workspace),format:intent.format||'original',quality:intent.quality||80,resize:intent.resize||0,videoFormat:'mp4',videoCodec:'h264',videoPreset:'balanced'};
}
export function intentRecipe(intent,a){
 if(!a.images&&!a.videos)throw Error('Choose at least one media type.');
 if(!['original','png','jpg','webp','avif','svg','ico'].includes(a.format))throw Error('Choose a supported image format.');
 if(!Number.isInteger(a.quality)||a.quality<10||a.quality>100||!Number.isInteger(a.resize)||a.resize<0||a.resize>32768||(a.resize>0&&a.resize<64))throw Error('Check quality and dimensions.');
 if(!['mp4','mkv','mov','webm','gif'].includes(a.videoFormat)||!['h264','hevc','av1','vp9','gif'].includes(a.videoCodec)||!['balanced','small','quality'].includes(a.videoPreset))throw Error('Choose supported video settings.');
 const workspace=a.images&&a.videos?'compress':a.videos?'video':a.format==='svg'?'vectorize':a.format==='original'?'compress':'convert';
 return {id:crypto.randomUUID(),name:intent.title,description:'Guided workflow',workspace,media:{images:a.images,videos:a.videos},bgMode:'edges',values:{format:a.format,quality:String(a.quality),resize:a.resize>0,'resize-mode':'edge','max-size':String(a.resize||1920),'limit-size':false,'remove-bg':false,'trace-mode':a.traceMode||'auto','trace-detail':a.traceDetail||'balanced','video-format':a.videoFormat,'video-codec':a.videoCodec,'video-preset':a.videoPreset}};
}
export function reviewIntent(a,i){
 const parts=[];if(a.images&&a.format==='svg')parts.push('Raster tracing: '+(a.traceMode||'auto')+' · '+(a.traceDetail||'balanced')+'; existing SVG geometry retained');
 if(a.images)parts.push((i.raster+i.vectors)+' image/vector file(s) → '+(a.format==='original'?'original format':a.format.toUpperCase())+(a.resize?' · max '+a.resize+' px':' · original dimensions')+(['png','svg','ico'].includes(a.format)?'':' · quality '+a.quality+'%'));
 if(a.videos)parts.push(i.videos+' video(s) → '+a.videoFormat.toUpperCase()+' / '+a.videoCodec+' / '+a.videoPreset);
 const excluded=(!a.images?i.raster+i.vectors:0)+(!a.videos?i.videos:0)+i.metadata+i.pending;if(excluded)parts.push(excluded+' queued file(s) not processed by this workflow');
 if(i.preserved)parts.push(i.preserved+' other file(s) remain unchanged in a complete folder copy.');
 return parts;
}
