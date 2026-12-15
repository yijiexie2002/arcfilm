const fs = require('node:fs')
const path = require('node:path')
const { atmosphere } = require('./compose')
const rhythm = require('../assets/rhythm.json')

// One shared composition brief, so the camera cut can carry the same curve
// from, for example, a mountainside to a ceramic rim.
const style = [
  '单张 16:9 横幅电影静帧，写实纪实摄影，自然侧逆光、高光渐变和真实磨损。远近错落，有遮挡和空隙，避免等距排屋、过饱和、强 HDR 和塑料感。保持人物解剖、地平线与建筑透视自然。',
  '以实物的实体边缘承接一道浅拱 ∩。中心高点在画幅高度 50.5%，两端约 65.5%。禁止画线、鱼眼、拼图、文字、招牌、水印。横向 29%–71%、纵向 35%–48% 留低对比空白，人物、树枝、车辆在侧面，全程避让。不要出现公众人物或知名虚构角色。',
].join('\n')

const pictureFrames = rhythm.frames.filter((f) => f !== 110 && f !== 216)
function createFilm(topic, plan) {
  const { fps, totalFrames, end } = rhythm
  if (plan.shots?.length !== pictureFrames.length) throw Error('需要 25 张画面。')
  return validate({
    version: 2,
    topic,
    title: plan.title,
    brand: plan.brand,
    fps,
    totalFrames,
    end: [...end],
    ...(plan.sources?.length ? { sources: plan.sources } : {}),
    style,
    shots: plan.shots.map(
      ({ caption, prompt, source, edge, identity, view, motion, effect }, i) => ({
        frame: pictureFrames[i],
        caption,
        prompt,
        source,
        edge,
        identity,
        view,
        motion,
        image: 'images/' + String(i + 1).padStart(2, '0') + '.png',
        curve: 'auto',
        scale:
          i === 11
            ? [1.135, 1.015]
            : i === 4
              ? [1.025, 1.065]
              : i % 2
                ? [1.036, 1.021]
                : [1.014, 1.032],
        pan: i % 3 === 1 ? 0.006 : 0,
        ink: 'auto',
        effect: effect || atmosphere(caption),
        ...(i === 4 || i === 11 ? { accent: { frame: i === 4 ? 110 : 216, label: motion } } : {}),
      }),
    ),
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
  check([1, 2].includes(film?.version), 'film.json 的 version 应为 1 或 2。')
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
    frames[0] === 0 &&
      frames.every((f, i) => Number.isInteger(f) && (!i || f - frames[i - 1] >= 2)),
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
    if (film.version === 2) {
      check(
        !s.plate || (Number.isInteger(s.plate) && bounded(s.plate, 1, 25)),
        label + '样片编号无效',
      )
      for (const k of ['edge', 'identity', 'view', 'motion'])
        check(line(s[k], 300), label + '需要填写 ' + k)
      check(
        !s.source ||
          (film.sources?.includes(s.source) &&
            URL.canParse(s.source) &&
            !new URL(s.source).username &&
            !new URL(s.source).password),
        label + '出处需要列入 sources',
      )
      const v = s.curve
      check(
        v === 'auto' ||
          (Array.isArray(v) &&
            v.length === 4 &&
            bounded(v[0], 0.2, 0.74) &&
            v.slice(1, 3).every((x) => bounded(x, 0.015, 0.48) && v[0] + x < 0.98) &&
            bounded(v[3], -0.6, 0.6)),
        label + '弧线参数超出范围',
      )
      check(bounded(s.pan ?? 0, -0.1, 0.1), label + '水平移动量无效')
      if (s.accent)
        check(
          Number.isInteger(s.accent.frame) &&
            s.accent.frame >= s.frame + 2 &&
            s.accent.frame <= frames[i + 1] - 2 &&
            line(s.accent.label, 300),
          label + '镜内动作必须位于镜内',
        )
    }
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
  return [
    film.style,
    '主题为「' + film.topic + '」。本镜内容如下。',
    sh.prompt,
    sh.edge && [sh.view, sh.identity, '承接弧线的实物边缘为' + sh.edge, sh.motion].join('。'),
  ]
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
        (s.edge
          ? [
              s.view,
              s.identity,
              '弧线取自' + s.edge,
              s.motion,
              s.source || '待核实题材',
              s.accent ? '镜内动作 @ ' + s.accent.frame + ' 帧' : '',
            ]
              .filter(Boolean)
              .join(' · ') + '\n\n'
          : '') +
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
  const events = film.shots.flatMap((s, shot) => [
    {
      frame: s.frame,
      shot,
      caption: s.caption,
      kind: shot && s.caption === film.shots[shot - 1].caption ? '换画' : '切镜',
      label: s.edge || '',
    },
    ...(film.version === 2 && s.accent
      ? [{ ...s.accent, shot, caption: s.caption, kind: '动作' }]
      : []),
  ])
  film.end.forEach((frame, i) =>
    events.push({
      frame,
      caption: [film.title, film.brand, film.shots[0].caption][i],
      kind: ['片名', '字标', '回环'][i],
    }),
  )
  return events.map((e, i) => ({
    ...e,
    planned: e.frame,
    frame: beats?.frames[i] ?? e.frame,
    stop: beats?.frames[i + 1] ?? events[i + 1]?.frame ?? film.totalFrames,
    onset: beats?.onsets[i] ?? null,
  }))
}
function pictures(cues) {
  const cuts = cues.filter((c) => c.kind !== '动作')
  return cuts.map((c, i) => ({
    ...c,
    stop: cuts[i + 1]?.frame ?? c.stop,
    accent: cues.find((q) => q.kind === '动作' && q.shot === c.shot)?.frame,
  }))
}
function subtitlesFor(cues) {
  const groups = []
  for (const c of cues) {
    if (c.kind === '动作' || c.kind === '换画') groups.at(-1).stop = c.stop
    else groups.push({ ...c })
  }
  return groups
}
function stamp(frame, fps) {
  const ms = Math.round((frame * 1000) / fps)
  return new Date(ms).toISOString().slice(11, 23).replace('.', ',')
}
function writeTimeline(dir, film, cues) {
  const { fps } = film
  const subtitles = subtitlesFor(cues).map(({ caption, frame, stop }, i) =>
    [i + 1, stamp(frame, fps) + ' --> ' + stamp(stop, fps), caption, ''].join('\n'),
  )
  const rows = cues.map(({ caption, frame, stop, planned, onset, kind, label, shot }) =>
    [
      /^[=+\-@]/.test(caption) ? "'" + caption : caption,
      planned,
      frame,
      (frame / fps).toFixed(4),
      (stop / fps).toFixed(4),
      onset == null ? '' : onset.toFixed(4),
      onset == null ? '' : ((frame / fps - onset) * 1000).toFixed(1),
      kind,
      shot == null ? '' : film.shots[shot].image,
      label?.replace(/^(?=[=+@-])/, "'"),
    ].join('\t'),
  )
  fs.writeFileSync(path.join(dir, 'captions.srt'), subtitles.join('\n'))
  fs.writeFileSync(
    path.join(dir, 'cuts.tsv'),
    [
      '文字\t原定帧\t画面帧\t起点(秒)\t终点(秒)\t起音(秒)\t偏差(ms)\t事件\t画面\t动作或弧线',
      ...rows,
      '',
    ].join('\n'),
  )
  fs.writeFileSync(path.join(dir, 'storyboard.md'), board(film))
}
module.exports = {
  createFilm,
  style,
  pictures,
  subtitlesFor,
  readFilm,
  saveFilm,
  validate,
  promptFor,
  board,
  imagePath,
  timeline,
  writeTimeline,
}
