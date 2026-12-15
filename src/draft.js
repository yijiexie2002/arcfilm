const { createCanvas } = require('@napi-rs/canvas')

// A graphic timing study for missing plates. The wordmark is added after the
// camera transform, so even a heavily cropped placeholder remains labelled.
const palettes = [
  ['#0e1e31', '#526e81', '#e78950', '#132d39'],
  ['#b8ccbf', '#ffefd6', '#cd512f', '#233d3b'],
  ['#1e3532', '#487967', '#edc179', '#0c232a'],
  ['#e2baa1', '#f8e2bb', '#905b38', '#b74129'],
  ['#121a2b', '#535474', '#d89687', '#25203a'],
  ['#75a2a3', '#d9ddc6', '#b0371e', '#23555d'],
]
function study(i) {
  const plate = createCanvas(1280, 720),
    c = plate.getContext('2d')
  const [top, sky, accent, hill] = palettes[(i * 5) % palettes.length]
  const wash = c.createLinearGradient(0, 0, 0, 600)
  wash.addColorStop(0, top)
  wash.addColorStop(0.82, sky)
  c.fillStyle = wash
  c.fillRect(0, 0, 1280, 720)
  const x = i % 2 === 1 ? 949 : 331,
    y = 134 + ((i * 71) % 120),
    r = 34 + (i % 5) * 9
  c.fillStyle = accent
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  c.fill()
  for (let j = 0; j < 4; j++) {
    const a = 360 + 105 * j,
      offset = 135 * Math.sin(i * 2.31 + j)
    c.beginPath()
    c.moveTo(-120, 690)
    if (j === 0) {
      for (let x = 0; x <= 1280; x += 2) c.lineTo(x, require('./compose').arc(x * 1.5) / 1.5)
    } else c.quadraticCurveTo(640 + offset, a - 250, 1400, 690)
    c.lineTo(1400, 800)
    c.lineTo(-120, 800)
    c.closePath()
    c.fillStyle = hill
    c.globalAlpha = 0.75
    c.fill()
    c.strokeStyle = sky
    c.lineWidth = 0.8
    c.globalAlpha = 0.45
    c.stroke()
  }
  c.fillStyle = accent
  c.globalAlpha = 0.55
  for (let j = 0; j < 15; j++) {
    const w = 110 + Math.cos(j * 3) * 55
    c.fillRect(640 - w / 2, 460 + j * (9 + j * 0.38), w, 1 + j * 0.08)
  }
  c.globalAlpha = 1
  return plate
}
module.exports = { study }
