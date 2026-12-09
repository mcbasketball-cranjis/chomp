'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {newer,expectedAsset,selectChannelRelease}=require('../electron/update-utils.cjs');
test('RC versions rank above beta and below final; invalid versions are rejected',()=>{
assert.equal(newer('2.6.0-rc.1','2.6.0-beta.12'),true);assert.equal(newer('2.6.0-beta.99','2.6.0-rc.1'),false);assert.equal(newer('2.6.0','2.6.0-rc.1'),true);assert.equal(newer('2.6.0-rc.2','2.6.0-rc.1'),true);assert.equal(newer('2.6.0-rc.0','2.5.2'),false);assert.equal(newer('2.6.0-rc.01','2.5.2'),false);
assert.equal(expectedAsset('darwin','arm64','2.6.0-rc.1'),'Chomp-2.6.0-rc.1-mac-arm64.dmg');
const filename='Chomp-2.6.0-rc.1-win-x64-Setup.exe';const r={tag_name:'v2.6.0-rc.1',draft:false,prerelease:true,assets:[{name:filename,size:1024,digest:'sha256:'+'a'.repeat(64),browser_download_url:'https://github.com/mcbasketball-cranjis/chomp/releases/download/v2.6.0-rc.1/'+filename}]};
assert.equal(selectChannelRelease([r],'win32','x64','2.6.0-beta.12','beta').version,'2.6.0-rc.1');assert.equal(selectChannelRelease([r],'win32','x64','2.5.2','stable'),null);assert.equal(selectChannelRelease([{...r,prerelease:false}],'win32','x64','2.5.2','stable'),null);
});
