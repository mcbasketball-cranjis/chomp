'use strict';
const fs=require('node:fs/promises'),path=require('node:path');
const {validateRequest}=require('./agent-contract.cjs');
const {BrowserWindow,ipcMain,app}=require('electron');
const {encodeAgentVideo}=require('./agent-video.cjs');
const MAX_INPUT=64*1024*1024,MAX_RESULT=128*1024*1024;
async function readRegular(filename,max){const stat=await fs.lstat(filename);if(!stat.isFile()||stat.isSymbolicLink()||stat.size>max)throw Error('Input must be a regular file within the size limit.');const file=await fs.open(filename,'r');try{const info=await file.stat();if(!info.isFile()||info.size>max||info.dev!==stat.dev||info.ino!==stat.ino)throw Error('Input changed.');const data=Buffer.alloc(info.size+1);const {bytesRead}=await file.read(data,0,data.length,0);if(bytesRead!==info.size)throw Error('Input changed.');return new Uint8Array(data.subarray(0,bytesRead));}finally{await file.close();}}
async function publish(filename,bytes){const target=path.resolve(filename),parent=path.dirname(target);if(!(await fs.stat(parent)).isDirectory())throw Error('Output parent must be an existing directory.');const file=await fs.open(target,'wx',0o600);try{await file.writeFile(bytes);await file.sync();}finally{await file.close();}}
async function runAgent(requestFile,resultFile){
 if(!path.isAbsolute(requestFile||'')||!path.isAbsolute(resultFile||'')||path.resolve(requestFile)===path.resolve(resultFile))throw Error('Use distinct absolute request and result paths.');
 const jobs=validateRequest(JSON.parse(Buffer.from(await readRegular(requestFile,1024*1024)).toString('utf8')));
 if(jobs.some(j=>j.output&&path.resolve(j.output)===path.resolve(resultFile)))throw Error('Result file cannot also be an output.');
 // Reserve result exclusively before processing. No existing output is ever overwritten.
 const resultHandle=await fs.open(resultFile,'wx',0o600);let win,active=null,index=0,results=[],timer,videoTask=null;
 const reply=(job,fields)=>({op:job.op,...(job.output?{output:job.output}:{}),...fields});
 try{
  win=new BrowserWindow({show:false,webPreferences:{preload:path.join(__dirname,'agent-preload.cjs'),nodeIntegration:false,contextIsolation:true,sandbox:true,backgroundThrottling:false}});
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}));win.webContents.on('will-navigate',e=>e.preventDefault());
  const trusted=event=>{if(event.sender!==win.webContents||event.senderFrame!==win.webContents.mainFrame||event.senderFrame.url!=='chomp://app/agent.html')throw Error('Unauthorized agent renderer.');};
  const done=new Promise((resolve,reject)=>{
   ipcMain.handle('agent-next',async event=>{trusted(event);if(active)throw Error('Job already active.');while(index<jobs.length){const job=jobs[index++];try{if(job.output){try{await fs.lstat(job.output);throw Error('Output already exists.');}catch(e){if(e.code!=='ENOENT')throw e;}}if(job.op==='video'){active=job;const meta=await encodeAgentVideo(job,app,t=>{videoTask=t;});active=null;results.push(reply(job,{ok:true,...meta}));continue;}const input=await readRegular(job.input,job.op.startsWith('studio.')?MAX_RESULT:MAX_INPUT);active=job;return {job,input};}catch(e){active=null;results.push(reply(job,{ok:false,error:e.message}));}}resolve();return null;});
   ipcMain.handle('agent-complete',async(event,payload)=>{trusted(event);if(!active)throw Error('No active agent job.');const job=active;active=null;try{if(payload?.error)throw Error(String(payload.error).slice(0,500));const meta=payload?.meta;if(!meta||typeof meta!=='object')throw Error('Invalid engine result.');if(job.op!=='studio.inspect'){const bytes=payload.bytes;if(!(bytes instanceof Uint8Array)||!bytes.length||bytes.length>MAX_RESULT)throw Error('Invalid output bytes.');if(job.maxBytes&&bytes.length>job.maxBytes)throw Error('Output exceeds requested size limit.');await publish(job.output,bytes);results.push(reply(job,{ok:true,bytes:bytes.length,...meta}));}else results.push(reply(job,{ok:true,...meta}));}catch(e){results.push(reply(job,{ok:false,error:e.message}));}return true;});
   win.webContents.once('render-process-gone',()=>reject(Error('Agent renderer stopped.')));timer=setTimeout(()=>reject(Error('Agent batch timed out.')),300000);
  });
  await Promise.all([win.loadURL('chomp://app/agent.html'),done]);
 }catch(error){if(active)results.push(reply(active,{ok:false,error:error.message}));for(;index<jobs.length;index++)results.push(reply(jobs[index],{ok:false,error:'Batch stopped: '+error.message}));}
 finally{videoTask?.cancel();clearTimeout(timer);ipcMain.removeHandler('agent-next');ipcMain.removeHandler('agent-complete');if(win&&!win.isDestroyed())win.destroy();const ok=results.every(r=>r.ok)&&results.length===jobs.length;try{await resultHandle.writeFile(JSON.stringify({version:1,ok,results})+'\n');}finally{await resultHandle.close();}}
 return results.every(r=>r.ok)&&results.length===jobs.length?0:1;
}
module.exports={runAgent};
