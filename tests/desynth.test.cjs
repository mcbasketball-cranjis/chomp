const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');
const { createDesynthService, pngInfo } = require('../electron/desynth.cjs');
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR4sAAAAASUVORK5CYII=', 'base64');

async function fixture(t, body) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'chomp-desynth-test-'));
  t.after(() => fs.rm(dir, { recursive:true, force:true }));
  const script = path.join(dir, 'desynth.py');
  await fs.writeFile(script, body);
  return { dir, script };
}
test('checks PNG dimensions and rejects invalid headers', () => {
  assert.deepEqual(pngInfo(png), {width:1,height:1});
  assert.throws(() => pngInfo(Buffer.alloc(33)), /PNG/);
});
test('requires an explicit installation and rejects unsupported formats', async t => {
  const service = createDesynthService();
  assert.deepEqual(service.status(), {configured:false});
  await assert.rejects(service.processImage({bytes:png,format:'png'}), /Connect/);
  const {script} = await fixture(t, '');
  await service.configure(script, process.execPath);
  assert.deepEqual(service.status(), {configured:true});
  await assert.rejects(service.processImage({bytes:png,format:'svg'}), /raster/);
});
test('rejects missing and invalid script selections', async t => {
  const service = createDesynthService();
  const {dir} = await fixture(t, '');
  await assert.rejects(service.configure(path.join(dir,'other.py'),process.execPath), /Select/);
});

function fakeEngine(options = {}) {
  return createDesynthService({
    ...options,
    // Use a real subprocess with a synthetic script, adapting Python's -u
    // flag. No model, network, shell or platform-dependent Python install.
    spawnProcess: (exe, args, opts) => spawn(exe, args.slice(1), opts)
  });
}
test('processes a local copy and cleans only the job-owned output', async t => {
  const {dir,script} = await fixture(t, "const fs=require('node:fs');const path=require('node:path');const input=process.argv[2];const stem=path.parse(input).name;fs.copyFileSync(input,path.join(__dirname,'out',stem+'_desynth_mock.png'));");
  const service = fakeEngine();
  await service.configure(script,process.execPath);
  await fs.mkdir(path.join(dir,'out'));
  await fs.writeFile(path.join(dir,'out','unrelated.png'),png);
  const result = await service.processImage({bytes:png,format:'png'});
  assert.equal(result.width,1);
  assert.equal(result.height,1);
  assert.deepEqual(Buffer.from(result.bytes),png);
  assert.deepEqual(await fs.readdir(path.join(dir,'out')),['unrelated.png']);
});
test('subprocess failure and cancellation release the service for retry', async t => {
  const {dir,script} = await fixture(t, "process.stderr.write('mock failure');process.exit(7);");
  const service = fakeEngine();
  await service.configure(script,process.execPath);
  await assert.rejects(service.processImage({bytes:png,format:'png'}),/mock failure/);
  await fs.writeFile(script,"setInterval(()=>{},1000);");
  const pending=service.processImage({bytes:png,format:'png'});
  await assert.rejects(service.processImage({bytes:png,format:'png'}),/Another/);
  service.cancel();
  await assert.rejects(pending,/stopped/);
  assert.deepEqual(await fs.readdir(path.join(dir,'out')),[]);
  await fs.writeFile(script,"process.exit(0);");
  await assert.rejects(service.processImage({bytes:png,format:'png'}),/exactly one/);
});
test('times out a running subprocess and removes temporary output', async t => {
  const {dir,script}=await fixture(t,"setInterval(()=>{},1000);");
  const service=fakeEngine({timeoutMs:150});
  await service.configure(script,process.execPath);
  await assert.rejects(service.processImage({bytes:png,format:'png'}),/timed out/);
  assert.deepEqual(await fs.readdir(path.join(dir,'out')),[]);
});
