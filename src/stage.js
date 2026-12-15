const { createCanvas } = require('@napi-rs/canvas')
const { display } = require('./lettering')
const { fitText } = require('./typography')
function stage(c, faces, film) {
  const W = 1920,
    H = 1080,
    midX = 960,
    midY = 545.4
  const arc = (x) => midY + 2920 - Math.sqrt(2920 ** 2 - (x - 960) ** 2)
  const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(x, hi)),
    sq = (x) => x * x,
    S = (a, b, t) => {
      let x = clamp((t - a) / (b - a))
      return x * x * (3 - 2 * x)
    },
    L = (a, b, t) => a + (b - a) * t
  let seed = 913
  const rng = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) >>> 0) / 4294967296
  let R = Array.from({ length: 14000 }, rng)
  function stops(g, p) {
    p.forEach((q, i) => g.addColorStop(i / (p.length - 1), q))
    return g
  }
  function light(x, y, r, color, v) {
    if (v < 0.0001) return
    c.save()
    c.globalCompositeOperation = 'screen'
    c.globalAlpha = clamp(v)
    c.fillStyle = stops(c.createRadialGradient(x, y, 0, x, y, r), [
      color + 'fa',
      color + '49',
      color + '0f',
      color + '00',
    ])
    c.fillRect(x - r, y - r, 2 * r, 2 * r)
    c.restore()
  }
  function noiseField() {
    const n = 512,
      d = createCanvas(n, n),
      cc = d.getContext('2d'),
      im = cc.createImageData(n, n),
      ns = new Float32Array(n * n)
    for (let sz = 4; sz <= 256; sz *= 2) {
      let ram = Array.from({ length: sz * sz }, () => rng() - 0.5),
        amp = Math.pow(4 / sz, 0.76)
      for (let i = 0; i < n * n; i++) {
        let x = ((i % n) * sz) / n,
          y = (((i / n) | 0) * sz) / n,
          xi = x | 0,
          yi = y | 0,
          b = S(0, 1, x - xi),
          a = S(0, 1, y - yi),
          xj = (xi + 1) % sz,
          yl = (yi + 1) % sz
        ns[i] +=
          amp *
          L(
            L(ram[xi + sz * yi], ram[xj + sz * yi], b),
            L(ram[xi + sz * yl], ram[xj + sz * yl], b),
            a,
          )
      }
    }
    for (let i = 0; i < n * n; i++) {
      const k = 4 * i
      im.data[k] = 248
      im.data[k + 1] = 249
      im.data[k + 2] = 252
      im.data[k + 3] = 255 * sq(clamp((ns[i] + 0.47) * 1.27))
    }
    cc.putImageData(im, 0, 0)
    return d
  }

  let fog = noiseField()
  const puff = createCanvas(512, 512),
    pc = puff.getContext('2d')
  pc.drawImage(fog, 0, 0)
  pc.globalCompositeOperation = 'destination-in'
  pc.fillStyle = stops(pc.createRadialGradient(255, 255, 28, 255, 255, 230), [
    '#ffff',
    '#fffb',
    '#fff0',
  ])
  pc.fillRect(0, 0, 512, 512)
  const plume = createCanvas(560, 310),
    p = plume.getContext('2d')
  function clouds(y, w, h, amount, t, speed) {
    p.clearRect(0, 0, 560, 310)
    p.globalCompositeOperation = 'source-over'
    for (let j = 0; j < 2; j++) {
      let dy = (t * (j ? 12 : 24)) % 310,
        dx = (j ? 1 : -1) * speed * t * (j ? 0.57 : 1)
      p.globalAlpha = j ? 0.55 : 0.85
      p.drawImage(fog, -200 + clamp(dx, -455, 189), -260 + dy, 1024, 610)
    }
    p.globalAlpha = 1
    p.globalCompositeOperation = 'destination-in'
    p.fillStyle = stops(p.createLinearGradient(0, 0, 0, 310), [
      '#fff0',
      '#fff6',
      '#ffff',
      '#fff5',
      '#fff0',
    ])
    p.fillRect(0, 0, 560, 310)
    c.save()
    c.globalCompositeOperation = 'screen'
    c.globalAlpha = amount
    c.drawImage(plume, 960 - w / 2, y - h / 2, w, h)
    c.restore()
  }
  function steam(t, cy) {
    // Rising thermal plumes disperse as their age increases.
    c.save()
    c.globalCompositeOperation = 'screen'
    for (let j = 0; j < 5; j++)
      for (let i = 0; i < 23; i++) {
        let k = 71 * j + 3 * i,
          age = (R[k] + t * (0.48 + 0.052 * j)) % 1,
          loc = 630 + j * 172 + 100 * R[k + 1],
          x =
            loc +
            age * 95 * Math.sin(6 * age + 2 * j + 1.45 * t) +
            age * 40 * Math.sin(3.1 * t + R[k + 1] * 3),
          y = cy - age * 640,
          r = 45 + age * (160 + 85 * R[k + 2])
        c.globalAlpha = 0.028 * Math.sin(age * Math.PI) * (0.5 + R[k + 1])
        c.drawImage(puff, 0, 0, 512, 512, x - r, y - r * 0.85, r * 1.7, r * 1.9)
      }
    c.restore()
  }
  function water(t, y, h, n, level, warm = 0) {
    // Small specular wavelets traveling across a patch of water.
    c.save()
    c.globalCompositeOperation = 'screen'
    for (let i = 0; i < n; i++) {
      let j = i * 6,
        v = R[j],
        freq = 2 + R[j + 4] * 6,
        x = R[j + 1] * 2050 - 70 + Math.sin(freq * t * 0.32 + R[j + 5] * 6) * 10,
        y0 = y + v * h + Math.sin(t * freq * 0.52 + R[j + 2] * 6) * 1.35
      let intensity = Math.pow(Math.max(0, Math.sin(Math.PI * 2 * R[j + 3] + t * freq)), 5)
      if (!intensity) continue
      c.globalAlpha = clamp(level * intensity * (warm ? Math.exp(-sq((x - 960) / 320)) : 0.8))
      c.fillStyle = warm ? '#ffbf63' : '#d6e8e7'
      c.beginPath()
      c.ellipse(
        x,
        y0,
        1 + R[j + 2] * v * 24,
        0.25 + v * R[j + 4] * 1.3,
        0.04 * (R[j + 3] - 0.5),
        0,
        6.29,
      )
      c.fill()
    }
    c.restore()
  }

  const cream = '#fff9ed'
  function head(sh) {
    const name = Array.from(sh.caption),
      n = name.length,
      dark = sh.ink === 'dark'
    c.save()
    const depth = sh.shade
    if (depth) {
      c.save()
      c.translate(midX, 457)
      c.scale(1, 0.415)
      const g = c.createRadialGradient(0, 0, 0, 0, 0, 925)
      const col = dark ? '#fff4d9' : '#0b141d'
      for (const [p, a] of [
        [0, 'ff'],
        [0.27, 'e5'],
        [0.45, '9b'],
        [0.7, '2c'],
        [1, '00'],
      ])
        g.addColorStop(p, col + a)
      c.fillStyle = g
      c.globalAlpha = depth
      c.fillRect(-930, -930, 1860, 1860)
      c.restore()
    }
    const ratio = Math.min(1, 7 / n),
      size = 118 * ratio,
      gap = (n === 3 ? 11.8 : 7.1) * ratio,
      width = 111.5 * ratio,
      step = width + gap
    c.fillStyle = dark ? '#111a1c' : '#fffaec'
    c.font = size + 'px ' + faces.han
    c.textBaseline = 'alphabetic'
    c.textAlign = 'center'
    if (!dark) {
      c.shadowColor = 'rgba(0,8,12,.44)'
      c.shadowBlur = 5.4
      c.shadowOffsetY = 1.9
    }
    const curvature = 5380
    for (let i = 0; i < n; i++) {
      const dx = (i - (n - 1) / 2) * step
      c.save()
      c.translate(960 + dx, 457 + ((dx * dx) / 2 - ((n - 1) ** 2 * step ** 2) / 16) / curvature)
      c.rotate(Math.atan2(dx, curvature))
      c.scale(width / size, 1)
      c.fillText(name[i], 0, 40.5 * ratio)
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
  function brand(f) {
    const u = 1
    c.save()
    c.textAlign = 'center'
    const width =
      fitText(
        c,
        film.brand,
        /\p{Script=Han}/u.test(film.brand) ? faces.han : faces.latin,
        149,
        1400,
      ) + 155
    sign(c, 960 - width / 2 + 59, 457, 117, '#f87c4b', 1)
    c.fillStyle = cream
    c.globalAlpha = u
    c.fillText(film.brand, 960 + 77, 498)
    c.restore()
  }

  function dust(t, mode) {
    c.save()
    c.globalCompositeOperation = 'screen'
    for (let i = 0; i < 152; i++) {
      let k = i * 9,
        age = (t * 0.38 + R[k + 1]) % 1
      let x = R[k] * 2040 - 50 + t * (R[k + 3] - 0.45) * 107,
        y = R[k + 4] * 1080 - age * 80
      let rad = 0.22 + 3.1 * Math.pow(R[k + 2], 6)
      let mask =
        mode === 15
          ? Math.exp(-sq((x - 1363) / 464))
          : mode === 13
            ? Math.exp(-sq((x - 770) / 420)) * S(530, 650, y)
            : 1
      let a = 0.37 * mask * R[k + 6] * Math.sin(Math.PI * age)
      c.globalAlpha = a
      c.fillStyle = '#ffdc98'
      c.beginPath()
      c.ellipse(x, y, rad, rad, 0, 0, Math.PI * 2)
      c.fill()
    }
    c.restore()
  }
  function spray(t, kind, p) {
    c.save()
    c.globalCompositeOperation = 'screen'
    const net = kind === 11,
      raft = kind === 20,
      boat = kind === 4
    let span = raft ? 1460 : net ? 1080 : boat ? 702 : 530
    for (let i = 0; i < span; i++) {
      const k = i * 9,
        lag = R[k],
        rr = R[k + 1],
        seed = R[k + 3],
        h = R[k + 4],
        v = R[k + 2]
      let age = (t * (0.7 + R[k + 6] * 0.63) + lag) % 1,
        r = 0.4 + Math.pow(R[k + 5], 6) * (raft ? 5.8 : net ? 1.9 : 2.65)
      let x,
        y,
        dy = 0,
        dx = 0,
        al = 1,
        col = '#e4f4fc'
      if (net) {
        const x0 = 15 + 1690 * rr
        x = x0 - age * (50 + v * 205)
        y = arc(x0) + 40 - 291 * seed * age + 416 * age * age + 51 * (h - 0.5)
        dy = (-291 * seed + 832 * age) * 0.005
        dx = -v
        al = 0.92 * R[k + 7] * Math.sin(age * Math.PI) * (0.65 + Math.sin(p * Math.PI) * 0.35)
        col = '#ffdc89'
      } else if (raft || boat) {
        const left = rr > 0.5 ? -1 : 1
        let x0 = 960 + left * (375 + 640 * seed),
          strength = raft ? 1 : 0.38
        x = x0 + left * strength * (v * 453 - 156) * age
        y = arc(x0) + 46 * h - strength * (340 + 680 * R[k + 6]) * age + 871 * age * age
        dy = strength * (-340 - 680 * R[k + 6] + 1742 * age) * 0.007
        dx = left * strength * (v * 453 - 156) * 0.006
        al = 0.88 * seed * Math.sin(age * Math.PI) * (raft ? 1 : S(arc(x) + 16, arc(x) - 16, y))
      } else {
        x = 1190 + 520 * seed + 405 * (rr - 0.55) * age
        y = age * age * 450 + 260 * age - 137
        al = S(590, 420, y) * 0.45 * h
        dy = 5 + 4 * age
        dx = -dy * 0.21
      }
      if (al < 0.015 || x < 0 || x >= W || y < 0 || y > H) continue
      c.strokeStyle = col
      c.lineWidth = r * 0.9
      c.globalAlpha = clamp(al)
      c.beginPath()
      c.moveTo(x - dx, y - dy)
      c.lineTo(x + dx, y + dy + 0.65)
      c.stroke()
      if (r > 2.1) {
        c.globalAlpha *= 0.54
        c.lineWidth = 0.73
        c.beginPath()
        c.arc(x, y, r, 0, 5.2)
        c.stroke()
      }
    }
    c.restore()
  }
  function petals(t, p) {
    c.save()
    for (let i = 0; i < 32; i++) {
      let k = 10 * i,
        x = R[k] * 2250 + t * (92 + R[k + 1] * 88) - 270,
        y = R[k + 2] * 590 + 532 + (R[k + 3] - 1) * 271 + t * 139
      let w = 1.2 + 7.4 * R[k + 4] ** 5,
        angle = R[k + 5] * 6.28 + 3 * t
      c.fillStyle = i % 2 ? '#f1a3a3' : '#ffd3bd'
      c.globalAlpha = 0.75 * S(0.12, 0.59, p)
      c.beginPath()
      c.ellipse(x, y, w, w * (0.24 + 0.55 * Math.abs(Math.sin(angle))), angle, 0, 6.29)
      c.fill()
    }
    c.restore()
  }
  function ambience(k, dt, p, q, z) {
    const time = dt + 0.71
    switch (k) {
      case 1:
        clouds(715, 2290, 281, 0.134, time, 70)
        light(944, 542, 524, '#ff9850', 0.042 + 0.086 * p)
        water(time, 854, 192, 260, 0.13, 1)
        break
      case 2:
        light(370, 272, 554, '#ffcf87', 0.07 + 0.112 * q)
        clouds(419, 2480, 309, 0.123, time, 117)
        break
      case 3:
        dust(time, 3)
        light(864 + 260 * p, 697, 350, '#ffcc72', 0.06 + 0.065 * Math.sin(p * Math.PI))
        break
      case 4:
        spray(time, 4, p)
        water(time, 5, 489, 277, 0.12)
        break
      case 5:
        petals(time, p)
        water(time, 220, 236, 154, 0.24)
        break
      case 6:
        clouds(987, 2400, 184, 0.214, time, 87)
        water(time, 986, 115, 183, 0.16)
        break
      case 7:
        steam(time * 1.3, 703)
        light(1080, 679, 189, '#ffc17e', 0.064 * Math.sin(Math.PI * p))
        break
      case 8:
        dust(time, 8)
        light(1501 + 37 * p, 534, 175, '#ffdf89', 0.098 * Math.sin(Math.PI * p))
        break
      case 9:
        water(time, 384, 139, 113, 0.25)
        light(292, 365, 346, '#ffa687', 0.08 + 0.053 * q)
        break
      case 10:
        clouds(766, 2650, 307, 0.19, time, 216)
        water(time, 884, 196, 261, 0.26, 1)
        break
      case 11:
        clouds(400, 2536, 364, 0.092, time, 86)
        spray(time, 11, p)
        water(time, 894, 215, 238, 0.26, 1)
        light(1264 - p * 906, 574, 228, '#ffb44d', 0.17 * Math.sin(Math.PI * p))
        break
      case 12:
        light(481, 546, 530, '#ff8d38', 0.055 + 0.084 * q)
        break
      case 13:
        dust(time, 13)
        light(713 + 360 * p, 841, 321, '#ffdd8b', 0.065 + 0.07 * q)
        break
      case 14:
        dust(time, 14)
        light(1414 - p * 1110, 595, 146, '#ffd382', 0.22 * Math.sin(p * Math.PI))
        break
      case 15:
        dust(time, 15)
        light(705, 732, 222, '#ffb953', 0.055 + 0.049 * q)
        break
      case 16:
        light(781 + 240 * q, 553, 163, '#ffea97', 0.115 * Math.sin(p * Math.PI))
        for (let j = 0; j < 5; j++) {
          let a = (dt * 1.34 + R[j]) % 1,
            x = 800 + 560 * R[j + 8],
            y = 41 + 508 * a * a
          c.save()
          c.lineWidth = 1.4
          c.strokeStyle = '#e3ddac8c'
          c.beginPath()
          c.moveTo(x, y)
          c.lineTo(x, y + 10 * a)
          c.stroke()
          c.restore()
        }
        break
      case 17:
        water(time, 0, 493, 210, 0.105)
        light(1724 - 1212 * p, 568, 211, '#ffdc99', 0.073 * Math.sin(p * Math.PI))
        break
      case 18:
        light(345 + 252 * p, 811, 522, '#ffd185', 0.096 * q)
        break
      case 19:
        light(817, 1001, 735, '#ffe281', 0.2 * q)
        break
      case 20:
        spray(time, 20, p)
        break
      case 21:
        spray(time + 0.73, 21, p)
        clouds(571, 2830, 424, 0.13, time, 186)
        break
      case 22:
        steam(time * 0.94, 738)
        break
      case 23:
        water(time, 0.1, 467, 320, 0.37, 1)
        light(498 + 1033 * p, 694, 241, '#f3d0a5', 0.093 * Math.sin(p * Math.PI))
        break
      case 24:
        light(414 + 1187 * p, 611, 221, '#ffa46b', 0.11 * Math.sin(p * Math.PI))
        break
      case 25:
        water(time, 912, 168, 280, 0.25, 1)
        light(959, 795, 253, '#ffac5f', 0.056 + 0.042 * q)
        break
    }
  }

  function finish() {
    const g = stops(c.createRadialGradient(963, 543, 397, 960, 534, 1279), [
      '#08122100',
      '#070e1605',
      '#1014242a',
    ])
    c.fillStyle = g
    c.fillRect(0, 0, W, H)
  }

  function background(f, brandAt, loopAt) {
    const pos = S(brandAt + 0.34 * (loopAt - brandAt), loopAt + 2, f)
    const yOrigin = 1160 - 615 * pos
    const g = c.createLinearGradient(0, 0, 0, H)
    g.addColorStop(0, '#0d1013')
    g.addColorStop(0.55, '#0d1114')
    g.addColorStop(1, '#101c27')
    c.fillStyle = g
    c.fillRect(0, 0, W, H)
    // An atmospheric arc enters under the title. The last shot settles on the exact opening frame.
    const r = 2920
    let grad = c.createRadialGradient(
      960,
      yOrigin + r,
      Math.max(r - 270, 1),
      960,
      yOrigin + r,
      r + 421,
    )
    const arcColor = ['#070e16', '#102a44', '#c06a49', '#466282', '#233c54', '#132131', '#10161b00']
    ;[0, 0.319, 0.393, 0.421, 0.565, 0.752, 1].forEach((s, i) => grad.addColorStop(s, arcColor[i]))
    c.save()
    c.globalAlpha = 0.64 + 0.3 * pos
    c.fillStyle = grad
    c.fillRect(0, 0, W, H)
    c.restore()
  }
  function title() {
    if (film.title === '湖南·资兴') display(c, film.title, 960, 457, 125, cream, 9, 0.972)
    else {
      c.save()
      c.textAlign = 'center'
      c.fillStyle = cream
      fitText(c, film.title, faces.han, 125, 1500)
      c.fillText(film.title, 960, 497)
      c.restore()
    }
  }
  function local(effect, t) {
    if (effect === 'steam') steam(t, 695)
    if (effect === 'mist') clouds(750, 2410, 284, 0.18, t, 114)
    if (effect === 'dust') dust(t, 0)
    if (effect === 'water') water(t, 828, 222, 236, 0.17)
  }
  return { background, head, title, brand, ambience, finish, local }
}
module.exports = { stage }
