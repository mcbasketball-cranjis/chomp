'use strict';
// Decode the primary still, not a thumbnail, depth map, first HEVC tile, or motion track.
// The same pinned LGPL FFmpeg/FFprobe binaries ship for each supported platform.
const {execFile}=require('node:child_process');
const {promisify}=require('node:util');
const fs=require('node:fs/promises');
const run=promisify(execFile);
const LIMIT=64_000_000, MAX_SIDE=32768, MAX_TILES=512;
const isHeic=s=>/\.hei[cf]$/i.test(s);
function uint(n,max=MAX_SIDE){if(!Number.isSafeInteger(n)||n<0||n>max)throw Error('Invalid HEIC image geometry.');return n;}
function dimensions(w,h){if(!uint(w)||!uint(h)||w*h>LIMIT)throw Error('HEIC still exceeds the 64 megapixel decoding limit.');}
const options=['-v','error','-max_alloc','268435456','-protocol_whitelist','file','-enable_drefs','0','-use_absolute_path','0','-f','mov'];
async function validateHeader(file){
 const f=await fs.open(file,'r');try{const b=Buffer.alloc(4096);const {bytesRead}=await f.read(b,0,b.length,0);const n=b.readUInt32BE(0);
 if(b.toString('ascii',4,8)!=='ftyp'||n<16||n>bytesRead||n%4)throw Error('Invalid HEIC/HEIF container.');
 const brands=[b.toString('latin1',8,12)];for(let i=16;i<n;i+=4)brands.push(b.toString('latin1',i,i+4));
 if(!brands.some(x=>['heic','heix','heim','heis','mif1'].includes(x)))throw Error('Not a supported HEIC/HEIF still image.');
 }finally{await f.close();}
}
function makePlan(probe){
 const streams=probe.streams||[],groups=probe.stream_groups||[];
 const group=groups.find(g=>g.type==='Tile Grid'&&g.disposition?.default);
 if(!group){
  const p=streams.find(s=>s.codec_type==='video'&&s.disposition?.default&&!s.disposition?.dependent)||(!groups.length&&streams.length===1?streams[0]:null);
  if(!p||p.codec_name!=='hevc')throw Error('No primary HEVC still image in this file.');
  dimensions(p.width,p.height);return {args:['-map','0:'+uint(p.index,4096)],noRotate:false};
 }
 const g=group.components?.find(c=>Array.isArray(c.subcomponents)),tiles=g?.subcomponents;
 if(!g||!tiles.length||tiles.length>MAX_TILES||g.nb_tiles!==tiles.length)throw Error('Unsupported HEIC tile grid.');
 dimensions(g.width,g.height);dimensions(g.coded_width,g.coded_height);
 const coords=[],inputs=[];let pixels=0;const seen=new Set();
 for(const t of tiles){
  const p=group.streams?.[uint(t.stream_index,4096)], x=uint(t.tile_horizontal_offset),y=uint(t.tile_vertical_offset);
  if(!p||p.codec_name!=='hevc'||seen.has(p.index))throw Error('Unsupported HEIC tile layout.');
  dimensions(p.width,p.height);pixels+=p.width*p.height;if(pixels>LIMIT||x+p.width>g.coded_width||y+p.height>g.coded_height)throw Error('Invalid HEIC tile bounds.');
  seen.add(p.index);coords.push(x+'_'+y);inputs.push('[0:'+uint(p.index,4096)+']');
 }
 const x=uint(g.horizontal_offset),y=uint(g.vertical_offset);
 if(x+g.width>g.coded_width||y+g.height>g.coded_height)throw Error('Invalid HEIC display crop.');
 const side=[...(group.side_data_list||[]),...(g.side_data_list||[])],matrix=side.find(v=>v.side_data_type==='Display Matrix');
 let orient='';if(matrix){const m=String(matrix.displaymatrix||'').match(/^[^:]*:\s*(-?\d+)\s+(-?\d+).*\n[^:]*:\s*(-?\d+)\s+(-?\d+)/m);if(!m)throw Error('Unsupported HEIC display transform.');const key=m.slice(1).map(n=>Math.sign(Number(n))).join(',');const transforms={'1,0,0,1':'','-1,0,0,-1':',hflip,vflip','0,-1,1,0':',transpose=cclock','0,1,-1,0':',transpose=clock','-1,0,0,1':',hflip','1,0,0,-1':',vflip','0,1,1,0':',transpose=cclock_flip','0,-1,-1,0':',transpose=clock_flip'};if(!(key in transforms))throw Error('Unsupported HEIC display transform.');orient=transforms[key];}
 const stack=inputs.length>1?'xstack=inputs='+inputs.length+':layout='+coords.join('|')+',':'';
 const graph=inputs.join('')+stack+'crop='+g.width+':'+g.height+':'+x+':'+y+':exact=1'+orient+'[photo]';
 return {args:['-filter_complex_threads','2','-filter_complex',graph,'-map','[photo]'],noRotate:true};
}
async function decodeHeic(file,engine){
 if(!engine?.executable||!engine.probe)throw Error('The bundled HEIC decoder is unavailable.');
 await validateHeader(file);
 try{
  const {stdout:json}=await run(engine.probe,[...options,'-show_streams','-show_stream_groups','-of','json','-i',file],{timeout:15000,maxBuffer:8*1024*1024,windowsHide:true});
  const p=makePlan(JSON.parse(json));
  const {stdout}=await run(engine.executable,['-nostdin',...options,'-threads','1',...(p.noRotate?['-noautorotate']:[]),'-i',file,...p.args,'-frames:v','1','-threads','2','-pix_fmt','rgb24','-c:v','png','-f','image2pipe','pipe:1'],{encoding:'buffer',timeout:60000,maxBuffer:LIMIT*3+1024*1024,windowsHide:true});
  if(stdout.length<33||stdout.readUInt32BE(0)!==0x89504e47)throw Error('No image pixels decoded.');
  dimensions(stdout.readUInt32BE(16),stdout.readUInt32BE(20));return stdout;
 }catch(e){throw Error('Could not decode this HEIC/HEIF photo: '+(e.code?'unsupported or damaged image':e.message));}
}
module.exports={decodeHeic,isHeic,makePlan};
