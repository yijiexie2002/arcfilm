'use strict'
const { arc } = require('./compose')
const { createCanvas } = require('@napi-rs/canvas')
const sq = (x) => x * x,
  mix = (a, b, t) => a + (b - a) * t,
  clamp = (x, min = 0, max = 1) => Math.max(min, Math.min(max, x))
function S(a, b, t) {
  const v = clamp((t - a) / (b - a))
  return v * v * (3 - 2 * v)
}
function travel(cut, f) {
  const span = Math.max(1, cut.stop - cut.frame - 1),
    p = (f - cut.frame) / span
  if (cut.accent == null) return 0.72 * p + 0.28 * S(0, 1, p)
  const k = (cut.accent - cut.frame) / span
  const reveal = cut.planned === 207
  // Anchor the change of speed to the retimed accent, preserving the two ramps.
  const lo = k * (reveal ? 5.6 / 9 : (0.29 * 23) / 11)
  const hi = k + (1 - k) * (reveal ? 5.5 / 12 : (0.7 * 23 - 11) / 12)
  return mix(p, S(lo, hi, p), reveal ? 0.82 : 0.32)
}

// Back-project a whole vertical ray through the measured crest. The special
// lenses use the original 1672 × 941 coordinates, scaled to any output size.
function ray(x, cal, z, pan, id, p) {
  const [y, l, r, fourth] = cal.curve
  const t = arc(x),
    q = (x - 960) / (960 * z) + pan
  const u = (q + 1) * 835.5,
    apex = y * 941,
    rate = 941 / 1080 / z
  const v = apex + 941 * (q < 0 ? l : r) * sq(q) * (1 + fourth * (sq(q) - 1))
  const delta = v - apex - (t - 545.4) * rate
  if (!id) return { u, t, apex, rate, offset: cal.rigid ? 0 : clamp(delta, -38, 38) }
  const banks = [1, 2, 6, 25, 11].includes(id)
  let top = apex - 545.4 * rate + delta * (banks ? 0.07 : id === 4 ? 0.56 : 0.25)
  let bottom = apex + 534.6 * rate + delta * (banks ? 0.02 : 0.18)
  if (id === 1 || id === 6) bottom = 938 - 10 * p
  if (id === 14) top = 1.25
  if (id === 15) bottom = 938
  if ([2, 11, 25, 10, 14, 12].includes(id)) bottom = Math.min(bottom, 938)
  if (id === 3) bottom = 939 - 3 * p
  return {
    u,
    v,
    t,
    apex,
    rate,
    top: (Math.max(1.15, top) - v + t * rate) / sq(t),
    bottom: (Math.min(938.94, bottom) - v - (1080 - t) * rate) / sq(1080 - t),
  }
}
function sourceY(ray, y, id, p) {
  const d = y - ray.t
  // Outside a narrow band return to an undistorted camera for new material.
  if (!id) return ray.apex + (y - 545.4) * ray.rate + ray.offset * S(230, 0, Math.abs(d))
  let v = ray.v + d * (ray.rate + d * (d < 0 ? ray.top : ray.bottom))
  if (y > 731 && (id === 25 || id === 1 || id === 10 || id === 11 || id === 6)) {
    const last = id === 1 || id === 6 ? 938 - 10 * p : Math.min(938, ray.apex + 534.6 * ray.rate)
    v = mix(v, ray.apex + ((y - 545.4) / 534.6) * (last - ray.apex), S(731, 944, y))
  }
  return v
}
function pixels(img) {
  const w = img.width,
    h = img.height
  const buf = createCanvas(w, h),
    c = buf.getContext('2d')
  c.drawImage(img, 0, 0)
  // Own the pixels across frames. The canvas backing store can be collected mid-shot.
  const b = Buffer.from(buf.data())
  return function rgb(x, y) {
    x = clamp((x * (w - 1)) / 1671, 0, w - 1.001)
    y = clamp((y * (h - 1)) / 940, 0, h - 1.001)
    const i = x | 0,
      j = y | 0,
      a = x - i,
      v = y - j,
      k = 4 * (i + j * w),
      n = k + 4 * w
    const ch = (o) => mix(mix(b[k + o], b[k + 4 + o], a), mix(b[n + o], b[n + 4 + o], a), v)
    return [ch(0), ch(1), ch(2)]
  }
}
const { sin, abs, max, min, exp, hypot, atan2, sqrt } = Math
const blend = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
const gauss = (x) => exp(-sq(x))
const rail = (x) => 470.65 + 0.000197 * sq(x - 844)
const separation = (a, b) => S(8, 25, max(abs(a[0] - b[0]), abs(a[1] - b[1]), abs(a[2] - b[2])))
// Local motion masks apply only to the matching bundled photograph.
function capture(rgb, id, x, y, p, t) {
  let u = x,
    v = y,
    lift = 0,
    shade = 1,
    drift = p - 0.5
  if (id == 1) {
    if (y > 745) {
      let g = S(745, 842, y) * S(1370, 1260, x) * S(832, 796, y + (x - 1000) * 0.152)
      v +=
        g *
        (1.35 * sin(y * 0.535 + t * 4.3 + x * 0.012) + 0.76 * sin(y * 0.169 - 3.1 * t - x * 0.033))
    }
    shade = 0.97 + 0.06 * p
  } else if (id == 2) {
    // Dawn time-lapse, a moving cloud bank and the first sliver of sunlight.
    if (y < 460) {
      let mask = S(188, 316, y) * S(452, 405, y) * S(1360, 1110, x)
      u += mask * (22 * drift)
      let disk = S(150, 45, hypot(x - 327, y - 229))
      v += disk * drift * 11
    }
  } else if (id == 3) {
    shade += 0.067 * gauss((x - 280 - 920 * p) / 235) * S(456, 720, y)
  } else if (id == 4) {
    let xd = (x - 836) / 836,
      bow = 458 + sq(xd) * (285 + 99 * xd * xd)
    let water = S(bow - 5, bow - 68, y)
    v -= water * (64 * p + 3.1 * sin(y * 0.08 + x * 0.023 - 6 * t))
    u += water * (8 * sin(y * 0.031 - 4 * t) + xd * 20 * p)
    lift = gauss((y - bow + 13) / 37) * (3 + 2 * sin(x * 0.051 - 16 * t))
  } else if (id == 5) {
    // Follow the tangent of the actual guardrail. Use separate depth layers for the
    // bicycle, wheel spokes, contact shadow, sunlit posts and the stationary blossom field.
    let dx = 127 * p - 147

    let yy = y - rail(x)
    if (x > 369 && x < 655 && yy > -38 && yy < 25) {
      let back = x - 82
      let empty = max(
        S(580, 590, x) * S(649, 641, x) * S(-38, -31, yy) * S(24, 20, yy),
        S(534, 562, x) * S(614, 602, x) * S(11, 14, yy) * S(24, 20, yy),
      )
      let still = rgb(x, y),
        nearby = rgb(back, rail(back) + yy)

      let matte = mix(1, separation(still, nearby), S(-2, -5, yy))
      let ground = blend(still, nearby, empty * matte)
      let xx = x - dx
      if (xx < 535 || xx > 644) return ground
      let sy = rail(xx) + yy
      let rider = rgb(xx, sy)
      if (yy > 11 && xx < 619) {
        let shadow = S(13, 16, yy) * S(24, 20, yy) * S(534, 575, xx) * S(620, 607, xx)
        let amount = shadow * clamp((141 - rider[1]) / 140)
        ground = ground.map((c) => c * (1 - 0.96 * amount))
      }
      if (xx < 588) return ground
      let wheel = (cx, cy) => {
        let rr = hypot(xx - cx, sy - cy)
        return S(2.2, 0.5, abs(rr - 9.42))
      }
      let silhouette = max(S(-1, -4, yy) * separation(rider, ground), S(123, 73, rider[1]))
      let rim = max(wheel(600.3, 490.7), wheel(630.1, 489.2))
      let gate = S(588, 591, xx) * S(643, 640, xx) * S(-38, -32, yy) * S(23, 19.5, yy)
      return blend(ground, rider, gate * max(rim * 0.96, silhouette))
    } else if (y > 64 && yy < -61) {
      u += 4 * drift * S(-60, -92, yy)
    }
  } else if (id == 6) {
    if (y > 790) {
      let w = S(791, 817, y) * S(884, 863, y) * S(0, 50, x) * S(305, 226, x)
      u -= p * 66 * w
      v += sin(t * 8) * 1.7 * w
    }
  } else if (id == 8) {
    let h = S(1130, 1330, x) * S(739, 608, y)
    u -= 5.2 * h * p
    v += 11.5 * h * p
  } else if (id == 9) {
    let w = S(485, 452, y) * S(300, 362, y) * S(436, 522, x)
    v += w * (sin(x * 0.037 + y * 0.43 - 7 * t) * 1.18 + 0.86 * sin(x * 0.018 - y * 0.3 + t * 3.2))
  } else if (id == 10) {
    let w = S(1202, 1290, x) * S(530, 588, y)
    u += w * 29 * p
    v += w * 1.55 * sin(5 * t)
  } else if (id == 11) {
    if (y < 740) {
      let fade = S(1500, 1070, x) * S(390, 470, y)
      u += fade * drift * 25
      lift = 24 * gauss((x - 1300 + 1080 * p) / 234) * S(420, 471, y) * S(721, 603, y)
    }
  } else if (id == 13) {
    // The inner courtyard is farther away than the brick arch.
    let portal = S(428, 524, y - 238 * sq((x - 836) / 836))
    u += portal * drift * 18
  } else if (id == 14) {
    let w = S(891, 1086, x) * S(532, 433, y) * S(1663, 1566, x)
    u -= w * drift * 24
    v -= w * drift * 13
  } else if (id == 15) {
    // The cart advances towards the camera on rails vanishing at (605,752).
    let a = atan2(x - 1246, 625)
    let gate = S(610, 800, x) * S(485, 533, y) * S(593, 763, y - 0.22 * (x - 1250))
    let advance = 0.058 * drift * gate
    u -= (x - 605) * advance
    v -= (y - 752) * advance
    lift = 8.2 * gauss(a * 3.5) * S(422, 597, y) * p
  } else if (id == 16) {
    lift = 4 * gauss((x - 480 - 590 * p) / 274) * S(448, 549, y)
  } else if (id == 18) {
    shade += 0.048 * gauss((x - 1160 + 758 * p) / 236)
  } else if (id == 19) {
    shade += 0.065 * (p - 0.25) * S(326, 564, y)
  } else if (id == 20) {
    let d = 450 + sq((x - 836) / 836) * 161
    let w = S(d - 10, d - 108, y)
    v += w * (drift * 19 + 2 * sin(t * 12))
    u += w * drift * 24
  } else if (id == 21) {
    // Fast water has short, overlapping exposures, unlike the surrounding rock.
    let w = S(1010, 1276, x) * S(1470, 1350, x) * S(563, 514, y)
    if (w > 0.003) {
      let time = t + 0.0037 * sin(x * 0.21)
      let f = time * 3.2,
        pa = f - Math.floor(f),
        pb = f + 0.5 - Math.floor(f + 0.5)
      let k = 558 + 92 * sin(x * 0.05)
      let drop = (phase) => {
        let dy = (phase - 0.5) * k * 0.316
        return rgb(x + dy * 0.226, y - dy)
      }
      let weight = sq(sin(pa * 3.141593))
      return blend(rgb(x, y), blend(drop(pb), drop(pa), weight), 0.91 * w * S(1, 65, y))
    }
    if (y > 599) u += S(605, 778, y) * drift * 33
  } else if (id == 23) {
    lift = 26 * gauss((x - 130 - 1770 * p) / 206) * S(452, 588, y) * S(891, 716, y)
  } else if (id == 24) {
    // A very small arc of travel on a wheel turning once every few minutes.
    let dx = 38 * drift
    let rx = x - 836
    let w = S(870, 728, y)
    u -= dx * w
    v -= ((dx * rx) / 1660) * w
  } else if (id == 25) {
    let wu = x - 837.5,
      wv = y - 670.4,
      rr = sq(wu) + sq(wv)
    if (rr < 16000) {
      let a = 0.034 * drift * S(126, 114, sqrt(rr)) * S(9, 27, sqrt(rr))
      let lock = S(28, 67, wv) * S(wv * 0.52, wv * 0.42, abs(wu))
      a *= 1 - lock
      u += a * wv
      v -= a * wu
    }
    if (y > 817) {
      let w = S(817, 851, y)
      u += w * (2.55 * sin(y * 0.67 + t * 7.2) + 2.7 * sin(y * 0.125 + t * 3 + x * 0.009))
      v += w * 1.2 * sin(y * 0.13 - t * 6 + x * 0.014)
    }
  }
  if ((id == 10 || id == 11) && y > 743) {
    let g = S(743, 808, y)
    u += g * (3.4 * sin(y * 0.32 + 4.5 * t) + 1.1 * sin(y * 0.16 - 5.6 * t + x * 0.039))
    v += g * (1.45 * sin(y * 0.173 - 4.6 * t + x * 0.027))
  }

  const c = rgb(u, v)
  if (id === 24 || id === 25)
    shade += S(64, 213, max(...c)) * S(344, 493, y) * 0.12 * sin(x * 0.019 - p * 3.8)
  c[0] = c[0] * shade + lift
  c[1] = c[1] * shade + lift * 0.857
  c[2] = c[2] * shade + lift * 0.705
  return c
}
function camera(img, shot, cal, id, cut, fps, c, width) {
  const rgb = pixels(img),
    h = (width * 9) / 16,
    frame = c.createImageData(width, h),
    b = frame.data
  const [a, z] = shot.scale || [1.015, 1.03]
  const fit = Math.max(0.505 / cal.curve[0], 0.495 / (1 - cal.curve[0]))
  const extra = Math.max(0, fit + Math.abs(shot.pan || 0) + 0.002 - Math.min(a, z))
  return (f) => {
    const progress = (f - cut.frame) / Math.max(1, cut.stop - cut.frame - 1),
      dt = (f - cut.frame) / fps
    const q = travel(cut, f)
    const zoom = id ? mix(a, z, q) : mix(a, z, q) + extra
    const rays = Array.from({ length: width }, (_, i) =>
      ray(((i + 0.5) * 1920) / width, cal, zoom, (shot.pan || 0) * (q - 0.5), id, q),
    )
    for (let j = 0, k = 0; j < h; j++) {
      const y = ((j + 0.5) * 1920) / width
      for (let i = 0; i < width; i++) {
        const r = rays[i],
          v = sourceY(r, y, id, q)
        const color = id ? capture(rgb, id, r.u, v, q, dt) : rgb(r.u, v)
        b[k++] = color[0]
        b[k++] = color[1]
        b[k++] = color[2]
        b[k++] = 255
      }
    }
    c.putImageData(frame, 0, 0)
    return { progress, q, dt }
  }
}
module.exports = { camera, ray, sourceY, travel }
