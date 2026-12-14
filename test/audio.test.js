'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { mkdtempSync, rmSync, writeFileSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const { align } = require('../src/audio')

let ffmpeg = process.env.FFMPEG_PATH
if (!ffmpeg) {
  try {
    ffmpeg = require('@ffmpeg-installer/ffmpeg').path
  } catch {
    ffmpeg = 'ffmpeg'
  }
}

// 只在临时目录生成单声道 PCM 测试信号。
function wav(t, seconds, pulses = [], tone = 0) {
  const directory = mkdtempSync(join(tmpdir(), 'arcfilm-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const audio = join(directory, '合成 脉冲.wav')
  const rate = 48000
  const samples = new Float32Array(Math.round(rate * seconds))
  if (tone) {
    for (let i = 0; i < samples.length; i++) {
      const s = i / rate
      samples[i] = typeof tone === 'function' ? tone(s) : 0.2 * Math.sin(2 * Math.PI * tone * s)
    }
  }
  for (const [time, volume = 0.7] of pulses) {
    const start = Math.round(time * rate)
    for (let j = 0; j < 0.04 * rate && start + j < samples.length; j++) {
      const s = j / rate
      samples[start + j] += volume * Math.cos(2 * Math.PI * 1800 * s) * Math.exp(-150 * s)
    }
  }
  const bytes = samples.length * 2
  const file = Buffer.alloc(44 + bytes)
  file.write('RIFF')
  file.writeUInt32LE(36 + bytes, 4)
  file.write('WAVEfmt ', 8)
  file.writeUInt32LE(16, 16)
  file.writeUInt16LE(1, 20)
  file.writeUInt16LE(1, 22)
  file.writeUInt32LE(rate, 24)
  file.writeUInt32LE(2 * rate, 28)
  file.writeUInt16LE(2, 32)
  file.writeUInt16LE(16, 34)
  file.write('data', 36)
  file.writeUInt32LE(bytes, 40)
  samples.forEach((sample, i) => file.writeInt16LE(Math.round(sample * 32767), 44 + i * 2))
  writeFileSync(audio, file)
  return audio
}

test('30 个起点按瞬态吸附，保留首帧、回环和未量化的秒数', (t) => {
  const frames = Object.freeze([
    0, 32, 59, 85, 99, 110, 123, 137, 153, 164, 177, 190, 207, 216, 229, 242, 258, 267, 285, 297, 315,
    327, 339, 349, 361, 373, 387, 401, 432, 482,
  ])
  const target = frames.map((frame, i) => (i === 0 ? 0 : frame + (i % 2 ? -1 : 2)))
  const pulses = target.slice(1).map((frame) => [frame / 25 + 0.0075])
  const audio = wav(t, 21, pulses, 125)
  const result = align({ ffmpeg, audio, frames, fps: 25, totalFrames: 500 })
  assert.deepEqual(result.frames, target)
  assert.equal(result.onsets.length, frames.length)
  assert.equal(result.onsets[0], null)
  pulses.forEach(([time], i) => assert.ok(Math.abs(result.onsets[i + 1] - time) < 0.005))
})

test('静音、微弱拍点、持续音和缓慢渐强不移动镜头', (t) => {
  const frames = [0, 12, 25, 40]
  const fade = (s) => 0.5 * Math.cos(2 * Math.PI * 400 * s) * Math.max(0, s - 0.5)
  const cases = [
    wav(t, 2),
    wav(t, 2, [
      [0.4, 0.001],
      [1.1, 0.001],
    ]),
    wav(t, 2, [], 220),
    wav(t, 2, [], fade),
  ]
  for (const audio of cases) {
    assert.deepEqual(align({ ffmpeg, audio, frames, fps: 25, totalFrames: 50 }), {
      frames,
      onsets: [null, null, null, null],
    })
  }
})

test('全局匹配允许较弱的前拍给后一个切点留足时间，并保护片尾', (t) => {
  const audio = wav(t, 2, [[19 / 25, 0.2], [23 / 25], [26 / 25], [49 / 25]])
  const options = { audio, ffmpeg, fps: 25, totalFrames: 50 }
  assert.deepEqual(align({ ...options, frames: [0, 20] }).frames, [0, 23])
  const result = align({ ...options, frames: [0, 20, 26, 45] })
  assert.deepEqual(result.frames, [0, 19, 26, 45])
  assert.equal(result.onsets[3], null)
})

test('单个瞬态只用一次，偏移超过 160 毫秒时不吸附', (t) => {
  const audio = wav(t, 3, [[0.8], [1.6]])
  const result = align({ ffmpeg, audio, frames: [0, 19, 23, 45], fps: 25, totalFrames: 75 })
  assert.deepEqual(result.frames, [0, 20, 23, 45])
  assert.deepEqual(result.onsets.slice(2), [null, null])
})

test('时间轴、素材和解码错误均给出可操作的提示', (t) => {
  const audio = wav(t, 1)
  const options = { audio, ffmpeg, frames: [0, 20], fps: 25, totalFrames: 50 }
  assert.throws(() => align(options), /音乐太短.*2\.000/)
  assert.throws(() => align({ ...options, audio: audio + '.missing' }), /本地音乐文件/)
  assert.throws(() => align({ ...options, ffmpeg: audio + '.missing' }), /FFMPEG_PATH/)
  assert.throws(() => align({ ...options, fps: 0 }), /帧率/)
  for (const frames of [[], [1, 3], [0, 3, 3], [0, 50], [0, 1.5]]) {
    assert.throws(() => align({ ...options, frames }), /镜头起点/)
  }
  writeFileSync(audio, 'invalid')
  assert.throws(() => align(options), /解码失败/)
})
