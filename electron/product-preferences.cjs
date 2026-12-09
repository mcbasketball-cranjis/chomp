'use strict';
const {defaults,loadOptions}=require('./preferences.cjs');
const sharedKeys=['autoUpdateChecks'];
const editorKeys=['studioLayout','studioToolbar','studioView','studioToolbarLabels','studioBrushSize','studioZoom','studioChecker'];
const converterKeys=['defaultQuality'];
const converterWorkspaces=['compress','convert','vectorize','metadata','video'];
// Pure migration preparation: no access to disk, app IDs or store entitlements.
function projectPreferences(saved,product){
 if(!['editor','converter'].includes(product))throw Error('Unknown destination product.');
 const validated=loadOptions(saved);
 const keys=[...sharedKeys,...(product==='editor'?editorKeys:converterKeys)];
 const result=Object.fromEntries(keys.map(k=>[k,structuredClone(validated[k])]));
 result.theme=['system','light','dark'].includes(saved?.theme)?saved.theme:'system';
 result.updateChannel=['alpha','beta'].includes(saved?.updateChannel)?saved.updateChannel:'stable';
 result.startupWorkspace=product==='editor'?'studio':converterWorkspaces.includes(validated.startupWorkspace)?validated.startupWorkspace:'compress';
 return result;
}
module.exports={projectPreferences,sharedKeys,editorKeys,converterKeys};
