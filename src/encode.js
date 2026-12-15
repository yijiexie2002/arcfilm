const { spawn, spawnSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const { pipeline } = require('node:stream/promises')
const { randomUUID } = require('node:crypto')

function findEncoder() {
  const candidates = [process.env.FFMPEG_PATH || 'ffmpeg']
  if (!process.env.FFMPEG_PATH) {
    try {
      candidates.push(require('@ffmpeg-installer/ffmpeg').path)
    } catch {}
  }
  for (const cmd of candidates) {
    if (spawnSync(cmd, ['-version'], { stdio: 'ignore', windowsHide: true }).status === 0)
      return cmd
  }
  throw Error('需要带 libx264 的 FFmpeg。请安装 ffmpeg，或设置 FFMPEG_PATH。')
}
function probe(bin, args, opts = {}) {
  const r = spawnSync(bin, ['-v', 'error', '-nostdin', ...args], {
    windowsHide: true,
    timeout: 30000,
    ...opts,
  })
  if (r.error || r.status !== 0)
    throw Error(r.error?.message || r.stderr.toString().trim() || '无法读取音轨。')
  return r.stdout
}
const localFile = (file) => ['-protocol_whitelist', 'file', '-i', path.resolve(file)]
function hashAudio(bin, file) {
  return probe(bin, [
    ...localFile(file),
    '-map',
    '0:a:0',
    '-c',
    'copy',
    '-f',
    'hash',
    '-hash',
    'sha256',
    '-',
  ])
    .toString()
    .trim()
}
function checkLength(bin, file, seconds) {
  // Copy only a self-contained track. A few AAC padding samples are normal.
  const buf = probe(
    bin,
    [
      ...localFile(file),
      '-map',
      '0:a:0',
      '-ac',
      '1',
      '-ar',
      '8000',
      '-t',
      String(seconds + 0.2),
      '-f',
      's16le',
      '-',
    ],
    { maxBuffer: Math.round((seconds + 1) * 16000) },
  )
  if (buf.length / 16000 > seconds + 0.1)
    throw Error('--copy-audio 要求音轨与片长相符，允许多出 0.1 秒编码尾音。去掉此参数可截取配乐。')
}

async function encode({ bin, video, film, width, music, copyAudio, results }, frames) {
  const seconds = film.totalFrames / film.fps
  const args = [
    '-nostdin',
    '-v',
    'error',
    '-f',
    'rawvideo',
    '-framerate',
    String(film.fps),
    '-pixel_format',
    'rgba',
    '-video_size',
    width + 'x' + (width * 9) / 16,
    '-i',
    'pipe:0',
  ]
  if (music) args.push(...localFile(music))
  args.push(
    '-map',
    '0:v:0',
    '-map_metadata',
    '-1',
    '-map_chapters',
    '-1',
    '-vf',
    'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,noise=c0s=2:c0f=t+u',
    '-c:v',
    'libx264',
    '-threads',
    '6',
    '-crf',
    width >= 1920 ? '14.5' : '17',
    '-preset',
    width >= 1920 ? 'medium' : 'veryfast',
    '-colorspace',
    'bt709',
    '-color_trc',
    'bt709',
    '-color_primaries',
    'bt709',
  )
  if (music) {
    args.push('-map', '1:a:0', '-metadata:s:a:0', 'handler_name=Sound')
    if (copyAudio) {
      checkLength(bin, music, seconds)
      args.push('-c:a', 'copy')
      if (probe(bin, ['-h', 'muxer=mp4']).includes('movie_timescale'))
        args.push('-movie_timescale', '48000')
    } else
      args.push('-af', 'atrim=duration=' + seconds, '-c:a', 'aac', '-b:a', '256k', '-ar', '48000')
  } else args.push('-an')
  const partial = video + '.' + randomUUID() + '.mp4'
  args.push('-metadata', 'title=' + film.title, '-movflags', '+faststart', partial)
  const child = spawn(bin, args, { stdio: ['pipe', 'ignore', 'pipe'], windowsHide: true })
  let errors = ''
  child.stderr.on('data', (s) => {
    errors = (errors + s).slice(-3000)
  })
  const done = new Promise((resolve, reject) => {
    child.once('error', reject)
    child.once('close', (code) =>
      code === 0 ? resolve() : reject(Error(errors.trim() || 'FFmpeg 编码失败。')),
    )
  })
  try {
    const [io, out] = await Promise.allSettled([pipeline(frames, child.stdin), done])
    if (io.status === 'rejected' && io.reason.code !== 'EPIPE') throw io.reason
    if (out.status === 'rejected') throw out.reason
    if (io.status === 'rejected') throw io.reason
    if (copyAudio && hashAudio(bin, music) !== hashAudio(bin, partial))
      throw Error('复用音轨时数据校验失败。')
    if (results?.masks)
      results.check = await require('./verify').verify(bin, partial, width, film, results.masks)
    fs.renameSync(partial, video)
  } finally {
    fs.rmSync(partial, { force: true })
  }
}
module.exports = { findEncoder, hashAudio, encode }
