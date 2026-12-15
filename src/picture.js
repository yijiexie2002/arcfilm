const fs = require('node:fs')
const { createHash } = require('node:crypto')
const { createCanvas } = require('@napi-rs/canvas')
const { camera } = require('./camera')
const { arc, calibrate, viewport } = require('./compose')
const { stage } = require('./stage')
const { study } = require('./draft')
const { pictures, imagePath } = require('./project')
const { chooseInk } = require('./typography')
const originals = require('../examples/zixing/film.json').shots
function plateId(s, bytes) {
  if (
    !s.plate ||
    originals[s.plate - 1]?.sha256 !== createHash('sha256').update(bytes).digest('hex')
  )
    return 0
  return s.plate
}
function guide(c) {
  c.save()
  c.beginPath()
  for (let x = 0; x <= 1920; x += 4) c.lineTo(x, arc(x))
  for (const [color, width] of [
    ['#111e2799', 9],
    ['#33ffe6', 4],
  ]) {
    c.strokeStyle = color
    c.lineWidth = width
    c.stroke()
  }
  c.restore()
}
// Sample the solid interior of the actual glyphs for decoded-frame verification.
function mask(c, width, draw) {
  c.save()
  c.resetTransform()
  c.clearRect(0, 0, width, (width * 9) / 16)
  c.restore()
  draw()
  const a = c.getImageData(0, 0, width, (width * 9) / 16).data
  const samples = []
  for (let i = 0; i < a.length; i += 4)
    if (a[i + 3] >= 210)
      samples.push([i / 4, 0.2126 * a[i] + 0.7152 * a[i + 1] + 0.0722 * a[i + 2]])
  if (!samples.length) throw Error('题字没有有效像素，请检查字体。')
  const stride = Math.max(1, Math.floor(samples.length / 600))
  return samples.filter((_, i) => i % stride === 0)
}
async function* picture({ film, dir, width, cues, proof, draft, faces, results }) {
  const h = (width * 9) / 16,
    frame = createCanvas(width, h),
    c = frame.getContext('2d')
  const first = createCanvas(width, h),
    opening = first.getContext('2d')
  const glyph = createCanvas(width, h).getContext('2d')
  for (const ctx of [c, glyph]) ctx.scale(width / 1920, width / 1920)
  const art = stage(c, faces, film),
    letters = stage(glyph, faces, film)
  const cuts = pictures(cues),
    [, brand, loop] = cuts.slice(-3)
  const grid = createCanvas(2400, Math.ceil(film.shots.length / 5) * 271 - 1),
    ct = grid.getContext('2d')
  const overlay = createCanvas(grid.width, grid.height),
    gc = overlay.getContext('2d')
  for (const ctx of [ct, gc]) {
    ctx.fillStyle = '#10191d'
    ctx.fillRect(0, 0, grid.width, grid.height)
    ctx.imageSmoothingQuality = 'high'
  }
  results.lenses = []
  results.masks = []
  let previous, initial
  for (const [i, cut] of cuts.entries()) {
    const { frame: start, stop } = cut
    const sample =
      cut.accent != null
        ? Math.min(stop - 1, cut.accent + Math.round(0.35 * (stop - cut.accent)))
        : Math.floor((start + stop) / 2)
    const sh = film.shots[i] ? { ...film.shots[i] } : null
    let photo,
      id = 0
    if (sh) {
      const file = imagePath(dir, sh)
      const missing = draft && !fs.existsSync(file)
      let img
      if (missing) {
        img = study(i)
        sh.curve = [0.5, 0.15, 0.15, 0]
        sh.effect = 'none'
        delete sh.plate
      } else {
        try {
          const loaded = await require('./images').readImage(file)
          img = loaded.img
          id = plateId(sh, loaded.bytes)
        } catch {
          throw Error('第 ' + (i + 1) + ' 镜无法解码，请检查 ' + sh.image)
        }
        if (img.width < 2 || img.height < 2) throw Error('图片尺寸太小 ' + sh.image)
        if (sh.plate && !id) {
          sh.ink = 'auto'
          delete sh.shade
        }
      }
      const cropped = !id && Math.abs(((img.width / img.height) * 9) / 16 - 1) > 0.025
      if (!id) img = viewport(img)
      if (!missing && !proof && !draft && !id) {
        const thumb = createCanvas(80, 45).getContext('2d')
        thumb.drawImage(img, 0, 0, 80, 45)
        const a = thumb.getImageData(0, 0, 80, 45).data
        let lo = 255,
          hi = 0,
          opaque = 0
        for (let k = 0; k < a.length; k += 4) {
          const l = 0.2126 * a[k] + 0.7152 * a[k + 1] + 0.0722 * a[k + 2]
          lo = Math.min(l, lo)
          hi = Math.max(l, hi)
          opaque += a[k + 3] === 255
        }
        if (hi - lo < 10 || opaque < 0.95 * 80 * 45)
          throw Error('画面空白或透明，请检查 ' + sh.image)
      }
      const cal = calibrate(img, sh, id)
      if (cropped) cal.warning = '已等比居中裁为 16∶9，请复查主体与题字安全区。' + cal.warning
      if (sh.plate && !id) {
        cal.warning = '原图已变化，专用运动已关闭。' + cal.warning
      }
      results.lenses.push({ image: sh.image, frame: start, sample, missing, ...cal })
      if (cal.warning)
        console.warn(
          '第 ' +
            (i + 1) +
            ' 张 ' +
            sh.caption +
            '（' +
            sh.image +
            '）应对准「' +
            sh.edge +
            '」。' +
            cal.warning +
            ' 请在 film.json 填写 curve [中心高度,左落差,右落差,四次项] 后重跑 --proof。',
        )
      photo = camera(img, sh, cal, id, cut, film.fps, c, width)
    }
    for (let f = start; f < stop; f++) {
      if (proof && f !== start && f !== sample && f !== film.totalFrames - 1) continue
      c.save()
      if (sh) {
        const { progress, q, dt } = photo(f)
        if (id) art.ambience(id, dt, progress, q)
        else art.local(sh.effect, dt + 0.71)
        art.finish()
        if (f === start) {
          if (cut.kind === '换画') sh.ink = previous.ink
          const pick = chooseInk(frame)
          if (!sh.ink || sh.ink === 'auto') sh.ink = pick.ink
          sh.shade ??= pick.ink === sh.ink ? pick.shade : 0.64
          if (i === 0) {
            initial = sh
            opening.drawImage(frame, 0, 0)
          }
          results.lenses[i].ink = sh.ink
          previous = sh
        }
      } else {
        art.background(f, brand.frame, loop.frame)
        if (f >= loop.frame) {
          const v = Math.min(
            1,
            (f - loop.frame + 1) / Math.max(1, film.totalFrames - loop.frame - 2),
          )
          c.save()
          c.globalAlpha = v * v * (3 - 2 * v)
          c.drawImage(first, 0, 0, 1920, 1080)
          c.restore()
        }
      }
      const label = sh || (f >= loop.frame ? initial : null)
      const paint = (st, forMask) =>
        label
          ? st.head(forMask ? { ...label, shade: 0 } : label)
          : f < brand.frame
            ? st.title()
            : st.brand(f)
      if (f === start)
        results.masks.push({
          frame: start,
          samples: mask(glyph, width, () => paint(letters, true)),
        })
      paint(art, false)
      if (draft) {
        c.fillStyle = '#0c141cd9'
        c.fillRect(70, 962, 207, 61)
        c.fillStyle = '#fff8e6'
        c.font = '34px ' + faces.han
        c.fillText('分镜预演', 105, 1004)
      }
      c.restore()
      if (!f) {
        results.first = frame.toBuffer('image/jpeg', 95)
        results.opening = createHash('sha256').update(frame.data()).digest('hex')
      }
      if (
        f === film.totalFrames - 1 &&
        results.opening !== createHash('sha256').update(frame.data()).digest('hex')
      )
        throw Error('首尾画面不一致')
      if (sh && f === sample) {
        const x = (i % 5) * 480,
          y = Math.floor(i / 5) * 271
        for (const ctx of [ct, gc]) ctx.drawImage(frame, x, y, 479, 270)
        gc.save()
        gc.translate(x, y)
        gc.scale(479 / 1920, 0.25)
        guide(gc)
        gc.restore()
      }
      if (!proof) yield Buffer.from(frame.data())
    }
  }
  results.contact = grid.toBuffer('image/jpeg', 93)
  results.guide = overlay.toBuffer('image/jpeg', 93)
}
module.exports = { picture, plateId }
