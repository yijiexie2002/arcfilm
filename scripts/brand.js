// Run "node scripts/brand.js" to export the README marks and social card.
// The cut markers follow the same edit grid as the sample film.
const fs = require('node:fs')
const path = require('node:path')
const { createCanvas, Path2D } = require('@napi-rs/canvas')
const { fonts } = require('../src/typography')
const rhythm = require('../assets/rhythm.json')
const { han, latin } = fonts()
const output = path.join(__dirname, '../docs')
const cream = '#fff8e9',
  ink = '#161d20',
  ember = '#f97c47'
const emblem = [
  'M-50 -4 A50 49 0 0 1 50 -4 Q 1 -13 -50 -4Z',
  'M-50 2 Q0 -6 50 2L49 10Q0 2 -49 10Z',
  'M-47 17 Q0 9 47 17L43 25 Q0 18 -43 25Z',
  'M-38 32 Q0 25 38 32 Q34 37 29 40 Q0 35 -29 40 Q-34 37 -38 32Z',
  'M-19 46 Q0 42 19 46 Q0 54 -19 46Z',
].map((d) => new Path2D(d))

function mark(c, x, y, size) {
  c.save()
  c.translate(x, y)
  c.scale(size / 100, size / 100)
  c.fillStyle = ember
  for (const shape of emblem) c.fill(shape)
  c.restore()
}
function label(c, text, x, y, size, family, fill = cream) {
  c.fillStyle = fill
  c.font = size + 'px ' + family
  c.fillText(text, x, y)
}
for (const [name, color] of [
  ['light', ink],
  ['dark', cream],
]) {
  const image = createCanvas(1006, 226),
    c = image.getContext('2d')
  mark(c, 100, 119, 186)
  label(c, 'ArcFilm', 232, 184, 202, latin, color)
  fs.writeFileSync(path.join(output, 'arcfilm-' + name + '.png'), image.toBuffer('image/png'))
}
const card = createCanvas(1280, 640),
  c = card.getContext('2d')
const sky = c.createLinearGradient(0, 0, 0, 620)
for (const [v, color] of [
  [0, '#111921'],
  [0.66, '#202f39'],
  [1, '#364453'],
])
  sky.addColorStop(v, color)
c.fillStyle = sky
c.fillRect(0, 0, 1280, 640)
let seed = 91
const rng = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
const haze = c.createRadialGradient(975, 330, 34, 975, 330, 470)
haze.addColorStop(0, '#f679493d')
haze.addColorStop(1, '#ec735000')
c.fillStyle = haze
c.fillRect(0, 0, 1280, 640)
mark(c, 966, 310, 417)
for (let i = 0; i < 3; i++) {
  c.beginPath()
  c.moveTo(-1, 640)
  for (let x = 0; x <= 1280; x++) {
    const y =
      514 +
      40 * i -
      70 * Math.cos((x - 1050 + i * 330) / 350) +
      12 * Math.sin(x / 64 + 3 * i) +
      3 * Math.cos(x / 9 + 4 * i)
    c.lineTo(x, y + rng() * 2)
  }
  c.lineTo(1280, 640)
  c.fillStyle = ['#172735', '#101e29', '#101922'][i]
  c.fill()
}
const pixels = c.getImageData(0, 0, 1280, 640)
for (let i = 0; i < pixels.data.length; i += 4) {
  let n = Math.round((rng() - 0.5) * 13)
  for (let k = 0; k < 3; k++) pixels.data[i + k] += n
}
c.putImageData(pixels, 0, 0)
label(c, 'ArcFilm', 71, 308, 158, latin)
label(c, '一句话，做一支宣传片。', 85, 387, 40, han)
label(c, '25 IMAGES     /     20 SECONDS     /     1 LOOP', 88, 128, 19, 'monospace', ember)
const cuts = [...rhythm.frames, ...rhythm.end, rhythm.totalFrames]
for (let i = 0; i < cuts.length - 1; i++) {
  c.fillStyle = i < 27 ? '#ecdccf9c' : ember
  c.fillRect(88 + (1104 * cuts[i]) / 500, 554, ((cuts[i + 1] - cuts[i]) * 1104) / 500 - 3, 9)
}
fs.writeFileSync(path.join(output, 'social.jpg'), card.toBuffer('image/jpeg', 94))
