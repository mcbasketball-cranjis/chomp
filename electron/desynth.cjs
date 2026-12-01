const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { randomUUID } = require('node:crypto');
const { spawn } = require('node:child_process');

const RASTER = new Set(['jpg', 'png', 'webp', 'avif']);
const MAX_BYTES = 512 * 1024 * 1024;
const PNG_MAGIC = Buffer.from([137,80,78,71,13,10,26,10]);

async function validateInstallation(script, python) {
  if (!path.isAbsolute(script) || path.basename(script).toLowerCase() !== 'desynth.py' ||
      !path.isAbsolute(python)) throw new Error('Select the local DeSynth script and Python executable.');
  if (!(await fs.stat(script)).isFile() || !(await fs.stat(python)).isFile())
    throw new Error('DeSynth or Python was not found.');
  if (process.platform === 'win32' && path.extname(python).toLowerCase() !== '.exe')
    throw new Error('Select a Python .exe, not a command or batch file.');
  return { script, python };
}

function pngInfo(bytes) {
  if (bytes.length < 33 || !bytes.subarray(0,8).equals(PNG_MAGIC) ||
      bytes.readUInt32BE(8) !== 13 || bytes.toString('ascii',12,16) !== 'IHDR')
    throw new Error('DeSynth did not produce a valid PNG header.');
  const width = bytes.readUInt32BE(16), height = bytes.readUInt32BE(20);
  if (!width || !height || width * height > 160_000_000)
    throw new Error('DeSynth output exceeds the supported image dimensions.');
  return { width, height };
}

// Run only a user-selected, locally installed copy. No shell, no arbitrary
// renderer arguments, no bundled upstream source, weights or Python runtime.
function createDesynthService({ timeoutMs = 60 * 60 * 1000, spawnProcess = spawn } = {}) {
  let installation = null, active = null;
  async function configure(script, python) {
    if (active) throw new Error('Finish the current DeSynth job first.');
    installation = await validateInstallation(script, python);
    return status();
  }
  function status() { return { configured: !!installation }; }
  function cancel() {
    if (!active) return;
    active.cancelled = true;
    active.child?.kill('SIGKILL');
  }
  async function processImage({ bytes, format }) {
    if (!installation) throw new Error('Connect a local DeSynth installation first.');
    if (active) throw new Error('Another DeSynth image is processing.');
    if (!RASTER.has(format) || !(bytes instanceof Uint8Array) ||
        !bytes.byteLength || bytes.byteLength > MAX_BYTES)
      throw new Error('DeSynth requires a supported still raster image under 512 MB.');
    const job = { cancelled: false, child: null };
    active = job;
    let temp, out, prefix;
    try {
      const { script, python } = await validateInstallation(installation.script, installation.python);
      const root = path.dirname(await fs.realpath(script));
      const resolvedScript = await fs.realpath(script);
      out = path.join(root, 'out');
      await fs.mkdir(out, { recursive: true });
      if ((await fs.lstat(out)).isSymbolicLink() || await fs.realpath(out) !== out)
        throw new Error('DeSynth output must be a regular local folder.');
      temp = await fs.mkdtemp(path.join(os.tmpdir(), 'chomp-desynth-'));
      const stem = 'chomp-' + randomUUID();
      prefix = stem + '_desynth';
      const input = path.join(temp, stem + '.' + format);
      await fs.writeFile(input, bytes, { flag: 'wx', mode: 0o600 });
      if (job.cancelled) throw new Error('DeSynth stopped.');
      await new Promise((resolve, reject) => {
        let tail = '', timedOut = false;
        const child = spawnProcess(python, ['-u', resolvedScript, input], {
          cwd: root, shell: false, windowsHide: true, stdio: ['ignore', 'ignore', 'pipe']
        });
        job.child = child;
        child.stderr.on('data', chunk => { tail = (tail + chunk.toString()).slice(-2000); });
        const timer = setTimeout(() => { timedOut = true; child.kill('SIGKILL'); }, timeoutMs);
        child.once('error', error => { clearTimeout(timer); reject(error); });
        child.once('close', code => {
          clearTimeout(timer);
          if (job.cancelled) reject(new Error('DeSynth stopped.'));
          else if (timedOut) reject(new Error('DeSynth timed out.'));
          else if (code !== 0) reject(new Error('DeSynth failed: ' + (tail.trim() || 'exit ' + code)));
          else resolve();
        });
      });
      if (job.cancelled) throw new Error('DeSynth stopped.');
      const results = (await fs.readdir(out)).filter(name => name.startsWith(prefix + '_') && name.endsWith('.png'));
      if (results.length !== 1) throw new Error('DeSynth did not return exactly one output image.');
      const target = path.join(out, results[0]);
      const stat = await fs.lstat(target);
      if (!stat.isFile() || stat.isSymbolicLink() || stat.size > MAX_BYTES)
        throw new Error('Invalid DeSynth output file.');
      const result = await fs.readFile(target);
      const info = pngInfo(result);
      if (job.cancelled) throw new Error('DeSynth stopped.');
      return { bytes: new Uint8Array(result), ...info };
    } finally {
      try {
        if (out && prefix) {
          const names = await fs.readdir(out).catch(() => []);
          for (const name of names.filter(n => n.startsWith(prefix + '_') && n.endsWith('.png')))
            await fs.unlink(path.join(out, name)).catch(() => {});
        }
        if (temp) await fs.rm(temp, { recursive: true, force: true });
      } finally { active = null; }
    }
  }
  return { configure, status, cancel, processImage };
}
module.exports = { createDesynthService, pngInfo, RASTER };
