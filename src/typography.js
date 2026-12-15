const { GlobalFonts, createCanvas } = require('@napi-rs/canvas')
const fs = require('node:fs')
const path = require('node:path')

// Skia uses the first face in a collection. On macOS this is Songti Black,
// which is missing some place names. Select the original edit's weights in
// a private memory buffer without changing or exporting any system font.
const registered = new Set()
function macFace(name, index) {
  if (process.platform !== 'darwin') return
  const file = '/System/Library/Fonts/Supplemental/' + name + '.ttc'
  const alias = 'Arc' + name
  if (registered.has(alias)) return alias
  if (!fs.existsSync(file)) return
  const data = fs.readFileSync(file)
  if (data.toString('ascii', 0, 4) !== 'ttcf' || data.readUInt32BE(8) <= index) return
  const offset = 12 + 4 * index,
    orig = data.readUInt32BE(12)
  data.writeUInt32BE(data.readUInt32BE(offset), 12)
  data.writeUInt32BE(orig, offset)
  if (GlobalFonts.register(data, alias)) {
    registered.add(alias)
    return alias
  }
}

function fonts() {
  const system = GlobalFonts.families.map((f) => f.family)
  function stack(file, alias, native, candidates) {
    if (file && !GlobalFonts.registerFromPath(path.resolve(file), alias))
      throw Error('无法加载字体 ' + file)
    const families = [
      file ? alias : native,
      ...candidates.filter((name) => system.includes(name)),
    ].filter(Boolean)
    return families.map((f) => '"' + f + '"').join(',')
  }
  const han = stack(process.env.ARCFILM_FONT, 'ArcHan', macFace('Songti', 1), [
    'Songti SC',
    'Noto Serif CJK SC',
    'Source Han Serif SC',
    'Noto Serif SC',
    'SimSun',
    'STSong',
    'Noto Serif CJK JP',
    'Noto Sans CJK SC',
    'Noto Sans CJK JP',
    'Hiragino Sans GB',
    'Heiti TC',
    'PingFang SC',
    'Microsoft YaHei',
    'WenQuanYi Zen Hei',
    'Droid Sans Fallback',
  ])
  if (!han)
    throw Error(
      '找不到中文字体。请安装 fonts-noto-cjk，或将 ARCFILM_FONT 指向支持中文的 .otf 或 .ttf 文件。',
    )
  const latin =
    stack(process.env.ARCFILM_ROMAN_FONT, 'ArcRoman', macFace('Baskerville', 4), [
      'Baskerville',
      'Georgia',
      'Liberation Serif',
      'Times New Roman',
      'DejaVu Serif',
    ]) || han
  return { han, latin }
}
function checkText(film, faces) {
  const ctx = createCanvas(160, 160).getContext('2d'),
    missing = new Set()
  const main = film.shots.map((s) => s.caption).join('') + film.title
  for (const [text, family] of [
    [main, faces.han],
    [film.brand, /\p{Script=Han}/u.test(film.brand) ? faces.han : faces.latin],
  ]) {
    ctx.font = '118px ' + family
    // A missing-glyph box has real metrics. Compare its raster, not just advance width.
    const raster = (ch) => {
      ctx.clearRect(0, 0, 160, 160)
      ctx.fillText(ch, 12, 120)
      return Buffer.from(ctx.getImageData(0, 0, 160, 160).data)
    }
    const tofu = raster(String.fromCodePoint(0x10ffff))
    for (const ch of new Set(text)) {
      if (
        ch.trim() &&
        (!ctx.measureText(ch).actualBoundingBoxRight ||
          /[\p{Cn}\p{Cs}]/u.test(ch) ||
          raster(ch).equals(tofu))
      )
        missing.add(ch)
    }
  }
  if (missing.size)
    throw Error(
      '字体缺少「' + [...missing].join('') + '」，请设置 ARCFILM_FONT 或 ARCFILM_ROMAN_FONT。',
    )
}

function chooseInk(canvas) {
  // Choose once per shot, never flicker as the camera moves.
  const ctx = canvas.getContext('2d'),
    w = canvas.width,
    h = canvas.height
  const area = ctx.getImageData(w * 0.36, h * 0.376, w * 0.28, h * 0.095).data
  let sum = 0
  for (let i = 0; i < area.length; i += 4)
    sum += 0.2126 * area[i] + 0.7152 * area[i + 1] + 0.0722 * area[i + 2]
  const value = (sum * 4) / area.length
  return value > 159
    ? { ink: 'dark', shade: 0 }
    : { ink: 'light', shade: Math.max(0, (value - 54) * 0.0039) }
}

function fitText(c, text, family, size, maxWidth) {
  c.font = size + 'px ' + family
  const k = Math.min(1, maxWidth / c.measureText(text).width)
  c.font = size * k + 'px ' + family
  return c.measureText(text).width
}

module.exports = { fonts, checkText, chooseInk, fitText }
