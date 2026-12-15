'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { createCanvas, loadImage } = require('@napi-rs/canvas')
const { plateId } = require('../src/picture')
const { calibrate, arc, viewport, contour } = require('../src/compose')
const { camera, sourceY, ray, travel } = require('../src/camera')
const {
  readFilm,
  createFilm,
  validate,
  timeline,
  pictures,
  subtitlesFor,
  saveFilm,
} = require('../src/project')
const { fonts, checkText } = require('../src/typography')
const { fill } = require('../src/cli')
const { render } = require('../src/render')
const { review } = require('../src/review')
const { offlinePlan } = require('../src/plan')
const example = path.resolve(__dirname, '../examples/zixing')
const film = readFilm(example)
const plan = () => createFilm('泉州', offlinePlan('泉州'))
function temp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arcfilm-check-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  return dir
}
test('23 titles, 25 unique plates, 27 scenic beats and three tail cues', () => {
  for (const doc of [film, plan()]) {
    const cues = timeline(doc)
    assert.equal(new Set(doc.shots.map((s) => s.caption)).size, 23)
    assert.equal(new Set(doc.shots.map((s) => s.image)).size, 25)
    assert.ok(
      doc.shots.every((s) => doc.sources.includes(s.source) && s.identity && s.edge && s.motion),
    )
    assert.equal(pictures(cues).length, 28)
    assert.deepEqual(
      cues.filter((c) => c.kind === '动作').map((c) => c.frame),
      [110, 216],
    )
    assert.deepEqual(
      cues.filter((c) => c.kind === '换画').map((c) => c.frame),
      [190, 387],
    )
    const subs = subtitlesFor(cues)
    assert.equal(subs.length, 26)
    assert.ok(subs.every((s, i) => s.stop === (subs[i + 1]?.frame ?? 500)))
    assert.deepEqual(
      subs.slice(-4).map((x) => x.frame),
      [373, 401, 432, 482],
    )
    assert.equal(subs.find((s) => s.frame === 177).stop, 207)
  }
  assert.doesNotMatch(JSON.stringify(plan()), /资兴|寿佛寺|白廊/)
  assert.deepEqual(
    film.shots.slice(4, 7).map((s) => s.caption),
    ['白廊桃花', '寿佛寺', '资兴砍肉粉'],
  )
  assert.deepEqual(
    film.shots.slice(9, 12).map((s) => s.edge),
    ['雾顶', '网沿', '红岩'],
  )
  for (const caption of ['三都煤矿', '猴古山瀑布', '东江之眼'])
    assert.ok(film.shots.some((s) => s.caption === caption))
  assert.equal(fs.readdirSync(path.join(example, 'images')).length, 25)
})
test('camera accents track a changed audio grid without introducing a cut', () => {
  const cues = timeline(film)
  const frames = cues.map((c) => (c.frame === 216 ? 219 : c.frame))
  const changed = pictures(timeline(film, { frames, onsets: [] }))
  const cut = changed.find((c) => c.frame === 207)
  assert.equal(cut.accent, 219)
  assert.ok(travel(cut, 216) < travel({ ...cut, accent: 216 }, 216))
  assert.equal(travel(cut, cut.stop - 1), 1)
  assert.throws(() => {
    const p = plan()
    p.shots[4].accent.frame = 123
    validate(p)
  }, /镜内/)
})
test('manual lens follows both sides of the target circle at every zoom', () => {
  assert.equal(Math.round(arc(0)), 708)
  assert.ok(Math.abs(arc(960) - 545.4) < 1e-8)
  for (const z of [1.01, 1.05, 1.11])
    for (const x of [0, 240, 960, 1680, 1920]) {
      const q = (x - 960) / 960 / z + 0.002
      const curve = [0.51, 0.144, 0.16, 0.05]
      const r = ray(x, { curve }, z, 0.002, 0, 0)
      const expected = 941 * (0.51 + (q < 0 ? 0.144 : 0.16) * q * q * (1 + 0.05 * (q * q - 1)))
      assert.ok(Math.abs(sourceY(r, arc(x), 0, 0) - expected) < 0.001)
    }
})
test('weak or misleading edges receive warnings when the plate fingerprint changes', async () => {
  const canvas = createCanvas(320, 180)
  assert.ok(calibrate(canvas, { curve: 'auto' }, 0).rigid)
  for (const i of [3, 4, 12, 18, 23]) {
    const s = film.shots[i],
      bytes = fs.readFileSync(path.join(example, s.image))
    assert.equal(plateId(s, bytes), i + 1)
    assert.equal(plateId(s, Buffer.concat([bytes, Buffer.from('changed')])), 0)
    const detected = calibrate(viewport(await loadImage(bytes)), s, 0)
    assert.ok(detected.warning, s.image)
    assert.equal(calibrate(canvas, s, i + 1).warning, '')
  }
})
test('square, 3:2 and wide sources retain circular geometry in rigid mode', () => {
  for (const [w, h] of [
    [600, 600],
    [600, 400],
    [960, 540],
    [960, 400],
  ]) {
    const original = createCanvas(w, h),
      c = original.getContext('2d')
    c.fillStyle = 'black'
    c.fillRect(0, 0, w, h)
    c.fillStyle = 'white'
    c.beginPath()
    c.arc(w / 2, h / 2, 90, 0, Math.PI * 2)
    c.fill()
    const img = viewport(original)
    assert.equal(img.width / img.height, 16 / 9)
    const target = createCanvas(640, 360),
      ctx = target.getContext('2d')
    camera(
      img,
      { scale: [1, 1] },
      { curve: [0.505, 0.15, 0.15, 0], rigid: true },
      0,
      { frame: 0, stop: 10 },
      25,
      ctx,
      640,
    )(0)
    const b = target.data()
    const span = (length, start, inc) =>
      Array.from({ length }, (_, i) => b[(start + i * inc) * 4]).filter((v) => v > 127).length
    assert.ok(Math.abs(span(640, 180 * 640, 1) / span(360, 320, 640) - 1) < 0.02)
  }
})
test('detect asymmetric silhouettes and constrain only the band around the edge', () => {
  const img = createCanvas(320, 180),
    c = img.getContext('2d')
  c.fillStyle = 'black'
  c.fillRect(0, 0, 320, 180)
  c.fillStyle = 'white'
  for (let x = 0; x < 320; x++)
    c.fillRect(x, 84 + (x < 160 ? 23 : 34) * ((x - 160) / 160) ** 2, 1, 180)
  const { curve } = contour(img)
  assert.ok(
    Math.abs(curve[0] * 180 - 84) < 2 &&
      Math.abs(curve[1] * 180 - 23) < 3 &&
      Math.abs(curve[2] * 180 - 34) < 3,
  )
  const left = ray(0, { curve }, 1, 0, 0, 0),
    right = ray(1920, { curve }, 1, 0, 0, 0)
  assert.equal(sourceY(left, 987, 0, 0), sourceY(right, 987, 0, 0))
})
test('missing glyphs and malformed curves are rejected', () => {
  const p = plan()
  p.shots[0].curve = [1, 0, 1]
  assert.throws(() => validate(p), /弧线/)
  assert.throws(() => checkText({ ...p, brand: '\u{10ffff}' }, fonts()), /缺少/)
})
test('single image fill is scoped and never overwrites approved art', async (t) => {
  t.mock.method(console, 'log', () => {})
  const dir = temp(t),
    p = plan(),
    calls = []
  saveFilm(dir, p, 'offline')
  const write = async (text, file) => {
    calls.push(text)
    fs.writeFileSync(file, createCanvas(40, 30).toBuffer('image/png'))
  }
  await fill(dir, p, write, 5)
  await fill(dir, p, write, 5)
  assert.equal(calls.length, 1)
  assert.ok(calls[0].includes(p.shots[4].edge))
  assert.deepEqual(fs.readdirSync(path.join(dir, 'images')), ['05.png'])
  await assert.rejects(fill(dir, p, write, 26), /shot/)
  await assert.rejects(fill(dir, createFilm('陌生城', offlinePlan('陌生城')), write), /出处/)
})
test('the guide stays on a separate sheet and review data cannot inject markup', async (t) => {
  const out = temp(t)
  await render(example, { out, width: 320, proof: true })
  const image = async (name) => {
    const img = await loadImage(path.join(out, name))
    const c = createCanvas(img.width, img.height)
    c.getContext('2d').drawImage(img, 0, 0)
    return Buffer.from(c.data())
  }
  const a = await image('contact.jpg'),
    b = await image('guide.jpg')
  assert.notDeepEqual(
    a.subarray(4 * 2400 * 135, 4 * 2400 * 137),
    b.subarray(4 * 2400 * 135, 4 * 2400 * 137),
  )
  assert.ok(a.subarray(0, 96000).equals(b.subarray(0, 96000)))
  assert.ok(!fs.existsSync(path.join(out, 'film.mp4')))
  const html = review(film, [{ caption: '</script><img>' }], false)
  assert.ok(!html.includes('</script><img>'))
  assert.doesNotThrow(() => new Function(html.split('<script>')[1].split('</script>')[0]))
})
test('v1 keeps one cue per shot and accepts original lens controls', async (t) => {
  const dir = temp(t),
    p = plan()
  p.version = 1
  p.shots = p.shots.slice(0, 1)
  Object.assign(p.shots[0], { focus: [0.5, 0.52], travel: [0, 0] })
  saveFilm(dir, p, 'offline')
  const { cues } = await render(dir, {
    draft: true,
    proof: true,
    width: 320,
    out: path.join(dir, 'video'),
  })
  assert.equal(cues.length, 4)
})
