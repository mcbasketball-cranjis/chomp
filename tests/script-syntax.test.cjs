'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process');
test('all standalone test entrypoints parse before native packaging',()=>{
 const dir=__dirname;
 const files=fs.readdirSync(dir).filter(n=>/\.(?:cjs|mjs|js)$/.test(n)).sort();
 const errors=[];
 for(const name of files){const r=spawnSync(process.execPath,['--check',path.join(dir,name)],{encoding:'utf8',windowsHide:true});if(r.status!==0)errors.push(name+': '+(r.stderr||r.error?.message||r.status));}
 assert.deepEqual(errors,[]);
});
