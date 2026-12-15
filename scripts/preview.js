// Sample the rendered video at 8 fps. Encode independent opaque WebP frames
// so the repository preview has no FFmpeg WebP encoder dependency.
const fs = require('node:fs')
const { execFileSync } = require('node:child_process')
const { createCanvas } = require('@napi-rs/canvas')
const { findEncoder } = require('../src/encode')
const file = process.argv[2] || 'outputs/zixing/film.mp4'
const w = 576,
  h = 324,
  n = 160,
  bytes = w * h * 4
const raw = execFileSync(
  findEncoder(),
  [
    '-v',
    'error',
    '-i',
    file,
    '-an',
    '-vf',
    'fps=8,scale=576:324:flags=lanczos',
    '-f',
    'rawvideo',
    '-pix_fmt',
    'rgba',
    '-',
  ],
  { maxBuffer: bytes * (n + 1) },
)
if (raw.length !== bytes * n) throw Error('Expected a 20-second film')
const num = (v, len = 3) => {
  const b = Buffer.alloc(len)
  b.writeUIntLE(v, 0, len)
  return b
}
function chunk(id, b) {
  return Buffer.concat([Buffer.from(id), num(b.length, 4), b, Buffer.alloc(b.length % 2)])
}
const size = Buffer.concat([num(w - 1), num(h - 1)])
const list = [
  Buffer.from('WEBP'),
  chunk('VP8X', Buffer.concat([num(2, 4), size])),
  chunk('ANIM', Buffer.alloc(6)),
]
const canvas = createCanvas(w, h),
  c = canvas.getContext('2d'),
  image = c.createImageData(w, h)
for (let i = 0; i < n; i++) {
  image.data.set(raw.subarray(i * bytes, (i + 1) * bytes))
  c.putImageData(image, 0, 0)
  let webp = canvas.toBuffer('image/webp', 65).subarray(12)
  while (webp.length >= 8 && webp.toString('ascii', 0, 4) !== 'VP8 ')
    webp = webp.subarray(8 + Math.ceil(webp.readUInt32LE(4) / 2) * 2)
  if (webp.toString('ascii', 0, 4) !== 'VP8 ') throw Error('Opaque VP8 required')
  list.push(chunk('ANMF', Buffer.concat([Buffer.alloc(6), size, num(125), num(2, 1), webp])))
}
fs.writeFileSync('docs/preview.webp', chunk('RIFF', Buffer.concat(list)))
