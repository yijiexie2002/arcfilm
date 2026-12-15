'use strict'

const { test, beforeEach } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { planWithAI, generateImage } = require('../src/providers')

const fakeKey = 'unit-test-only'
const png =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII='

// Always replace fetch, even in tests that expect no request.
beforeEach((t) => {
  const vars = ['OPENAI_API_KEY', 'ARCFILM_TEXT_MODEL', 'ARCFILM_IMAGE_MODEL']
  const saved = vars.map((name) => process.env[name])
  for (const name of vars) delete process.env[name]
  process.env.OPENAI_API_KEY = fakeKey
  t.after(() =>
    vars.forEach((name, i) => {
      if (saved[i] === undefined) delete process.env[name]
      else process.env[name] = saved[i]
    }),
  )
  t.mock.method(globalThis, 'fetch', async () => assert.fail('Unexpected request'))
})

async function framePath(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'arcfilm-test-'))
  t.after(() => fs.rm(dir, { recursive: true, force: true }))
  return path.join(dir, 'frames', '01.png')
}

function storyboard() {
  return {
    title: '湖南·资兴',
    brand: 'ZIXING',
    shots: require('../src/plan')
      .offlinePlan('泉州')
      .shots.map((s) => ({ ...s, source: 'https://example.org/lake' })),
  }
}

function completed(plan) {
  return {
    status: 'completed',
    output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(plan) }] }],
  }
}

function onlyRequest(endpoint) {
  assert.equal(fetch.mock.callCount(), 1)
  const [url, options] = fetch.mock.calls[0].arguments
  assert.equal(url, 'https://api.openai.com/v1/' + endpoint)
  assert.equal(options.method, 'POST')
  assert.equal(options.headers.Authorization, 'Bearer ' + fakeKey)
  assert.ok(options.signal instanceof AbortSignal)
  assert.equal(options.redirect, 'error')
  assert.ok(!options.body.includes(fakeKey))
  return JSON.parse(options.body)
}

test('planning requests exactly 25 pictures and returns only real search and citation URLs', async () => {
  const plan = storyboard()
  const result = completed({ ...plan, sources: ['https://invented.example/'] })
  result.output[0].content[0].annotations = [
    { type: 'url_citation', url: 'https://example.org/ridge' },
  ]
  result.output.unshift(
    { type: 'reasoning' },
    {
      type: 'web_search_call',
      action: {
        sources: [
          { url: 'https://example.org/lake' },
          { url: 'https://example.org/lake' },
          { url: 'file:///private' },
          { url: 'invalid' },
          { url: 'https://user:key@example.org/' },
        ],
      },
    },
  )
  fetch.mock.mockImplementation(async () => Response.json(result))
  assert.deepEqual(await planWithAI('资兴', '从山脊开始'), {
    ...plan,
    sources: ['https://example.org/lake', 'https://example.org/ridge'],
  })
  const body = onlyRequest('responses')
  assert.equal(body.model, 'gpt-6.3-astra')
  assert.deepEqual(JSON.parse(body.input), { topic: '资兴', request: '从山脊开始' })
  assert.equal(body.store, false)
  assert.deepEqual(body.tools, [{ type: 'web_search' }])
  assert.equal(body.max_tool_calls, 12)
  assert.deepEqual(body.include, ['web_search_call.action.sources'])
  const { format } = body.text
  assert.equal(format.type, 'json_schema')
  assert.equal(format.strict, true)
  assert.equal(format.schema.properties.shots.minItems, 25)
  assert.equal(format.schema.properties.shots.maxItems, 25)
})

test('both model overrides work and exactly one PNG is saved to a nested path', async (t) => {
  process.env.ARCFILM_TEXT_MODEL = 'test-planner'
  process.env.ARCFILM_IMAGE_MODEL = 'test-image'
  const mock = completed(storyboard())
  mock.output.push({
    type: 'web_search_call',
    action: { sources: [{ url: 'https://example.org/lake' }] },
  })
  fetch.mock.mockImplementation(async () => Response.json(mock))
  assert.deepEqual((await planWithAI('资兴')).sources, ['https://example.org/lake'])
  assert.equal(onlyRequest('responses').model, 'test-planner')

  fetch.mock.resetCalls()
  fetch.mock.mockImplementation(async () => Response.json({ data: [{ b64_json: png }] }))
  const dest = await framePath(t)
  await generateImage('山脊弧线', dest)
  assert.deepEqual(onlyRequest('images/generations'), {
    model: 'test-image',
    prompt: '山脊弧线',
    n: 1,
    size: '1536x864',
    quality: 'high',
    output_format: 'png',
  })
  assert.deepEqual(await fs.readFile(dest), Buffer.from(png, 'base64'))
  assert.deepEqual(await fs.readdir(path.dirname(dest)), ['01.png'])
})

test('missing key and empty input fail before fetch', async (t) => {
  const dest = await framePath(t)
  await assert.rejects(generateImage(' ', dest), /提示词/)
  await assert.rejects(planWithAI(''), /主题/)
  delete process.env.OPENAI_API_KEY
  await assert.rejects(planWithAI('资兴'), /OPENAI_API_KEY/)
  await assert.rejects(generateImage('山脊', dest), /OPENAI_API_KEY/)
  assert.equal(fetch.mock.callCount(), 0)
})

test('incomplete, refused and invalid storyboards cannot trigger a partial production', async () => {
  const plan = storyboard()
  for (const [response, error] of [
    [{ ...completed(plan), status: 'incomplete' }, /未完成/],
    [
      { status: 'completed', output: [{ type: 'message', content: [{ type: 'refusal' }] }] },
      /未接受/,
    ],
    [{ status: 'completed', output: [] }, /JSON/],
    [completed({ ...plan, shots: plan.shots.slice(1) }), /25/],
    [completed({ ...plan, brand: '资兴' }), /英文字标/],
    [completed({ ...plan, shots: [{ caption: '夕阳' }, ...plan.shots.slice(1)] }), /3 至 6/],
    [
      completed({ ...plan, shots: [{ caption: '东江湖', prompt: ' ' }, ...plan.shots.slice(1)] }),
      /提示词/,
    ],
  ]) {
    fetch.mock.mockImplementation(async () => Response.json(response))
    await assert.rejects(planWithAI('资兴'), error)
  }
})

test('truncated PNG data does not replace a previous frame', async (t) => {
  const dest = await framePath(t)
  await fs.mkdir(path.dirname(dest))
  await fs.writeFile(dest, 'previous')
  fetch.mock.mockImplementation(async () =>
    Response.json({ data: [{ b64_json: png.slice(0, 40) }] }),
  )
  await assert.rejects(generateImage('山脊', dest), /PNG/)
  assert.equal(onlyRequest('images/generations').model, 'gpt-image-2.5-flare')
  assert.equal(await fs.readFile(dest, 'utf8'), 'previous')
})

test('rate limits, credential errors and timeouts do not leak secrets or retry', async () => {
  for (const status of [401, 429]) {
    fetch.mock.mockImplementation(async () =>
      Response.json({ error: { message: fakeKey } }, { status }),
    )
    await assert.rejects(
      planWithAI('资兴'),
      (error) => error.message.includes(String(status)) && !error.message.includes(fakeKey),
    )
  }
  fetch.mock.mockImplementation(async () => {
    throw new DOMException(fakeKey, 'TimeoutError')
  })
  await assert.rejects(
    planWithAI('资兴'),
    (error) => error.message.includes('超时') && !error.message.includes(fakeKey),
  )
  assert.equal(fetch.mock.callCount(), 3)
})

test('a caBX PNG containing an SVG thumbnail survives generation and local decoding', async (t) => {
  const { createCanvas } = require('@napi-rs/canvas')
  const { readImage } = require('../src/images')
  const bytes = createCanvas(128, 72).toBuffer('image/png')
  const data = Buffer.from('caBXsample <svg></svg>')
  const chunk = Buffer.alloc(data.length + 8)
  chunk.writeUInt32BE(data.length - 4)
  data.copy(chunk, 4)
  let crc = -1
  for (const n of data) {
    crc ^= n
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
  }
  chunk.writeUInt32BE(~crc >>> 0, chunk.length - 4)
  const full = Buffer.concat([bytes.subarray(0, 33), chunk, bytes.subarray(33)])
  const dest = await framePath(t)
  fetch.mock.mockImplementation(async () =>
    Response.json({ data: [{ b64_json: full.toString('base64') }] }),
  )
  await generateImage('test', dest)
  const loaded = await readImage(dest)
  assert.equal(loaded.img.width, 128)
  assert.deepEqual(loaded.bytes, full)
  await fs.writeFile(dest, '<svg/>')
  await assert.rejects(readImage(dest), /PNG/)
})
test('rejects unverified per-shot URLs and accidental repeated titles', async () => {
  const plan = storyboard()
  fetch.mock.mockImplementation(async () => Response.json(completed(plan)))
  await assert.rejects(planWithAI('泉州'), /检索出处/)
  plan.shots[2].caption = plan.shots[1].caption
  const response = completed(plan)
  response.output.push({
    type: 'web_search_call',
    action: { sources: [{ url: 'https://example.org/lake' }] },
  })
  fetch.mock.mockImplementation(async () => Response.json(response))
  await assert.rejects(planWithAI('泉州'), /题字重复/)
})
