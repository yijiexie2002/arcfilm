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
      const score = (left + right - Math.abs(left - right) * 0.6) / 104 - 0.12 * Math.abs(y / h - 0.5)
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
