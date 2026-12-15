#!/usr/bin/env node
const fs = require('node:fs')
const path = require('node:path')
const { parseArgs } = require('node:util')
const { extractTopic, offlinePlan } = require('./plan')
const { planWithAI, generateImage } = require('./providers')

const example = path.resolve(__dirname, '..', 'examples', 'zixing')
const run = 'npx --yes github:yijiexie2002/arcfilm#v' + require('../package.json').version
const help = `ArcFilm  /  一句话宣传片  ·  Node.js 20+

在想保存作品的目录运行
  ${run} demo
  ${run} "泉州宣传片"
  ${run} doctor

  demo                无参数默认演示，生成 outputs/zixing/film.mp4
  "泉州宣传片"        生成离线分镜，缺图时导出 outputs/泉州-draft/draft.mp4
  doctor              检查中文字体、FFmpeg 和内置样片，不生成文件
  render 项目目录     使用现有分镜和图片在本地渲染
  generate 项目目录 --ai   付费补齐缺图并渲染

只在显式添加 --ai 时调用付费接口。默认无声，可加 --music 本地文件。
已下载源码时也可运行 npm run demo 或 npm run film -- "泉州宣传片"。

  --plan          只写分镜和提示词。配合 --ai 时只调用规划接口
  --ai            调用付费 OpenAI 接口，需设置 OPENAI_API_KEY
  --project 目录  指定项目，默认 projects/主题。自动模式另存为 主题-ai
  --draft         缺图时用抽象图形预演，带预演字样
  --proof         只检查首帧、逐镜预览、时间表和字幕
  --width 960     画面宽度，32 的倍数。成片默认 1920，预演 960
  --shot 序号    仅生成指定缺图，保留已有文件，跳过整片渲染
  --music 文件    使用本地音轨，默认无声
  --sync fixed    保留原切点，默认 auto 就近对齐起音
  --copy-audio    复制完整兼容音轨并校验，音乐须与影片等长
  --out 目录      默认 outputs/项目名
  -h, --help      查看帮助`

function doctor() {
  const { spawnSync } = require('node:child_process')
  const { fonts, checkText } = require('./typography')
  const { readFilm, imagePath } = require('./project')
  const film = readFilm(example)
  for (const shot of film.shots) {
    if (
      shot.plate &&
      !require('./picture').plateId(shot, fs.readFileSync(imagePath(example, shot)))
    )
      throw Error('内置底图校验失败 ' + shot.image)
    if (!fs.statSync(imagePath(example, shot), { throwIfNoEntry: false })?.isFile())
      throw Error('缺少内置样片素材 ' + shot.image)
  }
  console.log(
    '内置样片　' +
      film.title +
      '，' +
      film.shots.length +
      ' 张画面，' +
      new Set(film.shots.map((s) => s.caption)).size +
      ' 组题字',
  )
  const faces = fonts()
  checkText(film, faces)
  console.log('中文字体　' + faces.han)
  const encoder = require('./encode').findEncoder()
  const result = spawnSync(encoder, ['-hide_banner', '-encoders'], {
    encoding: 'utf8',
    windowsHide: true,
  })
  if (result.status !== 0 || !/\blibx264\b/.test(result.stdout))
    throw Error('需要支持 libx264 的 FFmpeg，请检查 FFMPEG_PATH。')
  console.log('FFmpeg　' + encoder + '（libx264）')
  console.log('检查通过。输出目录　' + path.resolve('outputs'))
}

function slug(topic) {
  const name = Array.from(
    topic
      .normalize('NFC')
      .replace(/[^\p{L}\p{N} _-]/gu, '')
      .trim()
      .replace(/\s+/g, '-'),
  )
    .slice(0, 52)
    .join('')
  if (!name) throw Error('请输入有效主题。')
  return /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(name) ? 'film-' + name : name
}
async function fill(dir, film, generate = generateImage, number) {
  const { promptFor, imagePath } = require('./project')
  if (number != null && (!Number.isInteger(number) || number < 1 || number > film.shots.length))
    throw Error('--shot 请输入有效的画面序号。')
  const selected = number ? [film.shots[number - 1]] : film.shots
  for (const s of selected) {
    const file = imagePath(dir, s)
    if (fs.existsSync(file)) {
      try {
        await require('./images').readImage(file)
      } catch {
        throw Error('已有图片损坏，请先移走或更换 ' + s.image)
      }
    }
  }
  const pending = selected.filter((s) => !fs.existsSync(imagePath(dir, s)))
  if (film.version === 2 && pending.some((s) => !s.source || s.identity.startsWith('待核实')))
    throw Error('请先补齐真实题材、辨识物与 source 出处。')
  if (pending.some((s) => !s.image.endsWith('.png'))) throw Error('API 生图请用 .png 文件名。')
  if (pending.length)
    console.log(
      '将通过 OpenAI 生成 ' + pending.length + ' 张图，按 API 用量计费。已存在的图片会跳过。',
    )
  for (const [i, s] of pending.entries()) {
    console.log(s.image, i + 1 + '/' + pending.length + '　' + s.caption)
    await generate(promptFor(film, s), imagePath(dir, s))
  }
}
function options(args) {
  const flags = { help: { type: 'boolean', short: 'h' } }
  for (const k of ['ai', 'plan', 'proof', 'draft', 'copy-audio']) flags[k] = { type: 'boolean' }
  for (const k of ['project', 'out', 'music', 'sync', 'width', 'shot'])
    flags[k] = { type: 'string' }
  return parseArgs({ args, options: flags, allowPositionals: true })
}

async function main(args = process.argv.slice(2)) {
  const { values: v, positionals: words } = options(args)
  if (v.help) {
    console.log(help)
    return
  }
  if (!words.length) words.push('demo')
  if (words[0] === 'doctor') {
    if (words.length !== 1 || Object.keys(v).length) throw Error('doctor 无需其他参数。')
    return doctor()
  }
  const command = ['demo', 'render', 'generate'].includes(words[0]) ? words[0] : 'new'
  if (v.shot != null && command !== 'generate') throw Error('--shot 只适用于 generate。')
  if (command === 'demo' && (words.length !== 1 || v.project || v.plan || v.ai))
    throw Error('demo 只在本地渲染内置样片。创作新片请直接输入主题，例如「泉州宣传片」。')
  if (['render', 'generate'].includes(command) && (words.length !== 2 || v.project || v.plan))
    throw Error('请在 ' + command + ' 后指定一个已有项目目录。')
  if (command === 'render' && v.ai)
    throw Error('render 只在本地渲染。生成图片请使用 generate 目录 --ai。')
  if (command === 'generate' && !v.ai)
    throw Error('generate 会调用付费生图接口，需要显式添加 --ai。')
  if (v.ai && v.draft) throw Error('预演请去掉 --ai。')
  if (
    v.width !== undefined &&
    (!Number.isInteger(+v.width) || +v.width < 320 || +v.width > 3840 || +v.width % 32)
  )
    throw Error('--width 需要 320 到 3840 之间的 32 的倍数。')
  if (v.sync && !['fixed', 'auto'].includes(v.sync)) throw Error('--sync 可选 auto 或 fixed。')
  if (v['copy-audio'] && !v.music) throw Error('--copy-audio 需要 --music。')
  if (v.music && !fs.statSync(v.music, { throwIfNoEntry: false })?.isFile())
    throw Error('找不到音乐文件 ' + v.music)
  const { createFilm, saveFilm, readFilm, imagePath } = require('./project')
  let dir,
    film,
    draft = !!v.draft
  if (command === 'new') {
    const request = words.join(' '),
      topic = extractTopic(request)
    const zixing = !v.ai && /^(湖南省?)?资兴市?$/.test(topic)
    const bundled = zixing && !v.project && !v.plan
    dir = bundled
      ? example
      : path.resolve(v.project || path.join('projects', slug(topic) + (v.ai ? '-ai' : '')))
    if (fs.existsSync(path.join(dir, 'film.json'))) {
      film = readFilm(dir)
      if (!bundled && (film.topic !== topic || (v.ai && film.origin !== 'ai')))
        throw Error(
          '已有其他项目。请用 --project 指定新目录，或用 generate 目录 --ai 补齐现有分镜。',
        )
      console.log('沿用已有分镜。要更换创意，请用 --project 另存。')
    } else {
      if (v.ai)
        console.log(
          '将请求一次 OpenAI 分镜规划，可能使用网络搜索。' +
            (v.plan ? '' : '随后逐镜生成 25 张图片。'),
        )
      const plan = v.ai
        ? await planWithAI(topic, request)
        : zixing
          ? readFilm(example)
          : offlinePlan(topic)
      film = createFilm(topic, plan)
      saveFilm(dir, film, v.ai ? 'ai' : 'offline')
      if (!v.ai && !zixing && !plan.sources?.length)
        console.log('离线草案使用通用意象，请核对并换成主题专属细节。')
    }
    if (!v.ai && film.shots.some((s) => !fs.existsSync(imagePath(dir, s)))) draft = true
  } else {
    dir = command === 'demo' ? example : path.resolve(words[1])
    film = readFilm(dir)
  }
  console.log('项目文件　' + path.join(dir, 'film.json'))
  if (v.plan) return
  if (v.ai) {
    // Find obvious local blockers before issuing any image requests.
    const { fonts, checkText } = require('./typography')
    checkText(film, fonts())
    if (!v.proof) require('./encode').findEncoder()
    await fill(dir, film, generateImage, v.shot == null ? undefined : Number(v.shot))
    if (v.shot != null) {
      console.log('单镜处理结束。已存在的图片保持原样。请运行 render 加 --proof 校对。')
      return
    }
  }
  if (draft) console.log('分镜预演　缺图处使用抽象图形，正式渲染须补齐素材。')
  if (!v.music) console.log('无声输出　可用 --music 接入本地配乐。')
  const { render } = require('./render')
  const r = await render(dir, {
    out: v.out,
    width: v.width ? Number(v.width) : draft ? 960 : 1920,
    draft,
    proof: !!v.proof,
    music: v.music,
    sync: v.sync,
    copyAudio: !!v['copy-audio'],
  })
  console.log('逐镜预览　' + path.join(r.out, 'contact.jpg'))
  if (film.version === 2) console.log('弧线校对　' + path.join(r.out, 'guide.jpg'))
  if (r.video && film.version === 2) console.log('逐帧审片　' + path.join(r.out, 'review.html'))
  if (r.video) console.log('视频文件　' + r.video)
  if (r.marked) console.log('复用人工对点　' + (r.cues.length - 1) + ' / ' + (r.cues.length - 1))
  else if (v.music && v.sync !== 'fixed')
    console.log(
      '匹配起音　' + r.cues.filter((c) => c.onset != null).length + ' / ' + (r.cues.length - 1),
    )
  return r
}
if (require.main === module)
  main().catch((e) => {
    console.error('ArcFilm　' + e.message)
    process.exitCode = 1
  })
module.exports = { main, fill, slug }
