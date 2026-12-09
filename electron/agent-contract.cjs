'use strict';
const path=require('node:path');
const {OUTPUT_FORMATS,QUALITY}=require('./ffmpeg.cjs');
const {videoSupported}=require('./video.cjs');
const formats=['jpg','png','webp','avif','svg','ico'];
const operations=['convert','web','vectorize','studio.create','studio.inspect','studio.edit','studio.export-svg','studio.export-raster','video'];
const plain=x=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.getPrototypeOf(x)===Object.prototype;
const number=(x,min,max)=>typeof x==='number'&&Number.isFinite(x)&&x>=min&&x<=max;
const absolute=x=>typeof x==='string'&&x.length>0&&x.length<=4096&&path.isAbsolute(x)&&!x.includes('\0');
function fail(message){throw Error(message);}
function validateJob(job){
 if(!plain(job)||!operations.includes(job.op)||!absolute(job.input))fail('Invalid operation or absolute input path.');
 if(job.op==='studio.inspect'&&job.output!==undefined)fail('Inspect does not write an output.');
 if(job.op!=='studio.inspect'&&!absolute(job.output))fail('An absolute output path is required.');
 if(job.output&&path.resolve(job.input)===path.resolve(job.output))fail('Input and output must be different.');
 const common=['op','input','output','format','quality','maxEdge','maxBytes','detail','traceMode','traceOptions','removeBackground','bgTolerance','bgMode','bgColor','vector','edits','width','height','preset','codec'];
 if(Object.keys(job).some(k=>!common.includes(k)))fail('Unknown job field.');
 const f=job.op==='web'?(job.format||'webp'):job.op==='vectorize'?'svg':job.op==='convert'?job.format:job.op==='video'?job.format:job.op==='studio.export-raster'?(job.format||'png'):job.op==='studio.export-svg'?'svg':job.op==='studio.inspect'?null:'chomp';
 if((job.op==='convert'||job.op==='web'||job.op==='vectorize')&&!formats.includes(f))fail('Unsupported format.');
 if(job.op==='video'&&(!Object.hasOwn(OUTPUT_FORMATS,f)||!OUTPUT_FORMATS[f].includes(job.codec)||!Object.hasOwn(QUALITY,job.preset??'balanced')||!videoSupported.test(job.input)))fail('Unsupported video format, codec or preset.');
 if(job.op==='studio.export-raster'&&!['png','jpg','webp','ico'].includes(f))fail('Unsupported Studio raster format.');
 for(const key of ['width','height'])if(job[key]!==undefined&&(!Number.isInteger(job[key])||!number(job[key],1,4096)))fail('Invalid raster export dimensions.');
 if((job.width===undefined)!==(job.height===undefined))fail('Provide both width and height.');
 if(job.op==='web'&&!['jpg','png','webp','avif'].includes(f))fail('Web output must be a raster format.');
 if(job.op==='convert'&&!job.format)fail('Choose output format.');
 if(f&&path.extname(job.output).toLowerCase()!=='.'+f&&!(f==='jpg'&&/\.jpeg$/i.test(job.output)))fail('Output extension does not match the operation.');
 if(job.quality!==undefined&&!number(job.quality,1,100))fail('Quality must be 1–100.');
 if(job.maxEdge!==undefined&&(!Number.isInteger(job.maxEdge)||!number(job.maxEdge,1,8192)))fail('Invalid maximum edge.');
 if(job.maxBytes!==undefined&&(!Number.isInteger(job.maxBytes)||!number(job.maxBytes,1024,64*1024*1024)))fail('Invalid size limit.');
 if(job.detail!==undefined&&!['simple','balanced','detailed'].includes(job.detail))fail('Invalid trace detail.');
 if(job.traceMode!==undefined&&!['auto','logo','artwork'].includes(job.traceMode))fail('Invalid trace mode.');
 if(job.traceOptions!==undefined){if(!plain(job.traceOptions)||Object.keys(job.traceOptions).some(k=>!['mode','colors','smoothing','corners','cleanup','resolution'].includes(k)))fail('Invalid trace options.');}
 if(job.removeBackground!==undefined&&typeof job.removeBackground!=='boolean'||job.vector!==undefined&&typeof job.vector!=='boolean')fail('Invalid boolean option.');
 if(job.bgTolerance!==undefined&&!number(job.bgTolerance,0,100))fail('Invalid background tolerance.');
 if(job.bgMode!==undefined&&!['edges','all'].includes(job.bgMode))fail('Invalid background mode.');
 if(job.bgColor!==undefined&&(typeof job.bgColor!=='string'||!/^#[a-f0-9]{6}$/i.test(job.bgColor)))fail('Invalid background color.');
 if(job.op==='studio.edit'){if(!Array.isArray(job.edits)||!job.edits.length||job.edits.length>200)fail('Provide 1–200 layer edits.');for(const edit of job.edits){if(!plain(edit)||!Number.isInteger(edit.layer)||edit.layer<0||edit.layer>=200||!plain(edit.set)||Object.keys(edit).some(k=>!['layer','set'].includes(k)))fail('Invalid layer edit.');if(!Object.keys(edit.set).length||Object.keys(edit.set).some(k=>!['name','x','y','w','h','opacity','rotation','hidden','flipX','flipY','color','stroke','strokeWidth','noFill','gradient','adjust','curves','selective','effects','layerStyle','warp','liquify'].includes(k)))fail('Unsupported layer property.');}}
 if(['studio.inspect','studio.edit','studio.export-svg','studio.export-raster'].includes(job.op)&&path.extname(job.input).toLowerCase()!=='.chomp')fail('Choose an editable .chomp project.');
 if(job.op!=='video'&&!['studio.inspect','studio.edit','studio.export-svg','studio.export-raster'].includes(job.op)&&! /\.(png|jpe?g|webp|avif|svg|ico)$/i.test(job.input))fail('Unsupported source image.');
 return {...job,format:f,...(job.op==='video'?{preset:job.preset??'balanced'}:{}),quality:job.quality??(job.op==='web'?82:90),maxEdge:job.maxEdge??(job.op==='web'?1600:0),detail:job.detail??'balanced',traceMode:job.traceMode??'auto'};
}
function validateRequest(request){if(!plain(request)||request.version!==1||!Array.isArray(request.jobs)||request.jobs.length<1||request.jobs.length>100||Object.keys(request).some(k=>!['version','jobs'].includes(k)))fail('Expected version 1 and 1–100 jobs.');const jobs=request.jobs.map(validateJob),outputs=new Set();for(const job of jobs){if(!job.output)continue;const target=path.resolve(job.output);if(outputs.has(target))fail('Duplicate output path.');outputs.add(target);}return jobs;}
module.exports={validateJob,validateRequest,operations};
