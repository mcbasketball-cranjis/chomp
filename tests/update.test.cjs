const test = require('node:test');
const assert = require('node:assert/strict');
const { newer, expectedAsset, verifiedRelease, verifiedMacRelease, REPO } = require('../electron/update-utils.cjs');

const release = (version, platform, arch) => {
  const name = expectedAsset(platform, arch, version);
  return {
    tag_name: 'v' + version,
    draft: false,
    prerelease: false,
    assets: [{
      name, size: 4000000,
      browser_download_url: `https://github.com/${REPO}/releases/download/v${version}/${name}`
    }]
  };
};

test('semantic version ordering supports prereleases; channel validation controls eligibility', () => {
  assert.equal(newer('v2.1.0', '2.0.0'), true);
  assert.equal(newer('2.1.0', '2.1.0'), false);
  assert.equal(newer('2.0.9', '2.1.0'), false);
  assert.equal(newer('v2.1.1', '2.1.0'), true);
  assert.equal(newer('2.1.0-rc.1', '2.0.0'), true);
  assert.equal(newer('2.1.0-rc.1', '2.1.0'), false);
  assert.equal(verifiedRelease(release('2.1.0-rc.1','darwin','arm64'),'darwin','arm64','2.0.0'),null);
  assert.equal(newer('not-a-version', '2.0.0'), false);
});

test('uses the correct architecture and distribution file', () => {
  assert.equal(expectedAsset('darwin', 'arm64', '2.1.0'), 'Chomp-2.1.0-mac-arm64.dmg');
  assert.equal(expectedAsset('darwin', 'x64', '2.1.0'), 'Chomp-2.1.0-mac-x64.dmg');
  assert.equal(expectedAsset('win32', 'x64', '2.1.0'), 'Chomp-2.1.0-win-x64-Setup.exe');
  assert.equal(expectedAsset('linux', 'x64', '2.1.0'), null);
});

test('only accepts published releases with exact trusted asset URLs', () => {
  const valid = release('2.1.0', 'darwin', 'arm64');
  assert.equal(verifiedRelease(valid, 'darwin', 'arm64', '2.0.0').version, '2.1.0');
  assert.equal(verifiedRelease(valid, 'darwin', 'arm64', '2.1.0'), null);
  assert.equal(verifiedRelease({ ...valid, draft: true }, 'darwin', 'arm64', '2.0.0'), null);
  assert.equal(verifiedRelease({ ...valid, prerelease: true }, 'darwin', 'arm64', '2.0.0'), null);
  assert.equal(verifiedRelease({ ...valid, assets: [] }, 'darwin', 'arm64', '2.0.0'), null);
  assert.equal(verifiedRelease({ ...valid, assets: [{ ...valid.assets[0], browser_download_url: 'https://evil.example/installer.dmg' }] }, 'darwin', 'arm64', '2.0.0'), null);
});

test('macOS update selects exact ZIP for the running CPU and requires GitHub SHA-256 digest', () => {
  for (const arch of ['arm64', 'x64']) {
    const version = '2.1.2';
    const name = `Chomp-${version}-mac-${arch}.zip`;
    const url = `https://github.com/${REPO}/releases/download/v${version}/${name}`;
    const valid = { tag_name: 'v' + version, draft: false, prerelease: false, assets: [
      { name, size: 123456789, digest: 'sha256:' + 'a'.repeat(64), browser_download_url: url }
    ] };
    const found = verifiedMacRelease(valid, arch, '2.1.1');
    assert.equal(found.filename, name);
    assert.equal(found.sha256, 'a'.repeat(64));
    assert.equal(found.size, 123456789);
    assert.equal(verifiedMacRelease(valid, arch === 'arm64' ? 'x64' : 'arm64', '2.1.1'), null);
    assert.equal(verifiedMacRelease(valid, arch, version), null);
    assert.equal(verifiedMacRelease({...valid, draft:true}, arch, '2.1.1'), null);
    assert.equal(verifiedMacRelease({...valid, prerelease:true}, arch, '2.1.1'), null);
    assert.equal(verifiedMacRelease({...valid, assets: [{...valid.assets[0], digest:null}]}, arch, '2.1.1'), null);
    assert.equal(verifiedMacRelease({...valid, assets: [{...valid.assets[0], browser_download_url:'https://evil.example.com/app.zip'}]}, arch, '2.1.1'), null);
  }
});

test('beta releases are opt-in, sorted semantically, never drafts or downgrades',()=>{
 const {selectChannelRelease}=require('../electron/update-utils.cjs');
 const mk=(v,pre=false)=>{const a=release(v,'win32','x64');a.prerelease=pre;a.assets[0].digest='sha256:'+'a'.repeat(64);return a;};
 const candidates=[mk('2.6.0-beta.2',true),mk('2.6.0-beta.10',true),mk('2.5.1'),{...mk('2.7.0-beta.1',true),draft:true},mk('2.8.0-beta.1',false)];
 assert.equal(selectChannelRelease(candidates,'win32','x64','2.5.0','stable').version,'2.5.1');
 assert.equal(selectChannelRelease(candidates,'win32','x64','2.5.0','beta').version,'2.6.0-beta.10');
 assert.equal(selectChannelRelease(candidates,'win32','x64','2.6.0-beta.10','stable'),null);
 assert.equal(selectChannelRelease([...candidates,mk('2.6.0')],'win32','x64','2.6.0-beta.10','stable').version,'2.6.0');
 assert.equal(selectChannelRelease([mk('2.6.0-beta.1',true)],'win32','x64','2.6.0','beta'),null);
});

test('installed beta clients choose verified Mac ZIP and pinned Windows beta feed',()=>{
 const {selectMacChannelRelease,selectWindowsChannelRelease,matchesWindowsUpdate}=require('../electron/update-utils.cjs');
 const version='2.6.0-beta.1',base='https://github.com/'+REPO+'/releases/download/v'+version+'/';
 const asset=name=>({name,size:4000000,digest:'sha256:'+'a'.repeat(64),browser_download_url:base+name});
 const release={tag_name:'v'+version,draft:false,prerelease:true,assets:[asset('Chomp-'+version+'-mac-arm64.zip'),asset('Chomp-'+version+'-win-x64-Setup.exe'),{...asset('beta.yml'),size:300}]};
 assert.equal(selectMacChannelRelease([release],'arm64','2.5.2','stable'),null);
 assert.equal(selectMacChannelRelease([release],'arm64','2.5.2','beta').filename,'Chomp-'+version+'-mac-arm64.zip');
 assert.equal(selectMacChannelRelease([release],'x64','2.5.2','beta'),null);
 assert.equal(selectWindowsChannelRelease([release],'x64','2.5.2','stable'),null);
 const win=selectWindowsChannelRelease([release],'x64','2.5.2','beta');assert.equal(win.feed,base);assert.equal(win.channel,'beta');
 assert.equal(selectWindowsChannelRelease([{...release,assets:release.assets.slice(0,2)}],'x64','2.5.2','beta'),null);
 const info={version,files:[{url:win.filename,sha512:Buffer.alloc(64).toString('base64')}]};
 assert.equal(matchesWindowsUpdate(info,win),true);
 assert.equal(matchesWindowsUpdate({...info,version:'2.7.0'},win),false);
 assert.equal(matchesWindowsUpdate({...info,files:[{...info.files[0],url:'https://example.com/evil.exe'}]},win),false);
});

test('alpha channel is opt-in and semver ranks alpha before beta before RC before stable',()=>{const {normalizeChannel,channelAllowsVersion,selectMacChannelRelease,selectWindowsChannelRelease}=require('../electron/update-utils.cjs');assert.equal(normalizeChannel('alpha'),'alpha');assert.equal(normalizeChannel('invalid'),'stable');for(const channel of ['stable','beta'])assert.equal(channelAllowsVersion('3.0.0-alpha.1',channel),false);for(const v of ['3.0.0-alpha.1','3.0.0-beta.1','3.0.0-rc.1','3.0.0'])assert.equal(channelAllowsVersion(v,'alpha'),true);assert.ok(newer('3.0.0-alpha.10','3.0.0-alpha.2'));assert.ok(newer('3.0.0-beta.1','3.0.0-alpha.99'));assert.ok(newer('3.0.0-rc.1','3.0.0-beta.99'));assert.ok(newer('3.0.0','3.0.0-rc.99'));const version='3.0.0-alpha.1',base='https://github.com/'+REPO+'/releases/download/v'+version+'/';const asset=name=>({name,size:4000000,digest:'sha256:'+'a'.repeat(64),browser_download_url:base+name});const r={tag_name:'v'+version,draft:false,prerelease:true,assets:[asset('Chomp-'+version+'-mac-arm64.zip'),asset('Chomp-'+version+'-win-x64-Setup.exe'),{...asset('alpha.yml'),size:300}]};for(const channel of ['stable','beta']){assert.equal(selectMacChannelRelease([r],'arm64','2.7.0-beta.4',channel),null);assert.equal(selectWindowsChannelRelease([r],'x64','2.7.0-beta.4',channel),null);}assert.equal(selectMacChannelRelease([r],'arm64','2.7.0-beta.4','alpha').version,version);assert.equal(selectWindowsChannelRelease([r],'x64','2.7.0-beta.4','alpha').channel,'alpha');assert.equal(selectWindowsChannelRelease([{...r,assets:r.assets.slice(0,2)}],'x64','2.7.0-beta.4','alpha'),null);});
