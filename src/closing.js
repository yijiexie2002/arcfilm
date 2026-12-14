const { createCanvas } = require('@napi-rs/canvas')
const { fitText } = require('./typography')
const { display, glyphs } = require('./lettering')

function artwork({ c, frame, fonts, film, shots, fx, brandAt, loopAt }) {
  const { photo, S, clamp, stops } = fx
  const { han, latin } = fonts,
    { totalFrames } = film
  const W = 1920,
    H = 1080,
    cream = '#fff9ed'
  function head(sh) {
    const name = sh.name,
      k = sh.key,
      n = Array.from(name).length
    const dark = sh.ink === 'dark'
    c.save()
    const depth = sh.shade || 0
    if (depth) {
      c.save()
      c.translate(960, 451)
      c.scale(1, 0.46)
      let g = c.createRadialGradient(0, 0, 0, 0, 0, 920)
      g.addColorStop(0, '#0b1421f8')
      g.addColorStop(0.3, '#0b1421c0')
      g.addColorStop(0.6, '#0b14213b')
      g.addColorStop(1, '#0b142100')
      c.fillStyle = g
      c.globalAlpha = depth
      c.fillRect(-930, -930, 1860, 1860)
      c.restore()
    }
    const size = 118,
      gap = n === 3 ? 11.8 : 7.1,
      width = 111.5,
      step = width + gap
    const ink = dark ? '#121b1d' : '#fffaec'
    c.fillStyle = ink
    c.font = size + 'px ' + han
    c.textBaseline = 'alphabetic'
    c.textAlign = 'center'
    // A near-flat arc over the ridge. Maximum displacement is under six pixels.
    const rise =
      {
        stitch: 8,
        sunrise: 5,
        loquat: 6,
        dew: 5,
        hat: 5,
        islet: 5,
        tangerine: 6,
        net: 6,
        boat: 1,
        lake: 3,
        lotus: 5,
      }[k] || 2.3
    if (n === 1 || /[a-z ]/i.test(name)) {
      fitText(c, name, han, size, 1480)
      c.fillText(name, 960, 497.5)
      c.restore()
      return
    }
    if (n > 10) {
      c.translate(960, 457)
      c.scale(10 / n, 10 / n)
      c.translate(-960, -457)
    }
    const R = (step * (n - 1) * 0.5) ** 2 / (rise * 2)
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * step
      c.save()
      c.translate(960 + x, 457 + rise * ((2 * x) / ((n - 1) * step)) ** 2 - rise * 0.48)
      c.rotate(Math.atan2(x, R))
      c.scale(width / size, 1)
      c.fillText(Array.from(name)[i], 0, 40.5)
      c.restore()
    }
    c.restore()
  }
  const emblemPaths = [
    'M-50 -4 A50 49 0 0 1 50 -4 Q 1 -13 -50 -4Z',
    'M-50 2 Q0 -6 50 2L49 10Q0 2 -49 10Z',
    'M-47 17 Q0 9 47 17L43 25 Q0 18 -43 25Z',
    'M-38 32 Q0 25 38 32 Q34 37 29 40 Q0 35 -29 40 Q-34 37 -38 32Z',
    'M-19 46 Q0 42 19 46 Q0 54 -19 46Z',
  ]
  const { Path2D } = require('@napi-rs/canvas')
  const em = emblemPaths.map((x) => new Path2D(x))
  function sign(c, x, y, size, color, enter = 1) {
    c.save()
    c.translate(x, y)
    c.scale(size / 100, size / 100)
    c.fillStyle = color
    em.forEach((shape, i) => {
      c.save()
      const q = S(0.085 * i, 0.56 + 0.085 * i, enter)
      c.translate(0, 6 * (1 - q))
      c.globalAlpha = q
      c.fill(shape)
      c.restore()
    })
    c.restore()
  }

  function brand() {
    c.save()
    const label = film.brand
    const width = fitText(c, label, /\p{Script=Han}/u.test(label) ? han : latin, 149, 1400) + 155
    c.textAlign = 'center'
    sign(c, 960 - width / 2 + 59, 457, 117, '#f87c4b', 1)
    c.fillStyle = cream
    c.fillText(label, 960 + 77, 498)
    c.restore()
  }
  const gate = 1120
  const top = createCanvas(W, gate + H),
    s = top.getContext('2d')
  const morning = createCanvas(W, H),
    mc = morning.getContext('2d')
  function prepareSky() {
    // The opening sky completes the bottom of the pan.
    const g = s.createLinearGradient(0, 0, 0, 1800)
    for (const [n, color] of [
      [0, '#0e1114'],
      [0.33, '#0f1216'],
      [0.405, '#10151a'],
      [0.46, '#0f1a25'],
      [0.51, '#102334'],
      [0.56, '#203f55'],
      [0.615, '#36566c'],
      [0.74, '#213c54'],
      [0.9, '#112333'],
      [1, '#09111a'],
    ])
      g.addColorStop(n, color)
    s.fillStyle = g
    s.fillRect(0, 0, W, gate + H)
    let l = s.createRadialGradient(962, 1300, 20, 960, 1300, 630)
    l.addColorStop(0, '#6badda6c')
    l.addColorStop(0.53, '#70b3e02a')
    l.addColorStop(1, '#38637600')
    s.fillStyle = l
    s.fillRect(0, 0, W, gate + H)
    photo(shots[0], 0, 0)
    mc.drawImage(frame, 0, 0, W, H)
  }
  function ending(f) {
    const panStart = brandAt + (loopAt - brandAt) * 0.48
    const panStop = loopAt + (totalFrames - loopAt) / 3
    const a = clamp((f - panStart) / (panStop - panStart)),
      b = a * a * a * (a * (a * 6 - 15) + 10)
    const shift = Math.round(b * gate)
    c.save()
    c.drawImage(top, 0, -shift)
    const y = gate - shift
    if (y < H) {
      const rise = S(0.42, 1, b)
      c.save()
      c.globalAlpha = rise
      // Extend the top two lines to the edge of the aperture as the horizon arrives.
      if (y > 0) c.drawImage(morning, 0, 0, W, 2, 0, 0, W, y)
      c.drawImage(morning, 0, y)
      c.restore()
      if (b < 0.9999) {
        c.save()
        const g = c.createLinearGradient(0, y, 0, y + 460)
        g.addColorStop(0, '#ffffff00')
        g.addColorStop(0.55, '#ffffffda')
        g.addColorStop(1, '#ffffffff')
        const fill = createCanvas(W, H),
          cx = fill.getContext('2d')
        cx.drawImage(morning, 0, y)
        cx.globalCompositeOperation = 'destination-in'
        cx.fillStyle = g
        cx.fillRect(0, 0, W, H)
        c.drawImage(fill, 0, 0)
        const q = c.createLinearGradient(0, y - 360, 0, y + 350)
        q.addColorStop(0, '#132c4700')
        q.addColorStop(0.39, '#193552cc')
        q.addColorStop(0.493, '#193450ff')
        q.addColorStop(0.56, '#19334eff')
        q.addColorStop(1, '#13243900')
        c.globalAlpha = 1 - S(0.9, 1, b)
        c.fillStyle = q
        c.fillRect(0, 0, W, H)
        c.restore()
      }
    }
    c.restore()
  }

  function title(f) {
    if (f >= loopAt) return head(shots[0])
    if (f >= brandAt) return brand()
    if (
      Array.from(film.title).every((ch) => ch === '·' || glyphs[ch]) &&
      Array.from(film.title).length <= 10
    ) {
      display(c, film.title, 960, 457, 125, cream, 9, 0.972)
    } else {
      c.save()
      c.fillStyle = cream
      c.textAlign = 'center'
      fitText(c, film.title, han, 130, 1500)
      c.fillText(film.title, 960, 501)
      c.restore()
    }
  }
  function finishFrame() {
    const vig = stops(c.createRadialGradient(960, 525, 420, 960, 532, 1350), [
      '#0c111600',
      '#0a111906',
      '#0b0e1a32',
    ])
    c.fillStyle = vig
    c.fillRect(0, 0, W, H)
  }

  return { head, prepareSky, ending, title, finishFrame }
}
module.exports = { artwork }
