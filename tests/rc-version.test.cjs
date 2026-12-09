'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {newer,expectedAsset,selectChannelRelease}=require('../electron/update-utils.cjs');
test('RC versions rank above beta and below final; invalid versions are rejected',()=>{
assert.equal(newer('2.6.0-rc.1','2.6.0-beta.12'),true);assert.equal(newer('2.6.0-beta.99','2.6.0-rc.1'),false);assert.equal(newer('2.6.0','2.6.0-rc.1'),true);assert.equal(newer('2.6.0-rc.2','2.6.0-rc.1'),true);assert.equal(newer('2.6.0-rc.0','2.5.2'),false);assert.equal(newer('2.6.0-rc.01','2.5.2'),false);
assert.equal(expectedAsset('darwin','arm64','2.6.0-rc.1'),'Chomp-2.6.0-rc.1-mac-arm64.dmg');
const filename='Chomp-2.6.0-rc.1-win-x64-Setup.exe';const r={tag_name:'v2.6.0-rc.1',draft:false,prerelease:true,assets:[{name:filename,size:1024,digest:'sha256:'+'a'.repeat(64),browser_download_url:'https://github.com/mcbasketball-cranjis/chomp/releases/download/v2.6.0-rc.1/'+filename}]};
assert.equal(selectChannelRelease([r],'win32','x64','2.6.0-beta.12','beta').version,'2.6.0-rc.1');assert.equal(selectChannelRelease([r],'win32','x64','2.5.2','stable'),null);assert.equal(selectChannelRelease([{...r,prerelease:false}],'win32','x64','2.5.2','stable'),null);
});

test('complete RC1 migration release list selects maintenance update instead of the original RC',()=>{
const {selectMacChannelRelease,selectWindowsChannelRelease}=require('../electron/update-utils.cjs');
const release=version=>({tag_name:'v'+version,draft:false,prerelease:true,assets:['Chomp-'+version+'-mac-arm64.zip','Chomp-'+version+'-mac-x64.zip','Chomp-'+version+'-win-x64-Setup.exe','beta.yml'].map(name=>({name,size:name==='beta.yml'?449:235000000,digest:'sha256:'+'a'.repeat(64),browser_download_url:'https://github.com/mcbasketball-cranjis/chomp/releases/download/v'+version+'/'+name}))});
const versions=['2.6.0-beta.14','2.6.0-rc.1','2.6.0-beta.13','2.6.0-rc.2','2.6.0-beta.12'],releases=versions.map(release);
for(const installed of versions.filter(v=>v!=='2.6.0-rc.2')){for(const arch of ['arm64','x64']){assert.equal(selectMacChannelRelease(releases,arch,installed,'beta')?.version,'2.6.0-rc.2');assert.equal(selectMacChannelRelease(releases,arch,installed,'stable'),null);}assert.equal(selectWindowsChannelRelease(releases,'x64',installed,'beta')?.version,'2.6.0-rc.2');assert.equal(selectWindowsChannelRelease(releases,'x64',installed,'stable'),null);}
assert.equal(selectWindowsChannelRelease(releases,'x64','2.6.0-rc.2','beta'),null);assert.equal(selectMacChannelRelease(releases,'arm64','2.6.0-rc.2','beta'),null);
});
