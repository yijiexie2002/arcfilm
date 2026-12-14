const fs = require('node:fs')
const path = require('node:path')
const { atmosphere } = require('./compose')
const rhythm = require('../assets/rhythm.json')

// One shared composition brief, so the camera cut can carry the same curve
// from, for example, a mountainside to a ceramic rim.
const style = [
  '单张 16:9 满版横幅电影静帧。实景摄影质感，自然的侧逆光，保留高光层次和细微不完美。克制的色彩，真实的材质、透视、景深和比例。',
  '从主体中找到一道自然向上隆起的轮廓。轮廓顶点放在画面正中心，左右向下舒展出画，重心在下半部。上方留一片干净的背景，尤其画面横向中央、纵向 35% 到 48% 的区域。',
  '只画一个连贯的场景，不叠字、图标、水印、边框、分格，不出现可识别的公众人物或知名虚构角色。',
].join('\n')

function createFilm(topic, plan) {
  const { fps, totalFrames, frames, end } = rhythm
  if (plan.shots?.length !== frames.length) throw Error('规划结果需要 27 个镜头。')
  return validate({
    version: 1,
    topic,
    title: plan.title,
    brand: plan.brand,
    fps,
    totalFrames,
    end: [...end],
    ...(plan.sources?.length ? { sources: plan.sources } : {}),
    style,
    shots: plan.shots.map(({ caption, prompt }, i) => ({
      frame: frames[i],
      caption,
      image: 'images/' + String(i + 1).padStart(2, '0') + '.png',
      prompt,
      focus: 'auto',
      targetY: 0.505,
      scale: i % 4 === 2 ? [1.1, 1.055] : [1.045, 1.085],
      travel: [i % 2 ? 0.009 : -0.009, 0],
      ink: 'auto',
      effect: atmosphere(caption),
    })),
  })
}

function check(ok, message) {
  if (!ok) throw new Error(message)
}
function bounded(x, a, b) {
  return Number.isFinite(x) && x >= a && x <= b
}
function line(s, max = 80) {
  return typeof s === 'string' && s.trim() && Array.from(s).length <= max && !/[\x00-\x1f]/u.test(s)
}
function validate(film) {
  check(film?.version === 1, 'film.json 的 version 应为 1。')
  check(
    line(film.topic, 200) && line(film.title, 60) && line(film.brand, 80),
    '主题、片名与片尾字标必须是单行短文字。',
  )
  check(!film.style || typeof film.style === 'string', 'style 应为文本。')
  check(
    !film.sources ||
      (Array.isArray(film.sources) &&
        film.sources.every((u) => line(u, 3000) && /^https?:\/\//i.test(u))),
    'sources 应为网页链接列表。',
  )
  check(
    Array.isArray(film.shots) && film.shots.length > 0 && film.shots.length <= 100,
    '需要 1 至 100 个镜头。',
  )
  check(
    Array.isArray(film.end) && film.end.length === 3,
    'end 应该包含中文片名、字标、回环的三个起始帧。',
  )
  check(
    Number.isInteger(film.fps) &&
      bounded(film.fps, 1, 60) &&
      Number.isInteger(film.totalFrames) &&
      bounded(film.totalFrames, 1, film.fps * 300),
    '帧率或片长无效。',
  )
  const frames = [...film.shots.map((s) => s?.frame), ...film.end, film.totalFrames]
  check(
    frames[0] === 0 && frames.every((f, i) => Number.isInteger(f) && (!i || f - frames[i - 1] >= 2)),
    '从第 0 帧开始，相邻切点至少间隔 2 帧。',
  )
  const used = new Set()
  for (const [i, s] of film.shots.entries()) {
    const label = '第 ' + (i + 1) + ' 镜'
    check(
      line(s.caption, 16) && typeof s.prompt === 'string' && s.prompt.trim(),
      label + '需要简洁的介绍和生图提示。',
    )
    check(
      typeof s.image === 'string' && /^images\/[\p{L}\p{N}_-]+\.(png|jpe?g|webp)$/iu.test(s.image),
      label + '图片路径须为 images/文件名.png、jpg 或 webp。',
    )
    check(!used.has(s.image.toLowerCase()), label + '图片文件名重复。')
    used.add(s.image.toLowerCase())
    const pair = (p, min, max) =>
      p == null || (Array.isArray(p) && p.length === 2 && p.every((n) => bounded(n, min, max)))
    check(
      (s.focus === 'auto' || pair(s.focus, 0, 1)) &&
        pair(s.scale, 1, 5) &&
        pair(s.travel, -1, 1) &&
        bounded(s.targetY ?? 0.505, 0, 1) &&
        bounded(s.exposure ?? 1, 0.1, 2) &&
        bounded(s.shade ?? 0, 0, 1),
      label + '构图或明暗参数超出范围。',
    )
    check(
      ['dark', 'light', 'auto'].includes(s.ink ?? 'auto'),
      label + '的 ink 应为 dark、light 或 auto。',
    )
  }
  return film
}

function readFilm(dir) {
  return validate(JSON.parse(fs.readFileSync(path.join(dir, 'film.json'), 'utf8')))
}
function promptFor(film, sh) {
  return [film.style, '主题为「' + film.topic + '」。本镜内容如下。', sh.prompt]
    .filter(Boolean)
    .join('\n\n')
}
function board(film) {
  let sections = [
    '# ' + film.title,
    film.style,
    ...film.shots.map(
      (s, i) =>
        '## ' +
        String(i + 1).padStart(2, '0') +
        '　' +
        s.caption +
        '　' +
        (s.frame / film.fps).toFixed(2) +
        ' s\n\n' +
        s.image +
        '\n\n' +
        s.prompt,
    ),
  ]
  if (film.sources?.length)
    sections.push('## 选题参考\n\n' + film.sources.map((url) => '- ' + url).join('\n'))
  return sections.filter(Boolean).join('\n\n') + '\n'
}
function saveFilm(dir, film, origin) {
  fs.mkdirSync(path.join(dir, 'images'), { recursive: true })
  fs.writeFileSync(
    path.join(dir, 'film.json'),
    JSON.stringify({ ...validate(film), origin }, null, 2) + '\n',
    { flag: 'wx' },
  )
  fs.writeFileSync(path.join(dir, 'storyboard.md'), board(film))
}
function imagePath(dir, shot) {
  const base = path.join(dir, 'images'),
    file = path.join(dir, shot.image)
  for (const p of [base, file])
    if (fs.lstatSync(p, { throwIfNoEntry: false })?.isSymbolicLink())
      throw Error('图片和图片目录请使用普通文件路径。')
  return file
}
function timeline(film, beats) {
  const frames = [...film.shots.map((s) => s.frame), ...film.end]
  const labels = [...film.shots.map((s) => s.caption), film.title, film.brand, film.shots[0].caption]
  return (beats?.frames ?? frames).map((frame, i, cuts) => ({
    caption: labels[i],
    frame,
    stop: cuts[i + 1] ?? film.totalFrames,
    planned: frames[i],
    onset: beats?.onsets[i] ?? null,
  }))
}
function stamp(frame, fps) {
  const ms = Math.round((frame * 1000) / fps)
  return new Date(ms).toISOString().slice(11, 23).replace('.', ',')
}
function writeTimeline(dir, film, cues) {
  const { fps } = film
  const subtitles = cues.map(({ caption, frame, stop }, i) =>
    [i + 1, stamp(frame, fps) + ' --> ' + stamp(stop, fps), caption, ''].join('\n'),
  )
  const rows = cues.map(({ caption, frame, stop, planned, onset }) =>
    [
      /^[=+\-@]/.test(caption) ? "'" + caption : caption,
      planned,
      frame,
      (frame / fps).toFixed(4),
      (stop / fps).toFixed(4),
      onset == null ? '' : onset.toFixed(4),
      onset == null ? '' : ((frame / fps - onset) * 1000).toFixed(1),
    ].join('\t'),
  )
  fs.writeFileSync(path.join(dir, 'captions.srt'), subtitles.join('\n'))
  fs.writeFileSync(
    path.join(dir, 'cuts.tsv'),
    ['文字\t原定帧\t画面帧\t起点(秒)\t终点(秒)\t起音(秒)\t偏差(ms)', ...rows, ''].join('\n'),
  )
  fs.writeFileSync(path.join(dir, 'storyboard.md'), board(film))
}
module.exports = {
  createFilm,
  readFilm,
  saveFilm,
  validate,
  promptFor,
  board,
  imagePath,
  timeline,
  writeTimeline,
}
