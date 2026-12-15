'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { execFileSync } = require('node:child_process')
const { createCanvas } = require('@napi-rs/canvas')
const {
  readFilm,
  createFilm,
  timeline,
  validate,
  saveFilm,
  writeTimeline,
} = require('../src/project')
const { offlinePlan } = require('../src/plan')
const { render } = require('../src/render')
const { fonts, checkText } = require('../src/typography')
const { main, fill } = require('../src/cli')
const { findEncoder, hashAudio } = require('../src/encode')
const { apex } = require('../src/compose')

function temporary(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arcfilm-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  return dir
}
const example = path.join(__dirname, '..', 'examples', 'zixing')
const plan = () => createFilm('泉州', offlinePlan('泉州'))

test('fifth edit covers all 500 frames and closes on the opening caption', (t) => {
  const film = readFilm(example),
    cuts = timeline(film)
  assert.equal(film.shots.length, 25)
  assert.equal(film.fps, 25)
  assert.equal(cuts.length, 30)
  assert.equal(cuts[0].frame, 0)
  assert.equal(cuts[0].caption, '资兴破晓')
  assert.deepEqual(
    cuts.slice(-3).map((c) => c.frame),
    [401, 432, 482],
  )
  assert.equal(cuts.at(-1).stop, 500)
  assert.equal(cuts.at(-1).caption, cuts[0].caption)
  assert.equal(
    cuts.reduce((n, c) => n + c.stop - c.frame, 0),
    500,
  )
  for (const s of film.shots) assert.ok(fs.statSync(path.join(example, s.image)).size > 0)
  const out = temporary(t)
  writeTimeline(out, film, cuts)
  const srt = fs.readFileSync(path.join(out, 'captions.srt'), 'utf8')
  assert.match(srt, /00:00:00,000 --> 00:00:01,280\n资兴破晓/)
  assert.match(srt, /00:00:19,280 --> 00:00:20,000\n资兴破晓/)
  assert.ok(srt.includes('资兴砍肉粉'))
})
test('both Chinese scripts have visible glyphs, including 蟳', () => {
  const f = fonts()
  checkText(plan(), f)
  checkText(readFilm(example), f)
})
test('rejects invalid cuts, asset traversal and missing plates', async (t) => {
  for (const patch of [
    { frame: 1 },
    { image: 'images/../outside.jpg' },
    { image: 'https://example.org/x' },
    { scale: [0.88, 1] },
    { focus: [0.6, 2] },
    { caption: '' },
  ]) {
    const p = plan()
    Object.assign(p.shots[0], patch)
    assert.throws(() => validate(p))
  }
  const dir = temporary(t)
  saveFilm(dir, plan(), 'offline')
  await assert.rejects(render(dir, { proof: true }), /缺 25/)
  await assert.rejects(main(['generate', dir]), /--ai/)
  await assert.rejects(main(['render', dir, '--ai']), /本地/)
})
test('a faint field stays centred and a clear arch is located', () => {
  const image = createCanvas(320, 180),
    c = image.getContext('2d')
  c.fillStyle = '#000'
  c.fillRect(0, 0, 320, 180)
  assert.equal(apex(image), 0.5)
  c.fillStyle = '#fff'
  for (let x = 0; x < 320; x++) c.fillRect(x, 72 + 44 * ((x - 160) / 160) ** 2, 1, 180)
  assert.ok(Math.abs(apex(image) - 0.4) < 0.02)
})
test('resume skips existing art and sends the shared composition instructions', async (t) => {
  t.mock.method(console, 'log', () => {})
  const dir = temporary(t),
    film = plan()
  film.shots = film.shots.slice(0, 2)
  saveFilm(dir, film, 'offline')
  const first = path.join(dir, film.shots[0].image)
  const preserved = createCanvas(20, 20).toBuffer('image/png')
  fs.writeFileSync(first, preserved)
  const calls = []
  await fill(dir, film, async (...args) => calls.push(args))
  assert.equal(calls.length, 1)
  assert.ok(calls[0][0].includes(film.style) && calls[0][0].includes(film.shots[1].prompt))
  assert.equal(calls[0][1], path.join(dir, 'images', '02.png'))
  assert.deepEqual(fs.readFileSync(first), preserved)
})
test('one sentence through mocked planning and 25 images to a local contact sheet', async (t) => {
  t.mock.method(console, 'log', () => {})
  const root = temporary(t),
    dir = path.join(root, 'quanzhou'),
    out = path.join(root, 'proof')
  const prev = process.env.OPENAI_API_KEY
  process.env.OPENAI_API_KEY = 'test-only'
  t.after(() => {
    if (prev == null) delete process.env.OPENAI_API_KEY
    else process.env.OPENAI_API_KEY = prev
  })
  const p = offlinePlan('泉州')
  const img = createCanvas(320, 180),
    ctx = img.getContext('2d')
  ctx.fillStyle = '#112230'
  ctx.fillRect(0, 0, 320, 180)
  const b64_json = img.toBuffer('image/png').toString('base64')
  let plans = 0,
    images = 0
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.endsWith('/responses')) {
      plans++
      return Response.json({
        status: 'completed',
        output: [
          { type: 'web_search_call', action: { sources: p.sources.map((url) => ({ url })) } },
          { type: 'message', content: [{ type: 'output_text', text: JSON.stringify(p) }] },
        ],
      })
    }
    assert.ok(url.endsWith('/images/generations'))
    images++
    return Response.json({ data: [{ b64_json }] })
  })
  const r = await main([
    '做一支泉州宣传片',
    '--ai',
    '--project',
    dir,
    '--out',
    out,
    '--width',
    '320',
    '--proof',
  ])
  assert.equal(plans, 1)
  assert.equal(images, 25)
  assert.equal(r.cues.length, 30)
  assert.equal(r.video, null)
  assert.ok(fs.existsSync(path.join(out, 'contact.jpg')))
  assert.equal(readFilm(dir).brand, 'Quanzhou')
})
test('local H.264 export, 25 frames and identical audio packets in copy mode', async (t) => {
  const dir = temporary(t),
    film = plan(),
    ff = findEncoder()
  film.shots = film.shots.slice(0, 1)
  film.end = [5, 10, 20]
  film.totalFrames = 25
  saveFilm(dir, film, 'offline')
  const study = require('../src/draft').study(0)
  fs.writeFileSync(path.join(dir, 'images/01.png'), study.toBuffer('image/png'))
  const music = path.join(dir, 'music.m4a')
  execFileSync(ff, [
    '-v',
    'error',
    '-f',
    'lavfi',
    '-i',
    'sine=frequency=440:duration=1:sample_rate=48000',
    '-c:a',
    'aac',
    music,
  ])
  const result = await render(dir, {
    width: 320,
    out: path.join(dir, 'out'),
    music,
    copyAudio: true,
    sync: 'fixed',
  })
  assert.equal(hashAudio(ff, music), hashAudio(ff, result.video))
  const decoded = execFileSync(
    ff,
    ['-v', 'error', '-i', result.video, '-map', '0:v:0', '-f', 'framemd5', '-'],
    { encoding: 'utf8' },
  )
  assert.equal(decoded.split('\n').filter((s) => s.startsWith('0,')).length, 25)
})
test('an editable Zixing plan preserves subjects without enabling plate-specific masks', async (t) => {
  t.mock.method(console, 'log', () => {})
  const dir = temporary(t)
  await main(['资兴的宣传片', '--plan', '--project', dir])
  const film = readFilm(dir)
  assert.equal(film.shots[6].caption, '资兴砍肉粉')
  assert.equal(film.title, '湖南·资兴')
  assert.ok(film.shots.every((s) => !['sunrise', 'lake', 'sunset'].includes(s.effect)))
})

test('only the matching soundtrack AND unmodified edit can recall all 29 marked onsets', () => {
  const { markedBeats } = require('../src/render')
  const { track } = require('../assets/rhythm.json')
  const film = readFilm(example),
    frames = timeline(film).map((c) => c.frame)
  const correct = () => 'SHA256=' + track.sha256
  const cues = timeline(film, markedBeats(film, frames, correct))
  assert.equal(cues.filter((c) => c.onset != null).length, 29)
  assert.ok(cues.slice(1).every((c) => Math.abs(c.frame / film.fps - c.onset) < 0.017501))
  assert.equal(
    markedBeats(film, frames, () => 'SHA256=other'),
    undefined,
  )
  frames[2]++
  assert.equal(markedBeats(film, frames, correct), undefined)
})
