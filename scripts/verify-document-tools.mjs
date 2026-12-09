import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
const root=path.resolve('vendor','document-tools'),required=process.argv.includes('--required');
const targets=process.platform==='darwin'?['darwin-x64','darwin-arm64']:process.platform==='win32'?['win32-x64']:[];
const lock=JSON.parse(await fs.readFile('document-tools.lock.json','utf8'));
for(const target of targets){
  const entry=lock.targets[target],dir=path.join(root,target);
  if(!entry){if(required||await fs.access(dir).then(()=>true,()=>false))throw Error('Missing approved document helper manifest: '+target);console.log('Optional document helpers not staged: '+target);continue;}
  const expected=new Map(Object.entries(entry.files||{}));
  if(!entry.origin||!entry.sourceOffer||!expected.size)throw Error('Missing helper source provenance: '+target);
  const suffix=target.startsWith('win32')?'.exe':'';
  for(const name of ['bin/inkscape'+suffix,'bin/pdfimages'+suffix,'bin/'+(suffix?'gswin64c.exe':'gs'),'LICENSES.txt','SOURCE.txt'])if(!expected.has(name))throw Error('Missing required helper file '+name);
  async function walk(relative=''){
    for(const ent of await fs.readdir(path.join(dir,relative),{withFileTypes:true})){
      const rel=relative?relative+'/'+ent.name:ent.name,full=path.join(dir,rel);
      if(ent.isSymbolicLink())throw Error('Unexpected helper symlink: '+rel);
      if(ent.isDirectory()){await walk(rel);continue;}
      if(!ent.isFile()||!expected.has(rel))throw Error('Unexpected helper file: '+rel);
      const hash=createHash('sha256').update(await fs.readFile(full)).digest('hex');
      if(hash!==expected.get(rel))throw Error('Document helper checksum mismatch: '+rel);expected.delete(rel);
    }
  }
  await walk();if(expected.size)throw Error('Missing document helper files: '+[...expected.keys()].join(', '));
  console.log('Verified document helper bundle: '+target);
}
