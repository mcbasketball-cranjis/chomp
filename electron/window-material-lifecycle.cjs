'use strict';
// Native material may only be applied after the renderer and window are ready.
// Coalesce focus and theme notifications; a synchronous AppKit notification
// must never re-enter the native bridge during a material update.
function createWindowMaterialLifecycle({apply,defer=setImmediate}){
 let loaded=false,shown=false,queued=false,disposed=false;
 function request(){if(disposed||!loaded||!shown||queued)return;queued=true;defer(()=>{if(disposed){queued=false;return;}try{apply();}finally{queued=false;}});}
 return {loaded(){loaded=true;request();},shown(){shown=true;request();},request,dispose(){disposed=true;}};
}
module.exports={createWindowMaterialLifecycle};
