import fs from 'node:fs/promises';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root=path.resolve('vendor/document-runtime'),source=path.resolve('document-runtime');
const pkg=JSON.parse(await fs.readFile(path.join(source,'package.json'),'utf8'));
await fs.mkdir(root,{recursive:true});
await fs.copyFile(path.join(source,'package.json'),path.join(root,'package.json'));
await fs.copyFile(path.join(source,'convert.mjs'),path.join(root,'convert.mjs'));
await fs.copyFile(path.join(source,'SOURCE.md'),path.join(root,'SOURCE.md'));
const npm=process.platform==='win32'?'npm.cmd':'npm';
const invoke=(args,stdio='inherit')=>{const res=spawnSync(npm,args,{cwd:root,stdio,encoding:'utf8',shell:process.platform==='win32',env:{...process.env,npm_config_registry:'https://registry.npmjs.org'}});if(res.status!==0)throw Error('Document engine package staging failed: '+(res.stderr||res.error||'npm'));return res.stdout;};
const ready=await Promise.all(Object.entries(pkg.dependencies).map(async([name,version])=>{try{return JSON.parse(await fs.readFile(path.join(root,'node_modules',name,'package.json'),'utf8')).version===version;}catch{return false;}}));
if(!ready.every(Boolean)){
 invoke(['install','--ignore-scripts','--omit=dev','--no-audit','--no-fund','--save-exact']);
}
const lock=JSON.parse(await fs.readFile(path.join(root,'package-lock.json'),'utf8'));
for(const [name,version] of Object.entries(pkg.dependencies)){
 const entry=lock.packages['node_modules/'+name],local=JSON.parse(await fs.readFile(path.join(root,'node_modules',name,'package.json'),'utf8'));
 if(local.version!==version||entry?.version!==version||!/^sha512-/.test(entry.integrity||'')||!String(entry.resolved).startsWith('https://registry.npmjs.org/'))throw Error('Document runtime lock/version/integrity verification failed: '+name);
 if(!String(local.license).includes('AGPL'))throw Error('Unexpected document helper license: '+name);
}
console.log('Staged pinned cross-platform document runtime; no system converters are used.');

// Copy complete upstream package trees to an ordinary resource directory.
// Installer dependency pruning must never treat this independent program
// as part of Chomp's npm dependency graph.
const bundle=path.resolve('vendor/document-runtime-bundle');
await fs.rm(bundle,{recursive:true,force:true});await fs.mkdir(path.join(bundle,'engines'),{recursive:true});
for(const name of ['package.json','package-lock.json','convert.mjs','SOURCE.md'])await fs.copyFile(path.join(root,name),path.join(bundle,name));
await fs.copyFile(path.join(source,'launch.cjs'),path.join(bundle,'launch.cjs'));
const entries={};
for(const [name,short] of [['mupdf','mupdf'],['@wasmedia/wghostscript','wghostscript']]){
 const dir=path.join(root,'node_modules',name);
 const resolver=spawnSync(process.execPath,['--input-type=module','-e','console.log(import.meta.resolve('+JSON.stringify(name)+'))'],{cwd:root,encoding:'utf8'});
 if(resolver.status!==0)throw Error('Cannot resolve document engine '+name+': '+resolver.stderr);
 const entry=fileURLToPath(resolver.stdout.trim()),relative=path.relative(dir,entry);
 if(path.isAbsolute(relative)||relative.startsWith('..'))throw Error('Unexpected document engine entrypoint: '+entry);
 await fs.cp(dir,path.join(bundle,'engines',short),{recursive:true,dereference:true});
 entries[short]='./engines/'+short+'/'+relative.split(path.sep).join('/');
 await fs.access(path.join(bundle,entries[short]));
}
await fs.writeFile(path.join(bundle,'entrypoints.json'),JSON.stringify(entries,null,2));
console.log('Document runtime resource bundle prepared with full engine trees.');
