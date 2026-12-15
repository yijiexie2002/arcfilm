const { createCanvas } = require('@napi-rs/canvas')

// Search a family of shallow arcs on a small RGB thumbnail. A coherent
// silhouette scores better than a bright specular point or a vertical edge.
function apex(image) {
  const w = 320,
    h = 180
  const c = createCanvas(w, h).getContext('2d')
  c.drawImage(image, 0, 0, w, h)
  const pixels = c.getImageData(0, 0, w, h).data
  const edges = new Float32Array(w * h)
  for (let i = 2 * w; i < w * (h - 2); i++) {
    let diff = 0
    for (let k = 0; k < 3; k++)
      diff += Math.abs(pixels[4 * (i - 2 * w) + k] - pixels[4 * (i + 2 * w) + k])
    edges[i] = Math.min(1, diff / 210)
  }
  let best = 0.32,
    center = 0.5
  for (let y = 62; y <= 118; y++)
    for (let curvature = 4; curvature <= 92; curvature += 4) {
      let left = 0,
        right = 0
      for (let dx = 0; dx < 104; dx += 2) {
        const at = (y + Math.round(curvature * ((2 * dx) / w) ** 2)) * w + w / 2
        left += edges[at - dx]
        right += edges[at + dx]
      }
      const score =
        (left + right - Math.abs(left - right) * 0.6) / 104 - 0.12 * Math.abs(y / h - 0.5)
      if (score > best) {
        best = score
        center = y / h
      }
    }
  return center
}

function compose(sh) {
  const fy = apex(sh.img)
  const fit = Math.max(1, ((sh.img.height / sh.img.width) * 16) / 9)
  const zoom = Math.max(sh.ty / fy, (1 - sh.ty) / (1 - fy)) / fit
  const extra = Math.max(0, zoom + 0.01 - Math.min(sh.za, sh.zb))
  sh.fy = fy
  sh.za += extra
  sh.zb += extra
}

function atmosphere(caption) {
  if (/蒸|出锅|热汤|面线糊|冲茶|热气/.test(caption)) return 'steam'
  if (/薄雾|云海|晨雾|雾漫/.test(caption)) return 'mist'
  if (/灯影入水|水波|港灯入水|湖面|江面|夜潮/.test(caption)) return 'water'
  if (/飞絮|浮尘|金粉/.test(caption)) return 'dust'
  return 'none'
}

module.exports = { apex, compose, atmosphere }

// Work in proportions of the image height. Each half of the edge has its
// own fall. Score support across bins so a single bright patch cannot win.
function contour(image) {
  const w = 320,
    h = 180,
    c = createCanvas(w, h).getContext('2d')
  c.drawImage(image, 0, 0, w, h)
  const data = c.getImageData(0, 0, w, h).data,
    edge = new Float32Array(w * h)
  for (let i = w * 2; i < w * (h - 2); i++) {
    let d = 0
    for (let k = 0; k < 3; k++) d += Math.abs(data[4 * (i - w * 2) + k] - data[4 * (i + w * 2) + k])
    // Disambiguate the four-pixel plateau around a hard edge.
    let center = 0
    for (let k = 0; k < 3; k++) center += Math.abs(data[4 * (i - w) + k] - data[4 * (i + w) + k])
    edge[i] = 0.75 * Math.min(1, d / 220) + 0.25 * Math.min(1, center / 220)
  }
  function side(y, sign) {
    let best = { score: 0, fall: 27 }
    for (let fall = 9; fall <= 63; fall++) {
      let score = 0,
        covered = 0
      for (let bin = 0; bin < 8; bin++) {
        let sum = 0
        for (let d = bin * 20; d < (bin + 1) * 20; d += 2)
          sum += edge[w * Math.round(y + fall * (d / 160) ** 2) + 160 + sign * d] || 0
        score += sum / 80
        if (sum > 3.6) covered++
      }
      score *= covered / 8
      if (score > best.score) best = { score, fall }
    }
    return best
  }
  let best = { score: 0, curve: [0.505, 0.15, 0.15, 0] }
  for (let y = 55; y < 119; y++) {
    const a = side(y, -1),
      b = side(y, 1)
    const score = Math.min(a.score, b.score) * 0.65 + (a.score + b.score) * 0.175
    if (score > best.score) best = { score, curve: [y / h, a.fall / h, b.fall / h, 0] }
  }
  return best
}
function arc(x) {
  return 545.4 + 2920 - Math.sqrt(2920 ** 2 - (x - 960) ** 2)
}
function calibrate(image, shot, plate) {
  const auto = shot.curve === 'auto' || (shot.plate && !plate && shot.recalibrated !== true)
  const { curve, score } = auto ? contour(image) : { curve: shot.curve, score: null }
  const [center, l, r] = curve
  const uncertain = auto && (score < 0.42 || Math.abs(l - r) > 0.085)
  const rigid = uncertain || shot.rigid === true
  const warning = uncertain
    ? '轮廓置信度低，已保留透视。请校准 curve 或重生成本镜。'
    : !plate &&
        (Math.max(Math.abs(l - 0.15), Math.abs(r - 0.15)) > 0.055 ||
          Math.abs(center - 0.505) > 0.09)
      ? '偏差较大，已限制校正。请检查两翼，必要时重构图。'
      : ''
  return { curve: uncertain ? [0.505, 0.15, 0.15, 0] : curve, score, rigid, warning }
}
Object.assign(module.exports, { arc, calibrate, contour })

// Fit once. Both the detector and the camera see this exact same crop.
function viewport(img) {
  const ratio = img.width / img.height
  if (ratio === 16 / 9) return img
  const w = Math.min(img.width, (img.height * 16) / 9),
    h = (w * 9) / 16
  const width = Math.max(16, Math.round(w / 16) * 16)
  const crop = createCanvas(width, (width * 9) / 16)
  crop
    .getContext('2d')
    .drawImage(img, (img.width - w) / 2, (img.height - h) / 2, w, h, 0, 0, width, (width * 9) / 16)
  return crop
}
module.exports.viewport = viewport
