const fs = require('node:fs')
const path = require('node:path')
const { createCanvas } = require('@napi-rs/canvas')
const { fonts, chooseInk, checkText } = require('./typography')
const { effects } = require('./effects')
const { artwork } = require('./closing')
const { compose } = require('./compose')
const { study } = require('./draft')
const rhythm = require('../assets/rhythm.json')
const { align } = require('./audio')
const { findEncoder, encode, hashAudio } = require('./encode')
const { timeline, writeTimeline, readFilm, imagePath } = require('./project')

// Editor-marked onsets take precedence only for the exact source audio and
// the exact edit grid. A changed cut or re-encoded track uses normal detection.
function markedBeats(film, frames, fingerprint) {
  const track = rhythm.track
  if (!track || film.fps !== rhythm.fps || film.totalFrames !== rhythm.totalFrames) return
  const grid = [...rhythm.frames, ...rhythm.end]
  if (frames.length !== grid.length || !frames.every((f, i) => f === grid[i])) return
  if (
    track.onsets.length !== frames.length ||
    !track.onsets.every((s, i) =>
      i === 0 ? s === null : Number.isFinite(s) && Math.round(s * film.fps) === frames[i],
    )
  )
    return
  if (fingerprint() === 'SHA256=' + track.sha256) return { frames, onsets: track.onsets }
}

function prepareShot(shot, cue, fps) {
  const [fx, fy] = Array.isArray(shot.focus) ? shot.focus : [0.5, 0.5],
    [za, zb] = shot.scale ?? [1.04, 1.08],
    [dx, dy] = shot.travel ?? [0, 0]
  return {
    fx,
    fy,
    za,
    zb,
    dx,
    dy,
    ty: shot.targetY ?? 0.505,
    ex: shot.exposure ?? 1,
    at: cue.frame / fps,
    key: shot.effect,
    name: shot.caption,
    ink: shot.ink,
    shade: shot.shade,
  }
}

async function* draw({ film, dir, width, cues, proof, draft, faces, results }) {
  // All coordinates, including the position of the titles, use a 1920×1080 stage.
  const frame = createCanvas(width, (width * 9) / 16),
    c = frame.getContext('2d')
  c.scale(width / 1920, width / 1920)
  const grid = createCanvas(2400, Math.ceil(cues.length / 5) * 271 - 1),
    ct = grid.getContext('2d')
  ct.fillStyle = '#101111'
  ct.fillRect(0, 0, grid.width, grid.height)
  const shots = film.shots.map((s, i) => prepareShot(s, cues[i], film.fps))
  const [, brand, loop] = cues.slice(-3)
  const fx = effects(c),
    art = artwork({
      c,
      frame,
      fonts: faces,
      film,
      shots,
      fx,
      brandAt: brand.frame,
      loopAt: loop.frame,
    })
  for (const [i, cue] of cues.entries()) {
    const sh = shots[i],
      { frame: start, stop } = cue
    const sample = i === cues.length - 1 ? stop - 1 : Math.floor((start + stop) / 2)
    if (sh) {
      const file = imagePath(dir, film.shots[i])
      if (!fs.existsSync(file) && draft) {
        sh.img = study(i)
        sh.key = 'none'
      } else {
        // Use the same local raster decoder as v2.
        try {
          sh.img = (await require('./images').readImage(file)).img
        } catch {
          throw Error('第 ' + (i + 1) + ' 镜无法解码，请检查 ' + file)
        }
        if (film.shots[i].focus === 'auto') compose(sh)
      }
    } else if (i === shots.length) art.prepareSky()
    for (let f = start; f < stop; f++) {
      if (proof && f !== start && f !== sample) continue
      c.save()
      if (sh) {
        fx.photo(sh, f / film.fps, (f - start) / Math.max(1, stop - start - 1))
        art.finishFrame()
        if (!sh.ink || sh.ink === 'auto') {
          const pick = chooseInk(frame)
          sh.ink = pick.ink
          sh.shade ??= pick.shade
        }
        art.head(sh)
      } else {
        art.ending(f)
        art.finishFrame()
        art.title(f)
      }
      if (draft) {
        c.fillStyle = 'rgba(12,20,28,.64)'
        c.fillRect(70, 962, 207, 61)
        c.fillStyle = '#fff8e6'
        c.font = '34px ' + faces.han
        c.fillText('分镜预演', 105, 1004)
      }
      c.restore()
      if (f === 0) results.first = frame.toBuffer('image/jpeg', 95)
      if (f === sample) {
        ct.imageSmoothingQuality = 'high'
        ct.drawImage(frame, (i % 5) * 480, Math.floor(i / 5) * 271, 479, 270)
      }
      // Canvas.data() is a view on a reusable buffer. Snapshot before queuing.
      if (!proof) yield Buffer.from(frame.data())
    }
    if (i > 0 && sh) shots[i] = null
  }
  results.contact = grid.toBuffer('image/jpeg', 92)
}

async function render(
  dir,
  { out, width = 1920, draft = false, proof = false, music, sync = 'auto', copyAudio = false } = {},
) {
  const film = readFilm(dir)
  if (!Number.isInteger(width) || width < 320 || width > 3840 || width % 32)
    throw Error('宽度须为 320 至 3840 之间的 32 的倍数，例如 960 或 1920。')
  if (!['fixed', 'auto'].includes(sync)) throw Error('--sync 可选 fixed 或 auto。')
  if (copyAudio && !music) throw Error('--copy-audio 需要 --music。')
  const missing = film.shots.filter((s) => !fs.existsSync(imagePath(dir, s)))
  if (missing.length && !draft)
    throw Error(
      '还缺 ' +
        missing.length +
        ' 张图片，例如 ' +
        missing[0].image +
        '。请补图或添加 --draft 进行分镜预演。',
    )
  const faces = fonts(),
    bin = !proof || music ? findEncoder() : null
  checkText(film, faces)
  const { fps, totalFrames } = film
  let beats,
    marked = false
  if (music) {
    const original = timeline(film).map((c) => c.frame)
    const points = align({
      ffmpeg: bin,
      audio: music,
      frames: original,
      fps,
      totalFrames,
    })
    beats = markedBeats(film, original, () => hashAudio(bin, music))
    marked = Boolean(beats)
    if (!marked && sync === 'auto') beats = points
  }
  const cues = timeline(film, beats)
  out = path.resolve(
    out || path.join('outputs', path.basename(path.resolve(dir)) + (draft ? '-draft' : '')),
  )
  const video = path.join(out, (draft ? 'draft' : 'film') + '.mp4')
  if (music && path.resolve(music) === video) throw Error('输出路径不能覆盖输入音轨。')
  fs.mkdirSync(out, { recursive: true })
  const results = {}
  const drawFrames = film.version === 2 ? require('./picture').picture : draw
  const frames = drawFrames({ film, dir, width, cues, proof, draft, faces, results })
  if (proof) await frames.next()
  else await encode({ bin, video, film, width, music, copyAudio, results }, frames)
  fs.writeFileSync(path.join(out, 'first.jpg'), results.first)
  fs.writeFileSync(path.join(out, 'contact.jpg'), results.contact)
  if (results.guide) {
    if (!proof) {
      fs.writeFileSync(
        path.join(out, 'review.html'),
        require('./review').review(film, cues, draft, results.lenses),
      )
      fs.writeFileSync(
        path.join(out, 'quality.json'),
        JSON.stringify(
          {
            ...results.check,
            draft,
            shots: film.shots.length,
            groups: new Set(film.shots.map((s) => s.caption)).size,
            beats: cues.length - 3,
            warnings: results.lenses.filter((l) => l.warning).map((l) => l.image),
          },
          null,
          2,
        ) + '\n',
      )
    }
    fs.writeFileSync(path.join(out, 'guide.jpg'), results.guide)
    fs.writeFileSync(
      path.join(out, 'calibration.json'),
      JSON.stringify(results.lenses, null, 2) + '\n',
    )
  }
  writeTimeline(out, film, cues)
  return { out, video: proof ? null : video, cues, faces, marked }
}
module.exports = { render, markedBeats }
