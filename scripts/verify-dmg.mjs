import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
import { spawnSync } from 'node:child_process';
if (process.platform !== 'darwin') throw new Error('DMG checks require macOS.');
const arch = process.argv[2] || process.arch;
if (!['x64', 'arm64'].includes(arch)) throw new Error('Expected macOS architecture x64 or arm64.');
const release = path.resolve('release');
const names = await fs.readdir(release);
const dmg = names.find(name => name.endsWith(`-mac-${arch}.dmg`));
if (!dmg) throw new Error(`macOS ${arch} DMG is missing.`);
const archive = dmg.slice(0, -4) + '.zip';
if (!names.includes(archive)) throw new Error(`macOS ${arch} ZIP is missing: ${archive}`);
const mount = await fs.mkdtemp(path.join(os.tmpdir(), `chomp-dmg-${arch}-`));
function run(command, args) {
  const result = spawnSync(command, args, { encoding: 'utf8' });
  if (result.status !== 0) {
    throw new Error(`${command} failed: ${result.stderr || result.stdout || result.error}`);
  }
  return [result.stdout, result.stderr].filter(Boolean).join('\n').trim();
}
run('hdiutil', ['attach', path.join(release, dmg), '-nobrowse', '-readonly', '-mountpoint', mount]);
try {
  if (await fs.readlink(path.join(mount, 'Applications')) !== '/Applications') throw new Error('Applications shortcut is missing from DMG.');
  const binary = path.join(mount, 'Chomp.app', 'Contents', 'MacOS', 'Chomp');
  await fs.access(binary);
  const arches = run('/usr/bin/lipo', ['-archs', binary]).split(/\s+/);
  const binaryArch = arch === 'x64' ? 'x86_64' : 'arm64';
  if (!arches.includes(binaryArch)) throw new Error(`Packaged ${dmg} executable is not ${binaryArch}: ${arches.join(', ')}`);
  // An unsigned Electron bundle can appear "damaged" on a downloaded Mac.
  // Enforce an internally coherent ad-hoc code signature for every distributed DMG.
  // This does NOT establish a trusted developer identity or Apple notarization.
  const app = path.join(mount, 'Chomp.app');
  run('/usr/bin/codesign', ['--verify', '--deep', '--strict', '--verbose=2', app]);
  const signature = run('/usr/bin/codesign', ['-dv', '--verbose=4', app]);
  if (!/Signature=adhoc/i.test(signature)) throw new Error(`Expected ad-hoc signed Chomp app in ${dmg}: ${signature}`);
  const resources = path.join(mount, 'Chomp.app', 'Contents', 'Resources');
  // Icon Composer projects compile into an Assets.car instead of the legacy ICNS.
  // Check the asset catalog and Info.plist so packaging cannot silently ship the old icon.
  const assetCatalog = path.join(resources, 'Assets.car');
  const brand = await fs.readFile(path.join(resources,'mac-brand','chompicon.png'));
  const sourceBrand = await fs.readFile(path.resolve('assets/chompicon.png'));
  const hash = bytes=>createHash('sha256').update(bytes).digest('hex');
  if(!brand.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))||hash(brand)!==hash(sourceBrand))throw Error('Packaged Mac branding PNG does not match the supplied color asset.');
  const glass=path.join(resources,'chomp-glass.node');
  const glassArches=run('/usr/bin/lipo',['-archs',glass]).trim().split(/\s+/);
  if(!glassArches.includes('x86_64')||!glassArches.includes('arm64'))throw Error('Packaged native glass module is missing an architecture.');
  const expectedIconSource=hash(await fs.readFile(path.resolve('assets/chomp.icon.zip')));
  const packagedIconSource=(await fs.readFile(path.join(resources,'mac-brand','icon-source.sha256'),'utf8')).trim();
  if(packagedIconSource!==expectedIconSource)throw Error('Packaged Icon Composer source identity does not match the current artwork archive.');
  const catalogStat = await fs.stat(assetCatalog);
  if (!catalogStat.isFile() || catalogStat.size < 1024) throw new Error(`Packaged ${arch} Icon Composer asset catalog missing or empty.`);
  const iconName = run('/usr/bin/plutil', ['-extract', 'CFBundleIconName', 'raw', '-o', '-', path.join(app, 'Contents', 'Info.plist')]);
  if (!iconName || !/^(Icon|chomp)$/i.test(iconName.trim())) throw new Error(`Native Icon Composer name missing from ${arch} Info.plist: ${iconName}`);
  const inspected=spawnSync('/usr/bin/assetutil',['--info',assetCatalog],{encoding:'utf8',maxBuffer:16*1024*1024});
  if(inspected.status!==0)throw Error('Unable to inspect compiled icon catalog: '+inspected.stderr);
  const catalogEntries=JSON.parse(inspected.stdout);
  if(!Array.isArray(catalogEntries)||!catalogEntries.some(entry=>typeof entry.Name==='string'&&entry.Name.toLowerCase()===iconName.trim().toLowerCase()))throw Error('The compiled catalog does not contain the registered application icon.');
  console.log(`PASS: ${arch} DMG and ZIP present, ad-hoc code signature valid, architecture and Icon Composer asset catalog verified.`);
  if (process.arch !== arch) console.log(`NOTE: ${arch} build statically verified only; runtime testing requires ${arch} hardware.`);
} finally {
  run('hdiutil', ['detach', mount]);
  await fs.rmdir(mount);
}
