'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { spawnSync } = require('node:child_process')
const pkg = require('../package.json')
const cli = path.resolve(__dirname, '..', pkg.bin.arcfilm)

function workspace(t) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'arcfilm 试用-'))
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }))
  function run(args, expected = 0) {
    const result = spawnSync(process.execPath, [cli, ...args], {
      cwd,
      encoding: 'utf8',
      env: { ...process.env, OPENAI_API_KEY: '' },
      windowsHide: true,
    })
    assert.equal(result.status, expected, result.stderr + result.stdout)
    return expected ? result.stderr : result.stdout
  }
  return { cwd, run }
}

test('help and doctor work outside the checkout without writing a project', (t) => {
  const { cwd, run } = workspace(t)
  assert.match(fs.readFileSync(cli, 'utf8'), /^#!\/usr\/bin\/env node\n/)
  const help = run(['--help'])
  assert.ok(help.includes('npx --yes github:yijiexie2002/arcfilm#v' + pkg.version + ' demo'))
  assert.match(help, /泉州宣传片/)
  assert.match(help, /--ai.*付费/)
  assert.match(run(['doctor']), /libx264[\s\S]*检查通过/)
  assert.deepEqual(fs.readdirSync(cwd), [])
})

test('demo loads bundled art even when the caller has a different examples folder', (t) => {
  const { cwd, run } = workspace(t)
  const local = path.join(cwd, 'examples', 'zixing')
  fs.mkdirSync(local, { recursive: true })
  fs.writeFileSync(path.join(local, 'film.json'), 'local file')
  run(['demo', '--proof', '--width', '320'])
  const out = path.join(cwd, 'outputs', 'zixing')
  assert.ok(fs.statSync(path.join(out, 'contact.jpg')).size > 0)
  assert.match(fs.readFileSync(path.join(out, 'captions.srt'), 'utf8'), /资兴破晓/)
  assert.equal(fs.readFileSync(path.join(local, 'film.json'), 'utf8'), 'local file')
  assert.ok(!fs.existsSync(path.join(cwd, 'projects')))
})

test('omitting the command defaults to demo and respects a relative --out', (t) => {
  const { cwd, run } = workspace(t)
  run(['--proof', '--out', '样片 预览', '--width', '320'])
  assert.ok(fs.statSync(path.join(cwd, '样片 预览', 'first.jpg')).size > 0)
  assert.ok(!fs.existsSync(path.join(cwd, 'outputs')))
})

test('a sentence creates a reusable offline project and draft in the caller directory', (t) => {
  const { cwd, run } = workspace(t)
  run(['泉州宣传片', '--proof', '--width', '320'])
  const project = path.join(cwd, 'projects', '泉州', 'film.json')
  const film = JSON.parse(fs.readFileSync(project, 'utf8'))
  assert.equal(film.origin, 'offline')
  assert.equal(film.topic, '泉州')
  assert.equal(film.shots.length, 25)
  assert.ok(fs.statSync(path.join(cwd, 'outputs', '泉州-draft', 'contact.jpg')).size > 0)
})

test('demo and doctor never accept paid options, generation needs explicit opt-in', (t) => {
  const { cwd, run } = workspace(t)
  assert.match(run(['demo', '--ai'], 1), /本地/)
  assert.match(run(['--ai'], 1), /本地/)
  assert.match(run(['doctor', '--ai'], 1), /无需其他参数/)
  assert.match(run(['generate', 'projects/泉州'], 1), /--ai/)
  assert.deepEqual(fs.readdirSync(cwd), [])
})
