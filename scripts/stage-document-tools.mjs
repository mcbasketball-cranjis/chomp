import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
const root=path.resolve('vendor','document-tools');
const targets=process.platform==='darwin'?['darwin-x64','darwin-arm64']:process.platform==='win32'?['win32-x64']:[];
const lock=JSON.parse(await fs.readFile('document-tools.lock.json','utf8'));
for(const target of targets){
 const entry=lock.targets[target];if(!entry)throw Error('Missing approved document helper manifest: '+target);
 const dir=path.join(root,target);if(await fs.access(dir).then(()=>true,()=>false))continue;
 if(typeof entry.archive!=='string'||!/^https:\/\//.test(entry.archive)||!/^([a-f0-9]{64})$/.test(entry.archiveSha256||''))throw Error('Missing pinned helper archive: '+target);
 const temp=await fs.mkdtemp(path.join(os.tmpdir(),'chomp-doc-tools-'));
 try{
  const response=await fetch(entry.archive,{signal:AbortSignal.timeout(180000)});if(!response.ok||!response.body)throw Error('Helper download failed: '+response.status);
  const file=path.join(temp,'helpers.zip'),handle=await fs.open(file,'wx'),hash=createHash('sha256');let length=0;
  try{for await(const chunk of response.body){length+=chunk.length;if(length>1024*1024*1024)throw Error('Helper archive exceeds 1 GB.');hash.update(chunk);await handle.writeFile(chunk);}}finally{await handle.close();}
  if(hash.digest('hex')!==entry.archiveSha256)throw Error('Helper archive checksum mismatch.');
  const run=(args)=>{const p=spawnSync('tar',args,{encoding:'utf8',maxBuffer:32*1024*1024});if(p.status!==0)throw Error('Helper archive operation failed: '+p.stderr);return p.stdout;};
  for(const rel of run(['-tf',file]).split(/\r?\n/).filter(Boolean)){if(rel.startsWith('/')||rel.includes('\\')||rel.includes(':')||rel.split('/').includes('..'))throw Error('Unsafe helper archive entry.');}
  await fs.mkdir(dir,{recursive:true});try{run(['-xf',file,'-C',dir]);}catch(e){await fs.rm(dir,{recursive:true,force:true});throw e;}
 }finally{await fs.rm(temp,{recursive:true,force:true});}
}
const result=spawnSync(process.execPath,['scripts/verify-document-tools.mjs','--required'],{stdio:'inherit'});if(result.status!==0)process.exit(result.status||1);
