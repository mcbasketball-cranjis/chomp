// Build a universal Node-API module from our own AppKit bridge; no new npm deps.
import fs from 'node:fs/promises';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
if(process.platform!=='darwin')throw Error('Liquid Glass requires the macOS SDK.');
const includeCandidates=[process.env.CHOMP_NODE_INCLUDE,path.resolve(path.dirname(process.execPath),'../include/node'),'/opt/homebrew/include/node','/usr/local/include/node'].filter(Boolean);
let include;for(const dir of includeCandidates){try{await fs.access(path.join(dir,'node_api.h'));include=dir;break;}catch{}}
if(!include)throw Error('Node-API headers not found. Set CHOMP_NODE_INCLUDE to the Node include directory.');
const sdk=execFileSync('xcrun',['--sdk','macosx','--show-sdk-path'],{encoding:'utf8'}).trim();
const version=execFileSync('xcrun',['--sdk','macosx','--show-sdk-version'],{encoding:'utf8'}).trim();
if(Number(version.split('.')[0])<26)throw Error('Xcode 26 SDK required for native Liquid Glass.');
await fs.mkdir('build',{recursive:true});const output='build/chomp-glass.node';
execFileSync('xcrun',['--sdk','macosx','clang++','-std=c++17','-fobjc-arc','-fobjc-exceptions','-arch','x86_64','-arch','arm64','-isysroot',sdk,'-mmacosx-version-min=12.0','-I',include,'-bundle','-undefined','dynamic_lookup','-framework','AppKit','-framework','QuartzCore','native/mac-glass.mm','-o',output],{stdio:'inherit'});
const arches=execFileSync('/usr/bin/lipo',['-archs',output],{encoding:'utf8'}).trim().split(/\s+/);
if(!arches.includes('x86_64')||!arches.includes('arm64'))throw Error('Liquid Glass bridge must contain both Mac architectures.');
console.log('Built native AppKit Liquid Glass bridge:',arches.join(', '));
