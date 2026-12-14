const { createCanvas } = require('@napi-rs/canvas')
function effects(c) {
  const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(x, hi)),
    sq = (x) => x * x,
    S = (a, b, t) => {
      let x = clamp((t - a) / (b - a))
      return x * x * (3 - 2 * x)
    },
    L = (a, b, t) => a + (b - a) * t
  let seed = 913
  const rng = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) >>> 0) / 4294967296
  let R = Array.from({ length: 4000 }, rng)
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
          L(L(ram[xi + sz * yi], ram[xj + sz * yi], b), L(ram[xi + sz * yl], ram[xj + sz * yl], b), a)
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
  function airborne(t, kind) {
    const spray = kind === 'net',
      drips = kind === 'kitchen'
    c.save()
    c.globalCompositeOperation = 'screen'
    for (let i = 0; i < (spray ? 520 : drips ? 50 : 65); i++) {
      const k = i * 7,
        v = R[k],
        f = R[k + 1],
        r = 0.35 + Math.pow(R[k + 2], 5) * 2.5,
        age = (t * 0.5 + v) % 1
      let x, y, a
      if (spray) {
        // Ballistic droplets below the flung net.
        x = 163 + f * 1220 - 200 * t * R[k + 3]
        y = 590 + 80 * (R[k + 5] - 0.5) + 170 * sq(t + 0.05) - t * 155 * v + Math.sin(f * 6) * 22
        a = 0.8 * R[k + 4] * Math.sin(Math.PI * clamp(t)) * S(785, 700, y)
      } else if (drips) {
        x = 500 + 840 * f
        y = 698 + 460 * age * age
        a = 0.6 * Math.sin(age * Math.PI) * S(945, 760, y)
      } else {
        x = R[k + 3] * 1920 + t * (v - 0.4) * 51
        y = f * 1080 - t * 26 * Math.cos(i)
        a = 0.24 * R[k + 4] * Math.sin(Math.PI * age)
      }
      c.globalAlpha = clamp(a)
      c.fillStyle = drips ? '#fdf5db' : '#ffe7b5'
      c.beginPath()
      c.ellipse(x, y, r, r * (drips ? 3.4 : 1), 0, 0, 6.3)
      c.fill()
    }
    c.restore()
  }
  // Preserve a real horizon in the composite by finding the discontinuity at the ridge.
  function skyTrack(sh) {
    const { width: w, height: h } = sh.img,
      temp = createCanvas(w, h),
      d = temp.getContext('2d')
    d.drawImage(sh.img, 0, 0)
    const px = d.getImageData(0, 0, w, h).data
    const mask = createCanvas(w, h),
      m = mask.getContext('2d')
    for (let i = 0; i < w; i++) {
      let best = 0,
        idx = Math.round(0.45 * h)
      for (let j = Math.round(0.4304 * h); j < Math.round(0.48247 * h); j++) {
        const k = 4 * (j * w + i),
          delta = px[k - 8 * w] - px[k + 8 * w]
        if (delta > best) {
          best = delta
          idx = j
        }
      }
      m.fillStyle = '#fff'
      m.fillRect(i, 0, 1, idx - 1)
    }
    m.globalCompositeOperation = 'destination-in'
    m.fillStyle = stops(m.createLinearGradient(w * 0.25, 0, w * 0.75, 0), [
      '#fff0',
      '#ffff',
      '#ffff',
      '#ffff',
      '#fff0',
    ])
    m.fillRect(0, 0, w, h)
    const band = createCanvas(w, h),
      b = band.getContext('2d')
    return (a) => {
      b.clearRect(0, 0, w, h)
      b.drawImage(sh.img, 0, Math.floor(h * 0.026 * (1 - a)))
      b.globalCompositeOperation = 'destination-in'
      b.drawImage(mask, 0, 0)
      b.globalCompositeOperation = 'source-over'
      return band
    }
  }
  function boatTrack(sh) {
    const { width: w, height: h } = sh.img,
      layer = createCanvas(w, h),
      cc = layer.getContext('2d')
    cc.drawImage(sh.img, 0, 0)
    cc.globalCompositeOperation = 'destination-in'
    cc.fillStyle = stops(cc.createLinearGradient(0, h * 0.427, 0, h * 0.566), [
      '#fff0',
      '#ffff',
      '#ffff',
      '#fff0',
    ])
    cc.fillRect(0, 0, w, h)
    cc.fillStyle = stops(cc.createLinearGradient(w * 0.585, 0, w * 0.76, 0), ['#fff0', '#ffff'])
    cc.fillRect(0, 0, w, h)
    return layer
  }

  // A tracked, feathered insert carries the skiff and its reflection together.
  // Clip the sinking disc against the fixed ridge of trees.
  function sunsetLayers(sh) {
    const { width: w, height: h } = sh.img
    const craft = createCanvas(w, h),
      b = craft.getContext('2d')
    b.drawImage(sh.img, 0, 0)
    b.globalCompositeOperation = 'destination-in'
    const gx = b.createLinearGradient(0.561 * w, 0, 0.621 * w, 0)
    gx.addColorStop(0, '#fff0')
    gx.addColorStop(1, '#ffff')
    b.fillStyle = gx
    b.fillRect(0, 0, w, h)
    const gy = b.createLinearGradient(0, 0, 0, h)
    for (let [pos, col] of [
      [0, '#fff0'],
      [0.662, '#fff0'],
      [0.718, '#ffff'],
      [0.83, '#ffff'],
      [0.9, '#fff0'],
    ])
      gy.addColorStop(pos, col)
    b.fillStyle = gy
    b.fillRect(0, 0, w, h)
    const sky = createCanvas(w, h),
      sc = sky.getContext('2d')
    sc.drawImage(sh.img, 0, 0)
    const pixels = sc.getImageData(0, 0, w, h).data
    const mask = createCanvas(w, h),
      m = mask.getContext('2d')
    for (let x = Math.floor(0.393 * w); x < 0.601 * w; x++) {
      let ridge = 0,
        max = 0
      for (let y = Math.floor(0.438 * h); y < 0.486 * h; y++) {
        let k = (y * w + x) * 4,
          slope = pixels[k - 4 * w] - pixels[k + 4 * w]
        if (slope > max) {
          max = slope
          ridge = y
        }
      }
      m.fillStyle = '#fff'
      m.fillRect(x, 0, 1, ridge - 1)
    }
    m.globalCompositeOperation = 'destination-in'
    m.fillStyle = stops(m.createLinearGradient(0.393 * w, 0, 0.599 * w, 0), [
      '#fff0',
      '#ffff',
      '#ffff',
      '#ffff',
      '#ffff',
      '#fff0',
    ])
    m.fillRect(0, 0, w, h)
    m.fillStyle = stops(m.createLinearGradient(0, 0.301 * h, 0, 0.394 * h), ['#fff0', '#ffff'])
    m.fillRect(0, 0, w, h)
    return {
      craft,
      disc: (q) => {
        sc.clearRect(0, 0, w, h)
        sc.drawImage(sh.img, 0, q * h * 0.013)
        sc.globalCompositeOperation = 'destination-in'
        sc.drawImage(mask, 0, 0)
        sc.globalCompositeOperation = 'source-over'
        return sky
      },
    }
  }
  function photo(sh, t, progress) {
    let { key, fx, fy, ty, za, zb, dx, dy, ex, img } = sh
    let q = progress * 0.66 + 0.34 * S(0, 1, progress)
    let z = L(za, zb, q)
    // Cover a 16:9 viewport without stretching even 3:2 originals.
    const aspect = img.width / img.height / (16 / 9)
    const zx = z * Math.max(1, aspect),
      zy = z * Math.max(1, 1 / aspect)
    let x = clamp(0.5 - zx * fx + (q - 0.5) * dx, 1 - zx, 0),
      y = clamp(ty - zy * fy + (q - 0.5) * dy, 1 - zy, 0)
    let px = (u) => 1920 * (x + u * zx),
      py = (v) => 1080 * (y + v * zy)
    c.save()
    c.imageSmoothingEnabled = true
    c.imageSmoothingQuality = 'high'
    c.drawImage(img, x * 1920, y * 1080, 1920 * zx, 1080 * zy)
    const dt = t - sh.at
    if (key === 'ridge') {
      clouds(866, 2640, 319, 0.084, dt, 65)
      light(
        957,
        506,
        530,
        '#f87a31',
        0.08 + 0.075 * S(0.078, 0.28, t) + 0.054 * Math.exp(-sq((t - 0.201) * 5.4)),
      )
    }
    if (key === 'sunrise') {
      if (!sh.sky) sh.sky = skyTrack(sh)
      c.drawImage(sh.sky(q), x * 1920, y * 1080, 1920 * zx, 1080 * zy)
    }
    if (key === 'lake') {
      if (!sh.travel) sh.travel = boatTrack(sh)
      c.drawImage(sh.travel, (x - 0.007 * q * zx) * 1920, y * 1080, 1920 * zx, 1080 * zy)
    }
    // Treat the different materials as light sources or reflectors in the edit.
    if (key === 'sunrise') {
      light(955, 606, 689, '#ffc968', 0.15 + 0.22 * S(0, 0.73, dt))
      clouds(937, 2330, 484, 0.25, t, 104)
    }
    if (key === 'dew') {
      let k = 0.47 + 0.52 * Math.sin(Math.PI * q)
      light(px(0.34), py(0.51), 173, '#ffce75', k * 0.62)
      light(px(0.34), py(0.51), 36, '#fff6d2', k)
    }
    if (['loquat', 'hat', 'stitch', 'citrus'].includes(key)) {
      airborne(dt, key)
      light(210 + q * 180, 47, 870, '#ffbd70', 0.07 + 0.08 * Math.sin(Math.PI * q))
    }
    if (key === 'kitchen' || key === 'noodles' || key === 'steam') {
      steam(t * 0.91, py(key === 'kitchen' ? 0.51 : 0.53))
      if (key === 'kitchen') airborne(dt, key)
    }
    if (key === 'net') {
      clouds(650, 2520, 425, 0.14, dt, 113)
      airborne(progress, key)
      water(t, 834, 270, 260, 0.21)
    }
    if (key === 'boat') {
      clouds(540, 2680, 485, 0.195, dt, 106)
      water(t, py(0.81), 201, 180, 0.22)
    }
    if (key === 'lake') {
      clouds(270, 2200, 194, 0.085, dt, 47)
      water(t, py(0.465), 631, 508, 0.13)
      light(1522, 210, 640, '#fadcad', 0.054 * S(0, 2, dt))
    }
    if (key === 'sunset') {
      if (!sh.sunset) sh.sunset = sunsetLayers(sh)
      c.drawImage(sh.sunset.disc(q), x * 1920, y * 1080, 1920 * zx, 1080 * zy)
      c.drawImage(
        sh.sunset.craft,
        (x - 0.013 * progress * zx) * 1920,
        y * 1080 + Math.sin(2 * Math.PI * progress) * 0.46,
        1920 * zx,
        1080 * zy,
      )
      water(t, py(0.662), 368, 560, 0.46, 1)
      light(px(0.495), py(0.438 + q * 0.009), 295, '#ffac52', 0.12 - 0.05 * q)
    }
    if (key === 'water') water(t, py(0.65), 385, 415, 0.19)
    if (key === 'mist') clouds(678, 2500, 424, 0.16, dt, 70)
    if (key === 'dust') airborne(dt, key)
    if (key === 'islet') water(t, 0, 300, 245, 0.16)
    if (key === 'porcelain' || key === 'silver' || key === 'fish' || key === 'lacquer') {
      const x = L(350, 1650, q),
        y = 557 + sq((x - 960) / 920) * 150
      light(x, y, 320, key === 'lacquer' ? '#ffd9a7' : '#e1fbff', 0.11 * Math.sin(q * Math.PI))
      if (key === 'silver') light(x, y, 98, '#fff7e8', 0.35 * Math.sin(q * Math.PI))
    }
    if (key === 'blossom') light(px(0.49), py(0.393), 117, '#ffe2bc', 0.5 * Math.sin(Math.PI * q))
    if (key === 'lotus') light(px(0.718), py(0.539), 91, '#fff2cc', 0.42 * Math.sin(Math.PI * q))
    if (ex < 1) {
      c.fillStyle = 'rgba(8,16,27,' + (1 - ex) + ')'
      c.fillRect(0, 0, 1920, 1080)
    }
    if (ex > 1) {
      c.globalAlpha = ex - 1
      c.globalCompositeOperation = 'screen'
      c.drawImage(img, x * 1920, y * 1080, 1920 * zx, 1080 * zy)
      c.globalCompositeOperation = 'source-over'
      c.globalAlpha = 1
    }
    c.restore()
  }

  return { photo, clamp, S, stops }
}
module.exports = { effects }
