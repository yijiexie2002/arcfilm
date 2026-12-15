const { spawn } = require('node:child_process')
// Stream luma rather than keeping hundreds of full-resolution frames in memory.
async function verify(bin, file, width, film, masks) {
  const child = spawn(
    bin,
    [
      '-nostdin',
      '-v',
      'error',
      '-xerror',
      '-i',
      file,
      '-map',
      '0:v:0',
      '-vsync',
      '0',
      '-pix_fmt',
      'gray',
      '-f',
      'rawvideo',
      '-',
    ],
    { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] },
  )
  const done = new Promise((resolve, reject) => {
    child.on('error', reject)
    child.on('close', resolve)
  })
  const size = (width * width * 9) / 16,
    buf = Buffer.alloc(size)
  let at = 0,
    n = 0,
    i = 0,
    worst = 0,
    minRange = 255,
    first,
    maxJump = 0
  const previous = Buffer.alloc(size)
  for await (const chunk of child.stdout) {
    let offset = 0
    while (offset < chunk.length) {
      const count = chunk.copy(buf, at, offset)
      at += count
      offset += count
      if (at !== size) continue
      at = 0
      if (!n) first = Buffer.from(buf)
      if (masks[i + 1]?.frame === n) i++
      const points = masks[i].samples
      let error = 0,
        low = 255,
        high = 0
      for (const [position, value] of points) error += Math.abs(buf[position] - value)
      let jump = 0
      for (let j = 0; j < size; j += 7) {
        jump += Math.abs(buf[j] - previous[j])
        previous[j] = buf[j]
        low = Math.min(low, buf[j])
        high = Math.max(high, buf[j])
      }
      if (n !== masks[i].frame) maxJump = Math.max(maxJump, (jump * 7) / size)
      minRange = Math.min(minRange, high - low)
      worst = Math.max(worst, error / points.length)
      n++
    }
  }
  if ((await done) || at || n !== film.totalFrames) throw Error('解码帧数与工程不符。')
  let wrap = 0
  for (let k = 0; k < size; k++) wrap += Math.abs(buf[k] - first[k]) / size
  if (maxJump > 32 || minRange < 35 || worst > (width < 960 ? 70 : 40) || wrap > 6)
    throw Error(
      '检查镜内跳变、题字、空帧或首尾衔接 ' + JSON.stringify({ minRange, worst, wrap, maxJump }),
    )
  return {
    maxWithinShotChange: +maxJump.toFixed(3),
    frames: n,
    captionFrames: n,
    maxGlyphLumaError: +worst.toFixed(3),
    minRange,
    loopLumaError: +wrap.toFixed(3),
  }
}
module.exports = { verify }
