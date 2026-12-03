const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { videoSupported, VIDEO_LIMIT, processVideo } = require('../electron/video.cjs');
const { scanFolder, prepareBatch, fingerprint, verifyFile } = require('../electron/folders.cjs');

async function withFixture(run) {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'chomp-video-test-'));
  const source = path.join(temp, 'source'), destination = path.join(temp, 'output');
  await fs.mkdir(source); await fs.mkdir(destination);
  const file = path.join(source, 'clip.mov');
  await fs.writeFile(file, Buffer.from('synthetic-video-fixture-no-real-media'));
  const snapshot = fingerprint(await fs.lstat(file));
  // Mirror the importer's canonical paths: /var on macOS and Windows case aliases can differ from realpath.
  const entry = { path: await fs.realpath(file), snapshot, relative: 'clip.mov' };
  try { await run({ temp, source, destination, entry, file }); }
  finally { await fs.rm(temp, { recursive: true, force: true }); }
}

function fakeEncode({ fail = false, delay = 0, onEncode = () => {} } = {}) {
  return (_source, output, _settings, onProgress) => {
    let timer, rejectJob;
    const promise = new Promise((resolve, reject) => {
      rejectJob = reject;
      timer = setTimeout(async () => {
        try {
          await fs.writeFile(output, Buffer.from('smaller synthetic encoded video'));
          onEncode(output);
          onProgress(51.25);
          if(fail) throw new Error('FFmpeg encoding failed.');
          onProgress(100); resolve();
        } catch(error) { reject(error); }
      }, delay);
    });
    return {promise,cancel(){clearTimeout(timer);rejectJob(new Error('Video compression canceled.'));}};
  };
}

test('video imports accept video extensions and enforce the input limit', () => {
  assert.equal(videoSupported.test('clip.MOV'), true);
  assert.equal(videoSupported.test('photo.png'), false);
  assert.equal(VIDEO_LIMIT, 16*1024*1024*1024);
});

test('video publication requires a valid codec, preset and FFmpeg encoder', async () => {
  for(const options of [{format:'mp4',codec:'vp9',preset:'balanced'},{format:'__proto__',codec:'h264',preset:'balanced'},{format:'mp4',codec:'h264',preset:'--help'}])
    await assert.rejects(processVideo(options),/Unsupported video settings/);
  await assert.rejects(processVideo({format:'mp4',codec:'h264',preset:'balanced'}),/FFmpeg engine unavailable/);
});

test('video file export publishes unique names and preserves untouched source', async () =>
  withFixture(async ({entry,destination,file}) => {
    const progress = [];
    const input = await fs.readFile(file);
    const result = await processVideo({
      codec:'h264',entry,directory:destination,preset:'balanced',format:'mp4',
      verifySource:()=>verifyFile(entry),onProgress:value=>progress.push(value),
      encodeVideo:fakeEncode()
    });
    assert.equal(result.filename,'clip-compressed.mp4');
    assert.equal((await fs.readFile(result.path)).toString(),'smaller synthetic encoded video');
    assert.deepEqual(await fs.readFile(file),input);
    assert.ok(progress.some(p=>p>=51));
    const next=await processVideo({
      codec:'h264',entry,directory:destination,preset:'quality',format:'mp4',
      verifySource:()=>verifyFile(entry),encodeVideo:fakeEncode()
    });
    assert.equal(next.filename,'clip-compressed (1).mp4');
    assert.equal((await fs.readdir(destination)).length,2,'temporary outputs are removed');
  }));

test('duplicated folders include video files and replace their copied version safely',async()=>
  withFixture(async ({source,destination,file})=>{
    const original=await fs.readFile(file);
    const root=await scanFolder(source);
    assert.equal(root.images,0);assert.equal(root.videos,1);
    assert.equal(root.entries.filter(e=>e.video).length,1);
    const batch=await prepareBatch([root],destination,'copy');
    const entry=root.entries.find(e=>e.video);
    const copiedOriginal=path.join(batch.paths[0],entry.relative);
    const result=await processVideo({
      codec:'h264',entry,directory:batch.paths[0],
      format:'mkv',preset:'small', copiedOriginal,
      copySnapshot:batch.copySnapshots.get(copiedOriginal),
      verifySource:()=>verifyFile(entry),encodeVideo:fakeEncode()
    });
    assert.equal(path.basename(result.path),'clip.mkv');
    await assert.rejects(fs.stat(copiedOriginal),{code:'ENOENT'});
    assert.deepEqual(await fs.readFile(file),original);
    assert.ok((await fs.stat(result.path)).size>0);
  }));

test('cancellation deletes partial outputs and retains copied input',async()=>
  withFixture(async ({entry,destination})=>{
    const original=await fs.readFile(entry.path);
    let active, started;
    const ready=new Promise(resolve=>{started=resolve;});
    const encoding=processVideo({
      codec:'h264',entry,directory:destination,
      format:'mp4',preset:'balanced',
      verifySource:()=>verifyFile(entry),
      onJob:job=>{if(job){active=job;started();}},
      encodeVideo:fakeEncode({delay:100})
    });
    await ready;
    assert.ok(active);
    active.cancel();
    await assert.rejects(encoding,/canceled/);
    assert.deepEqual(await fs.readdir(destination),[]);
    assert.deepEqual(await fs.readFile(entry.path),original);
  }));

test('video export refuses stale source and cleans temp file after encode',async()=>
  withFixture(async ({entry,destination})=>{
    await assert.rejects(processVideo({
      codec:'h264',entry,directory:destination,
      format:'mp4',preset:'balanced',verifySource:()=>verifyFile(entry),
      encodeVideo:fakeEncode({onEncode:()=>{entry.snapshot.mtimeMs=-123;}})
    }),/Source changed/);
    assert.deepEqual(await fs.readdir(destination),[]);
  }));
