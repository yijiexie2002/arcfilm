'use strict'

const { test } = require('node:test')
const assert = require('node:assert/strict')
const { extractTopic, offlinePlan } = require('../src/plan')

test('extracts the subject without the request or the film genre', () => {
  const cases = [
    ['来一支泉州的旅游宣传片', '泉州'],
    ['XX品牌宣传片', 'XX'],
    ['一支关于咖啡的宣传片', '咖啡'],
    ['请帮我拍一部《福建省泉州市》的城市形象宣传片。', '福建省泉州市'],
    ['给湖南资兴做一条旅游宣传片，开场拍日出', '湖南资兴'],
    ['给我一支泉州城市文旅宣传片', '泉州'],
    ['为资兴拍宣传片', '资兴'],
    ['一部泉州宣传片', '泉州'],
    ['制作一支以茶叶为主题的宣传片', '茶叶'],
    ['  做个   Blue   Bottle Coffee 品牌宣传片！', 'Blue Bottle Coffee'],
    ['泉州', '泉州'],
  ]
  for (const [request, topic] of cases) assert.equal(extractTopic(request), topic, request)
})

test('keeps words that can also occur in commands or genre names', () => {
  for (const topic of [
    '来宾',
    '来宾市',
    '一汽大众',
    '一杯茶',
    '一加',
    '晋城市',
    '城市之光',
    '我的咖啡',
  ]) {
    assert.equal(extractTopic(topic + '宣传片'), topic)
    assert.equal(extractTopic('来一支' + topic + '的宣传片'), topic)
  }
  assert.equal(extractTopic('美的品牌宣传片'), '美的')
  assert.equal(extractTopic('来一支一杯茶的宣传片'), '一杯茶')
})

test('cleans separators, traversal and multiline input, rejects missing subjects', () => {
  assert.equal(extractTopic('来一支../../泉州的旅游宣传片'), '泉州')
  assert.equal(extractTopic('A／B\\C\nD\u0000E'), 'A B C D E')
  for (const input of [null, 42, '', '  ', '../..', '宣传片', '做一支旅游宣传片']) {
    assert.throws(() => extractTopic(input), /主题/)
  }
  assert.throws(() => offlinePlan('  '), /主题/)
})

test('Quanzhou aliases share a researched 25-picture local story', () => {
  const plan = offlinePlan('泉州')
  assert.equal(plan.title, '福建·泉州')
  assert.equal(plan.brand, 'Quanzhou')
  for (const alias of ['福建泉州', '福建省泉州市', '福建·泉州', 'Quanzhou']) {
    assert.deepEqual(offlinePlan(alias), plan)
  }
  assert.ok(plan.sources.length > 0)
  for (const source of plan.sources) assert.equal(new URL(source).protocol, 'https:')
  assert.equal(plan.shots[0].caption, '泉州湾破晓')
  assert.equal(plan.shots.at(-1).caption, '祥芝渔港')
  for (const caption of ['蟳埔簪花围', '面线糊', '德化白瓷', '南音琵琶']) {
    assert.ok(plan.shots.some((shot) => shot.caption === caption))
  }
})

test('unrecognized topics use an editable study without claiming local facts', () => {
  const topic = '泉州以外的故事'
  const plan = offlinePlan(topic)
  assert.equal(plan.title, topic)
  assert.equal(plan.brand, topic)
  assert.equal(plan.sources, undefined)
  assert.ok(plan.shots.some((shot) => shot.prompt.includes(topic)))
  assert.doesNotMatch(JSON.stringify(plan.shots), /蟳埔|德化|祥芝|泉州湾/)
})

test('plans have independent, captioned frames and no shared mutable state', () => {
  for (const name of ['泉州', '咖啡', 'Studio A & B']) {
    const plan = offlinePlan(name)
    assert.equal(plan.shots.length, 25)
    assert.equal(new Set(plan.shots.map((s) => s.caption)).size, 23)
    assert.equal(new Set(plan.shots.map((s) => s.prompt)).size, 25)
    for (const shot of plan.shots) {
      assert.match(shot.caption, /^\p{Script=Han}{3,6}$/u)
      assert.ok(shot.prompt.trim().length > 20)
    }
    const copy = structuredClone(plan)
    plan.shots[0].caption = '改个名字'
    plan.shots.pop()
    plan.sources?.pop()
    assert.deepEqual(offlinePlan(name), copy)
  }
})
