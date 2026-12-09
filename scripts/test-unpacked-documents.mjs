import fs from 'node:fs/promises';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const executable=path.resolve(process.platform==='win32'?'release/win-unpacked/Chomp.exe':'release/mac/Chomp.app/Contents/MacOS/Chomp');
const resources=process.platform==='win32'?path.join(path.dirname(executable),'resources'):path.join(path.dirname(executable),'..','Resources');
const bundle=path.resolve('vendor/document-runtime-bundle'),installed=path.join(resources,'document-runtime');
await fs.access(executable);
let count=0;
async function verify(dir=''){
 for(const e of await fs.readdir(path.join(bundle,dir),{withFileTypes:true})){
  const rel=path.join(dir,e.name);
  if(e.isDirectory()){await verify(rel);continue;}
  if(!e.isFile())throw Error('Unexpected staged engine entry: '+rel);
  const [a,b]=await Promise.all([fs.readFile(path.join(bundle,rel)),fs.readFile(path.join(installed,rel))]);
  if(createHash('sha256').update(a).digest('hex')!==createHash('sha256').update(b).digest('hex'))throw Error('Packaged engine file differs: '+rel);
  count++;
 }
}
await verify();console.log('PASS: all '+count+' staged document resource files match the unpacked application.');
const result=spawnSync(process.execPath,['tests/document-desktop.cjs'],{stdio:'inherit',timeout:180000,killSignal:'SIGKILL',env:{...process.env,CHOMP_TEST_EXECUTABLE:executable}});
if(result.error||result.status!==0)throw Error('Unpacked document regression failed: '+(result.error?.message||result.status));
