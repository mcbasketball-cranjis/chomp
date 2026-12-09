import {metadataMarkup,defaultMetadataDraft,bindMetadataFields,renderMetadataFields} from './metadata-form.js';
import {readCameraMetadata} from './camera-metadata.js';
import {parseSidecar} from './metadata-import.js';
export function mountArtworkMetadata({api,onVisibilityChange=()=>{}}){
 const dialog=document.createElement('dialog');dialog.className='chomp-dialog studio-metadata-dialog';
 const panel=document.createElement('div');panel.innerHTML=metadataMarkup;
 // The converter and editor coexist in 2.7. Namespace DOM IDs and labels.
 for(const el of panel.querySelectorAll('[id]'))el.id='studio-'+el.id;
 for(const el of panel.querySelectorAll('[for]'))el.htmlFor='studio-'+el.htmlFor;
 const root={querySelector:selector=>panel.querySelector(selector.replace(/^#/,'#studio-'))};
 const q=id=>root.querySelector('#'+id);q('metadata-controls').hidden=false;
 dialog.innerHTML='<header><h2>Image metadata</h2><button type="button" data-close aria-label="Close">×</button></header><section class="extras-body"><p class="hint">Choose an original image to inspect or edit its metadata. These edits are saved to a separate JPEG or XMP sidecar, not the current artwork project.</p><button type="button" data-pick>Choose image…</button><p data-source></p><div data-fields></div><button type="button" class="button primary" data-save>Save XMP sidecar</button><p role="status" data-status></p></section>';
 dialog.querySelector('[data-fields]').append(panel);document.body.append(dialog);
 const status=msg=>dialog.querySelector('[data-status]').textContent=msg;let source=null,draft=null,record={},busy=false;
 function render(){const ready=!!source;renderMetadataFields(root,draft,record,ready,busy,ready?'No recorded camera fields found.':'Choose an image.');q('metadata-import').disabled=!ready||busy||!api?.editorMetadataOpenSidecar;q('metadata-save-embedded').disabled=!ready||busy||source.format!=='jpg'||!api?.editorMetadataSaveEmbedded;dialog.querySelector('[data-pick]').disabled=busy||!api?.editorMetadataPick;dialog.querySelector('[data-save]').disabled=!ready||busy||!api?.editorMetadataSaveSidecar;dialog.querySelector('[data-source]').textContent=source?.name||'';}
 async function run(action){if(busy)return;busy=true;render();try{await action();}catch(e){status(e.message);}finally{busy=false;render();}}
 bindMetadataFields(root,{getDraft:()=>draft,canEdit:()=>!!source&&!busy,changed:render});
 dialog.querySelector('[data-pick]').onclick=()=>run(async()=>{const next=await api.editorMetadataPick();if(!next)return;source=null;draft=null;record={};const bytes=await api.editorMetadataRead(next.id);record=readCameraMetadata(bytes);draft=defaultMetadataDraft(record);source=next;status('Original unchanged.');});
 q('metadata-import').onclick=()=>run(async()=>{const xml=await api.editorMetadataOpenSidecar(source.id);if(xml!==null){Object.assign(draft,parseSidecar(xml));status('Imported XMP metadata.');}});
 q('metadata-save-embedded').onclick=()=>run(async()=>{const result=await api.editorMetadataSaveEmbedded({id:source.id,fields:{...draft}});if(result)status('Saved '+result.filename+' · Original unchanged.');});
 dialog.querySelector('[data-save]').onclick=()=>run(async()=>{const result=await api.editorMetadataSaveSidecar({id:source.id,fields:{...draft}});if(result)status('Saved '+result.filename+' · Original unchanged.');});
 dialog.querySelector('[data-close]').onclick=()=>{if(!busy)dialog.close();};dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
 dialog.addEventListener('close',onVisibilityChange);
 return {open(){if(!dialog.open){render();dialog.showModal();onVisibilityChange();}},close(){if(!busy&&dialog.open)dialog.close();}};
}
