const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { createDesynthService, pngInfo } = require('../electron/desynth.cjs');
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR4sAAAAASUVORK5CYII=', 'base64');

async function fixture(t, body) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'chomp-desynth-test-'));
  t.after(() => fs.rm(dir, { recursive:true, force:true }));
  const script = path.join(dir, 'desynth.py');
  await fs.writeFile(script, body);
  // Node is a stand-in for the external interpreter; a small wrapper makes
  // its argv compatible with the Python -u invocation in the service.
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
