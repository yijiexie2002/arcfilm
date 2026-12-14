#!/usr/bin/env node
const fs = require('node:fs')
const path = require('node:path')
const { parseArgs } = require('node:util')
const { createFilm, saveFilm, readFilm, promptFor, imagePath } = require('./project')
const { extractTopic, offlinePlan } = require('./plan')
const { planWithAI, generateImage } = require('./providers')
const { render } = require('./render')

const help = `ArcFilm  /  一句话宣传片

  npm run demo
  npm run film -- "做一支泉州的旅游宣传片"
  npm run film -- "做一支泉州的旅游宣传片" --ai --music track.wav
  npm run film -- render projects/泉州 --proof
  npm run film -- generate projects/泉州 --ai

  --plan          只写分镜和提示词。配合 --ai 时只调用规划接口
  --ai            调用付费 OpenAI 接口，需设置 OPENAI_API_KEY
  --project 目录  指定项目，默认 projects/主题。自动模式另存为 主题-ai
  --draft         缺图时用抽象图形预演，带预演字样
  --proof         只检查首帧、逐镜预览、时间表和字幕
  --width 960     画面宽度，32 的倍数。成片默认 1920，预演 960
  --music 文件    使用本地音轨，默认无声
  --sync fixed    保留原切点，默认 auto 就近对齐起音
  --copy-audio    复制完整兼容音轨并校验，音乐须与影片等长
  --out 目录      默认 outputs/项目名`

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
async function fill(dir, film, generate = generateImage) {
  const pending = film.shots.filter((s) => !fs.existsSync(imagePath(dir, s)))
  if (pending.some((s) => !s.image.endsWith('.png'))) throw Error('API 生图请用 .png 文件名。')
  if (pending.length)
    console.log('将通过 OpenAI 生成 ' + pending.length + ' 张图，按 API 用量计费。已存在的图片会跳过。')
  for (const [i, s] of pending.entries()) {
    console.log(i + 1 + '/' + pending.length + '　' + s.caption)
    await generate(promptFor(film, s), imagePath(dir, s))
  }
}
function options(args) {
  const flags = { help: { type: 'boolean', short: 'h' } }
  for (const k of ['ai', 'plan', 'proof', 'draft', 'copy-audio']) flags[k] = { type: 'boolean' }
  for (const k of ['project', 'out', 'music', 'sync', 'width']) flags[k] = { type: 'string' }
  return parseArgs({ args, options: flags, allowPositionals: true })
}

async function main(args = process.argv.slice(2)) {
  const { values: v, positionals: words } = options(args)
  if (v.help || !words.length) {
    console.log(help)
    return
  }
  const command = ['render', 'generate'].includes(words[0]) ? words[0] : 'new'
  if (command !== 'new' && (words.length !== 2 || v.project || v.plan))
    throw Error('请在 ' + command + ' 后指定一个已有项目目录。')
  if (command === 'render' && v.ai)
    throw Error('render 只在本地渲染。生成图片请使用 generate 目录 --ai。')
  if (command === 'generate' && !v.ai) throw Error('generate 会调用付费生图接口，需要显式添加 --ai。')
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
  let dir,
    film,
    draft = !!v.draft
  if (command === 'new') {
    const request = words.join(' '),
      topic = extractTopic(request)
    const zixing = !v.ai && /^(湖南省?)?资兴市?$/.test(topic)
    const bundled = zixing && !v.project && !v.plan
    dir = bundled
      ? path.join(__dirname, '../examples/zixing')
      : path.resolve(v.project || path.join('projects', slug(topic) + (v.ai ? '-ai' : '')))
    if (fs.existsSync(path.join(dir, 'film.json'))) {
      film = readFilm(dir)
      if (!bundled && (film.topic !== topic || (v.ai && film.origin !== 'ai')))
        throw Error('已有其他项目。请用 --project 指定新目录，或用 generate 目录 --ai 补齐现有分镜。')
      console.log('沿用已有分镜。要更换创意，请用 --project 另存。')
    } else {
      if (v.ai)
        console.log(
          '将请求一次 OpenAI 分镜规划，可能使用网络搜索。' + (v.plan ? '' : '随后逐镜生成 27 张图片。'),
        )
      const plan = v.ai
        ? await planWithAI(topic, request)
        : zixing
          ? readFilm(path.join(__dirname, '../examples/zixing'))
          : offlinePlan(topic)
      film = createFilm(topic, plan)
      saveFilm(dir, film, v.ai ? 'ai' : 'offline')
      if (!v.ai && !zixing && !plan.sources?.length)
        console.log('离线草案使用通用意象，请核对并换成主题专属细节。')
    }
    if (!v.ai && film.shots.some((s) => !fs.existsSync(imagePath(dir, s)))) draft = true
  } else {
    dir = path.resolve(words[1])
    film = readFilm(dir)
  }
  console.log('项目文件　' + path.join(dir, 'film.json'))
  if (v.plan) return
  if (v.ai) {
    // Find obvious local blockers before issuing any image requests.
    const { fonts, checkText } = require('./typography')
    checkText(film, fonts())
    if (!v.proof) require('./encode').findEncoder()
    await fill(dir, film)
  }
  if (draft) console.log('分镜预演　缺图处使用抽象图形，正式渲染须补齐素材。')
  if (!v.music) console.log('无声输出　可用 --music 接入本地配乐。')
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
