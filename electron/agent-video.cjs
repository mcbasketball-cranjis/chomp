'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),{constants}=require('node:fs');
const {VIDEO_LIMIT}=require('./video.cjs'),{bundledPaths,detectFFmpeg,transcodeFFmpeg,durationOf}=require('./ffmpeg.cjs');
let enginePromise;
async function encodeAgentVideo(job,app,onJob){
 const stat=await fs.lstat(job.input);if(!stat.isFile()||stat.isSymbolicLink()||stat.size>VIDEO_LIMIT)throw Error('Invalid video source (16 GB limit).');
 const verify=async()=>{const next=await fs.lstat(job.input);if(!next.isFile()||next.isSymbolicLink()||['size','mtimeMs','ino','dev'].some(k=>next[k]!==stat[k]))throw Error('Video source changed.');};
 const candidate=app.isPackaged?bundledPaths(process.resourcesPath):{executable:process.env.CHOMP_FFMPEG_BINARY||(process.platform==='win32'?'ffmpeg.exe':'ffmpeg'),probe:process.env.CHOMP_FFPROBE_BINARY||(process.platform==='win32'?'ffprobe.exe':'ffprobe')};
 enginePromise??=detectFFmpeg(candidate,{requireLGPL:app.isPackaged});const engine=await enginePromise;if(!engine)throw Error('Video engine unavailable.');
 const duration=await durationOf(engine.probe,job.input),dir=await fs.mkdtemp(path.join(path.dirname(job.output),'.chomp-agent-video-')),temporary=path.join(dir,'encoded.'+job.format);
 try{const task=transcodeFFmpeg({...engine,duration},job.input,temporary,{format:job.format,codec:job.codec,preset:job.preset});onJob(task);await task.promise;await verify();const info=await fs.lstat(temporary);if(!info.isFile()||!info.size)throw Error('No encoded output.');if(job.maxBytes&&info.size>job.maxBytes)throw Error('Video exceeds requested size limit.');try{await fs.link(temporary,job.output);}catch(e){if(!['ENOTSUP','EOPNOTSUPP','EPERM','EXDEV'].includes(e.code))throw e;await fs.copyFile(temporary,job.output,constants.COPYFILE_EXCL);}return {bytes:info.size,codec:job.codec,format:job.format,durationSeconds:duration};}finally{onJob(null);await fs.rm(dir,{recursive:true,force:true});}
}
module.exports={encodeAgentVideo};
