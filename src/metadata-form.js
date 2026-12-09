import {iphoneModels} from './iphone-models.js';
export const correctionFields=["cameraMake","cameraModel","cameraLensMake","cameraLensModel","cameraFocalLength","cameraFocalLength35mm","cameraAperture","cameraExposure","cameraISO","cameraCaptured","cameraOffset"];
export const metadataFields=['title','description','creator','copyright','keywords','rating',...correctionFields];
const captureLabels={make:'Manufacturer',model:'Camera model',lensMake:'Lens manufacturer',lensModel:'Lens model',focalLength:'Focal length (mm)',focalLength35mm:'35 mm equivalent',aperture:'Aperture (f/)',exposure:'Exposure (seconds)',iso:'ISO',captured:'Capture date',offsetTime:'Time zone',digitized:'Digitized date',modified:'Recorded modification date',software:'Software'};

export const metadataMarkup=`<section id="metadata-controls" class="settings-section" hidden>
              <h3>Recorded camera and lens</h3><dl id="metadata-capture" class="metadata-capture"></dl>
              <p class="hint">Read from original EXIF. These values are retained for comparison.</p>
              <details id="metadata-corrections" class="trace-advanced">
                <summary>Camera and lens corrections</summary>
                <div class="advanced-fields">
                  <p class="hint">Enter corrected or missing information. Saved values are user edits, not proof of capture.</p>
                  <label class="field-label" for="metadata-iphone">iPhone model reference</label><select id="metadata-iphone"><option value="">Choose model</option></select>
                  <label class="field-label" for="metadata-lens">Camera reference</label><select id="metadata-lens"><option value="">Choose camera</option></select>
                  <button type="button" id="metadata-apply-model" class="text-button">Apply model and camera</button>
                  <p class="hint">Camera categories are descriptive labels, not exact Apple EXIF lens strings. Enter the recorded focal length and aperture manually.</p>
                  <label class="field-label" for="meta-cameraMake">Manufacturer</label><input id="meta-cameraMake" type="text" maxlength="256" placeholder="Not specified">
                  <label class="field-label" for="meta-cameraModel">Camera model</label><input id="meta-cameraModel" type="text" maxlength="256" placeholder="Not specified">
                  <label class="field-label" for="meta-cameraLensMake">Lens manufacturer</label><input id="meta-cameraLensMake" type="text" maxlength="256" placeholder="Not specified">
                  <label class="field-label" for="meta-cameraLensModel">Lens model</label><input id="meta-cameraLensModel" type="text" maxlength="512" placeholder="Not specified">
                  <label class="field-label" for="meta-cameraFocalLength">Focal length (mm)</label><input id="meta-cameraFocalLength" type="text" maxlength="32" placeholder="Not specified">
                  <label class="field-label" for="meta-cameraFocalLength35mm">35 mm equivalent (mm)</label><input id="meta-cameraFocalLength35mm" type="text" maxlength="32" placeholder="Not specified">
                  <label class="field-label" for="meta-cameraAperture">Aperture (f-number)</label><input id="meta-cameraAperture" type="text" maxlength="32" placeholder="Not specified">
                  <label class="field-label" for="meta-cameraExposure">Exposure (seconds)</label><input id="meta-cameraExposure" type="text" maxlength="32" placeholder="Not specified">
                  <label class="field-label" for="meta-cameraISO">ISO</label><input id="meta-cameraISO" type="text" maxlength="32" placeholder="Not specified">
                  <label class="field-label" for="meta-cameraCaptured">Capture date and time</label><input id="meta-cameraCaptured" type="text" maxlength="80" placeholder="Not specified">
                  <label class="field-label" for="meta-cameraOffset">Time zone</label><input id="meta-cameraOffset" type="text" maxlength="16" placeholder="Not specified">
                  <button type="button" id="metadata-clear-corrections" class="text-button">Clear corrections</button>
                </div>
              </details>
              <h3>Descriptive metadata</h3>
              <button type="button" id="metadata-import" class="text-button">Import XMP sidecar</button>
              <label class="field-label" for="meta-title">Title</label><input id="meta-title" type="text" maxlength="512">
              <label class="field-label" for="meta-description">Description</label><textarea id="meta-description" maxlength="4096" rows="4"></textarea>
              <label class="field-label" for="meta-creator">Creator / credit</label><input id="meta-creator" type="text" maxlength="512">
              <label class="field-label" for="meta-copyright">Copyright</label><input id="meta-copyright" type="text" maxlength="512">
              <label class="field-label" for="meta-keywords">Keywords (comma-separated)</label><input id="meta-keywords" type="text" maxlength="2048">
              <label class="field-label" for="meta-rating">Rating</label><select id="meta-rating"><option value="">Not set</option><option>0</option><option>1</option><option>2</option><option>3</option><option>4</option><option>5</option></select>
              <p class="hint">Save an XMP sidecar for photo catalogs, or a JPEG copy with edited EXIF. Source files remain unchanged.</p>
              <button type="button" id="metadata-save-embedded" class="button secondary">Save JPEG with edited EXIF</button>
              <p class="hint">JPEG copy retains compressed image data and unrelated metadata. Blank fields keep existing tags; title, keywords and rating are XMP-only. Signed provenance files are not edited.</p>
            </section>`;
export function defaultMetadataDraft(record={}){return {title:'',description:record.description||'',creator:record.creator||'',copyright:record.copyright||'',keywords:'',rating:''};}
export function renderRecordedFields(list,record={},empty='No recorded camera fields found.'){
 list.replaceChildren();for(const [key,label] of Object.entries(captureLabels)){if(record[key]===undefined||record[key]==='')continue;const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=String(record[key]);list.append(dt,dd);}if(!list.children.length){const dd=document.createElement('dd');dd.textContent=empty;list.append(dd);}
}
export function bindMetadataFields(root,{getDraft,changed,canEdit}){
 const q=id=>root.querySelector('#'+id);
 for(const key of metadataFields)q('meta-'+key).oninput=()=>{const draft=getDraft();if(draft&&canEdit())draft[key]=q('meta-'+key).value;};
 for(const name of Object.keys(iphoneModels))q('metadata-iphone').append(new Option(name,name));
 q('metadata-iphone').onchange=()=>{const lenses=iphoneModels[q('metadata-iphone').value]||[];q('metadata-lens').replaceChildren(new Option('Choose camera',''),...lenses.map(name=>new Option(name,name)));};
 q('metadata-apply-model').onclick=()=>{const draft=getDraft(),model=q('metadata-iphone').value,lens=q('metadata-lens').value;if(!draft||!canEdit()||!iphoneModels[model])return;Object.assign(draft,{cameraMake:'Apple',cameraModel:model});if(lens&&iphoneModels[model].includes(lens))Object.assign(draft,{cameraLensMake:'Apple',cameraLensModel:model+' '+lens});changed();};
 q('metadata-clear-corrections').onclick=()=>{const draft=getDraft();if(!draft||!canEdit())return;for(const key of correctionFields)delete draft[key];changed();};
}
export function renderMetadataFields(root,draft,record,ready,busy,empty){
 const q=id=>root.querySelector('#'+id);renderRecordedFields(q('metadata-capture'),record,empty);
 for(const key of metadataFields){const el=q('meta-'+key);el.disabled=!ready||busy;el.value=ready?(draft?.[key]||''):'';}
 for(const id of ['metadata-clear-corrections','metadata-iphone','metadata-lens','metadata-apply-model'])q(id).disabled=!ready||busy;
}
