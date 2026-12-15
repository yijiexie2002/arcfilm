'use strict'
const fs = require('node:fs')
const path = require('node:path')
const { loadImage } = require('@napi-rs/canvas')

// The byte decoder can misclassify PNGs whose caBX metadata contains <svg.
// Use only absolute paths to existing local raster files. Never rewrite provenance.
async function readImage(file) {
  const local = path.resolve(file)
  if (!fs.lstatSync(local).isFile()) throw Error('图片必须是普通文件。')
  const bytes = fs.readFileSync(local)
  const raster =
    bytes.toString('hex', 0, 8) === '89504e470d0a1a0a' ||
    bytes.toString('hex', 0, 3) === 'ffd8ff' ||
    (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP')
  if (!raster) throw Error('需要 PNG、JPEG 或 WebP 图片。')
  const img = await loadImage(local)
  if (!img.width || !img.height) throw Error('图片为空。')
  return { img, bytes }
}
module.exports = { readImage }
