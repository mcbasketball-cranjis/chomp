'use strict';
// Safe local video publication shared by the bundled FFmpeg engine.
const fs = require('node:fs/promises');
const { constants } = require('node:fs');
const path = require('node:path');
const { safeStem } = require('./files.cjs');

const videoSupported = /\.(mp4|m4v|mov|mkv|webm|avi|mpg|mpeg|m2v|ts|mts|m2ts|3gp|3g2|ogv|flv|wmv|asf|vob|mxf|gif)$/i;
const { OUTPUT_FORMATS, QUALITY } = require('./ffmpeg.cjs');
const VIDEO_LIMIT = 16 * 1024 * 1024 * 1024;

async function uniqueVideoTarget(directory, sourceName, extension, replaceStem = false) {
  const stem = replaceStem ? safeStem(sourceName) : safeStem(sourceName) + '-compressed';
  for (let number = 0; number < 10000; number++) {
    const name = stem + (number ? ' (' + number + ')' : '') + '.' + extension;
    const target = path.join(directory, name);
    try {
      await fs.lstat(target);
    } catch (error) {
      if (error.code === 'ENOENT') return target;
      throw error;
    }
  }
  throw new Error('Too many videos with the same name.');
}
async function processVideo({ entry, directory, format, preset,
  copiedOriginal = null, copySnapshot = null, verifySource, onProgress = () => {},
  onJob = () => {}, encodeVideo, codec, exactTarget=null }) {
  const settings = { format, preset, codec };
  if (!Object.hasOwn(OUTPUT_FORMATS,format) || !OUTPUT_FORMATS[format].includes(codec) || !Object.hasOwn(QUALITY,preset))
    throw new Error('Unsupported video settings.');
  if (typeof encodeVideo !== 'function') throw new Error('FFmpeg engine unavailable.');
  const source = entry.path;
  if (!videoSupported.test(source)) throw new Error('Unsupported video format.');
  await verifySource();
  const destination = await fs.realpath(directory);
  const target = exactTarget || (copiedOriginal && path.extname(copiedOriginal).slice(1).toLowerCase() === format
    ? copiedOriginal
    : await uniqueVideoTarget(destination, copiedOriginal ? path.basename(copiedOriginal) : path.basename(source), format, !!copiedOriginal));
  if(exactTarget&&path.dirname(exactTarget)!==destination)throw Error('Invalid video output path.');
  // Encode into a fresh private directory, using a filename that does not exist.
  // FFmpeg creates the temporary output; final publication is no-clobber.
  const tempDirectory=await fs.mkdtemp(path.join(destination,'.chomp-video-'));
  const temporary=path.join(tempDirectory,'encoded.'+format);
  try {
    const job = encodeVideo(source, temporary, settings, onProgress);
    onJob(job);
    await job.promise;
    const result = await fs.lstat(temporary);
    if (!result.isFile() || result.isSymbolicLink() || result.size <= 0)
      throw new Error('FFmpeg produced no video output.');
    await verifySource();
    if (copiedOriginal && target === copiedOriginal) {
      const stat = await fs.lstat(copiedOriginal);
      if (!stat.isFile() || stat.isSymbolicLink() || !copySnapshot ||
          ['size','mtimeMs','ino','dev'].some(key => stat[key] !== copySnapshot[key]))
        throw new Error('Copied video changed while encoding; it was not replaced.');
      await fs.rename(temporary, target);
    } else {
      // Hard-link publication is atomic and fails rather than overwriting a collision.
      let final = target, done = false;
      for (let attempt = 0; attempt < 10000; attempt++) {
        try { await fs.link(temporary, final); done = true; break; }
        catch (error) {
          if (['ENOTSUP','EOPNOTSUPP','EPERM','EXDEV'].includes(error.code)) {
            // FAT/exFAT drives may not support hard links. Exclusive copy still
            // refuses to overwrite files owned by another process.
            try {
              await fs.copyFile(temporary, final, constants.COPYFILE_EXCL);
              if ((await fs.stat(final)).size !== result.size)
                throw new Error('Video output copy was incomplete.');
              done = true; break;
            } catch (copyError) {
              // A failed exclusive copy must never delete an unrelated destination.
              if (copyError.code !== 'EEXIST') throw copyError;
            }
          } else if (error.code !== 'EEXIST') throw error;
          if(exactTarget)throw Error('That filename already exists. Export again with a different name; existing files are protected.');
          final = await uniqueVideoTarget(destination,
            copiedOriginal ? path.basename(copiedOriginal) : path.basename(source), format, !!copiedOriginal);
        }
      }
      if (!done) throw new Error('Could not reserve a unique output filename.');
      if (copiedOriginal) {
        // Existing untouched copy can be removed only after final video exists.
        const stat = await fs.lstat(copiedOriginal);
        if (!stat.isFile() || stat.isSymbolicLink() || !copySnapshot ||
            ['size','mtimeMs','ino','dev'].some(key => stat[key] !== copySnapshot[key]))
          throw new Error('Copied source video changed; the completed output was kept.');
        await fs.unlink(copiedOriginal);
      }
      return { filename: path.basename(final), path: final, size: result.size };
    }
    return { filename: path.basename(target), path: target, size: result.size };
  } finally {
    onJob(null);
    await fs.rm(tempDirectory,{recursive:true,force:true}).catch(() => {});
  }
}
module.exports = { videoSupported, VIDEO_LIMIT, uniqueVideoTarget, processVideo };
