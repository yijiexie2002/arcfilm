'use strict'

const { spawnSync } = require('node:child_process')
const { statSync } = require('node:fs')
const { resolve } = require('node:path')

const RATE = 16000
const HOP = 40 // 每 2.5 毫秒检测一次，保留量化到视频帧之前的时间
const MAX_SHIFT = 0.16

function decode(ffmpeg, audio, seconds) {
  if (typeof audio !== 'string' || !audio || !statSync(audio, { throwIfNoEntry: false })?.isFile()) {
    throw new Error(`找不到本地音乐文件，请检查路径「${audio}」。`)
  }
  const samples = Math.round(seconds * RATE)
  const result = spawnSync(
    ffmpeg,
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-nostdin',
      '-protocol_whitelist',
      'file',
      '-i',
      resolve(audio),
      '-map',
      '0:a:0',
      '-ac',
      '1',
      '-ar',
      String(RATE),
      '-t',
      seconds.toFixed(9),
      '-f',
      'f32le',
      'pipe:1',
    ],
    { windowsHide: true, timeout: 30000, maxBuffer: samples * 4 + 65536 },
  )
  if (result.error) {
    throw new Error(`无法运行 FFmpeg，请检查 FFMPEG_PATH 和执行权限。\n${result.error.message}`)
  }
  if (result.status !== 0) {
    throw new Error(`音乐解码失败，请检查文件是否含有可读音轨。\n${result.stderr.toString().trim()}`)
  }
  const actual = result.stdout.length / 4
  if (actual < samples - 1) {
    throw new Error(
      `音乐太短，只有 ${(actual / RATE).toFixed(3)} 秒。请提供至少 ${seconds.toFixed(3)} 秒的音乐。`,
    )
  }
  return result.stdout
}

// 比较起音前 40 ms 和起音后 15 ms 的能量。后窗靠近起音处的权重较高，
// 使瞬态落在第一下而非尾音。两个频段分别比较，避免低音掩盖清脆的轻击。
function rise(band, i) {
  let before = 0,
    after = 0
  for (let j = 1; j <= 16; j++) before += band[i - j]
  for (let j = 0; j < 6; j++) after += (6 - j) * band[i + j]
  return Math.max(0, Math.sqrt(after / 21) - 1.45 * Math.sqrt(before / 16))
}

function detect(pcm) {
  const count = Math.ceil(pcm.length / (4 * HOP))
  const low = new Float64Array(count + 5)
  const high = new Float64Array(count + 5)
  let bass = 0
  for (let k = 0; k < pcm.length / 4; k++) {
    const sample = pcm.readFloatLE(4 * k)
    bass += 0.24 * (sample - bass)
    const i = Math.floor(k / HOP)
    low[i] += (bass * bass) / HOP
    high[i] += (sample - bass) ** 2 / HOP
  }

  const strength = new Float64Array(count)
  let peak = 0,
    maxPower = 0
  for (let i = 16; i < count; i++) {
    maxPower = Math.max(maxPower, low[i] + high[i])
    strength[i] = Math.hypot(rise(low, i), rise(high, i))
    peak = Math.max(peak, strength[i])
  }
  // 以整段信号的电平为参照，避免把缓慢渐强中的微小波动放大成重拍。
  const floor = Math.max(0.003, Math.sqrt(maxPower) * 0.07)
  const hits = []
  for (let i = 16; i < count; i++) {
    if (strength[i] < floor || strength[i] <= strength[i - 1] || strength[i] < strength[i + 1]) continue
    const hit = { time: (i * HOP) / RATE, weight: Math.sqrt(strength[i] / peak) }
    // 80 ms 内只保留较强的起音，避免拨弦或鼓声的余震被重复使用。
    const prev = hits.at(-1)
    if (!prev || hit.time - prev.time >= 0.08) hits.push(hit)
    else if (hit.weight > prev.weight) hits[hits.length - 1] = hit
  }
  return hits
}

function optimize(frames, fps, totalFrames, hits) {
  const radius = Math.floor(fps * MAX_SHIFT)
  let paths = [{ frame: 0, time: null, cost: 0 }]
  // 末帧边界也参与优化，保护回环的长度。每层始终保留不吸附的选项。
  for (let i = 1; i <= frames.length; i++) {
    const original = frames[i] ?? totalFrames
    const duration = original - frames[i - 1]
    const choices = [{ frame: original, time: null, cost: 0 }]
    if (i < frames.length && radius > 0) {
      for (const { time, weight } of hits) {
        const frame = Math.round(time * fps)
        const shift = Math.abs(frame - original)
        if (shift > radius || frame <= 0 || frame >= totalFrames) continue
        choices.push({ frame, time, cost: 0.7 * (shift / radius) ** 2 - weight })
      }
    }
    // 动态规划同时惩罚偏移量和相邻镜头的相对时长变化。
    const next = []
    for (const choice of choices) {
      let best = Infinity,
        parent
      for (const path of paths) {
        const gap = choice.frame - path.frame
        if (gap < 0.6 * duration || gap > 1.4 * duration) continue
        const cost = path.cost + choice.cost + 1.5 * (gap / duration - 1) ** 2
        if (cost < best) {
          best = cost
          parent = path
        }
      }
      if (parent) next.push({ ...choice, cost: best, parent })
    }
    paths = next
  }
  const aligned = [],
    onsets = []
  for (let p = paths[0].parent; p; p = p.parent) {
    aligned.push(p.frame)
    onsets.push(p.time)
  }
  return { frames: aligned.reverse(), onsets: onsets.reverse() }
}

// 输入只包含各镜头起点。onsets 为命中的瞬态秒数，未命中时保留原帧并返回 null。
function align({ ffmpeg = process.env.FFMPEG_PATH || 'ffmpeg', audio, frames, fps, totalFrames }) {
  if (!Number.isFinite(fps) || fps <= 0 || !Number.isSafeInteger(totalFrames) || totalFrames <= 0) {
    throw new Error('帧率 fps 必须为正数，总帧数 totalFrames 必须为正整数。')
  }
  if (!Array.isArray(frames) || frames[0] !== 0) throw new Error('镜头起点必须从第 0 帧开始。')
  for (let i = 1; i < frames.length; i++) {
    if (!Number.isInteger(frames[i]) || frames[i] <= frames[i - 1] || frames[i] >= totalFrames) {
      throw new Error('镜头起点必须是严格递增的整数，且不含片尾边界。')
    }
  }
  const hits = detect(decode(ffmpeg, audio, totalFrames / fps))
  return optimize(frames, fps, totalFrames, hits)
}

module.exports = { align }
