// 改｜2026-11-28 21:10｜大鱼·工作台｜授权：主人（2026-11-28：Phase 1 验收）｜scripts/test-time-recall.mjs:1｜新增：问“昨天/前天”只返回当天的热记忆，不再把别的日子混进来｜为什么：热记忆原先完全不看时间词｜验证：node scripts/test-time-recall.mjs｜可改：可改；只写临时家
/* 标签
 * id: test-time-recall
 * kind: module
 * tags: 测试, 检索, 时间
 * created: 2026-11-28 21:10
 * author: 大鱼·工作班
 * authority: 老板（2026-11-28：Phase 1）
 * why: 时间词必须真的过滤，不是摆着
 * result: 前天只出前天那条；昨天只出昨天那条；不带时间两条都出
 * mutable: 可改
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'yushen-time-recall-'))
process.env.DSH_HOME = TMP
const memDir = path.join(TMP, 'dayu', 'soul', 'memory')
fs.mkdirSync(memDir, { recursive: true })
const day = 24 * 3600 * 1000
const yesterday = new Date(Date.now() - day).toISOString()
const before = new Date(Date.now() - 2 * day).toISOString()
fs.writeFileSync(path.join(memDir, 'dayu.json'), JSON.stringify({ events: [
  { at: yesterday, text: '会议A：昨天开的会', kind: 'say', tier: 'normal', origin: 'owner' },
  { at: before, text: '会议B：前天开的会', kind: 'say', tier: 'normal', origin: 'assistant' },
] }), 'utf8')

const { recallUnified } = await import(pathToFileURL('D:/DSH/大小鱼/dsh-yushen-twins/lib/recall-unified.js').href)

const texts = (r) => (r.hits || []).map((h) => String(h.text || ''))
try {
  const q1 = recallUnified('前天 会议')
  assert.ok(texts(q1).some((t) => t.includes('会议B')), `前天应命中 B：${JSON.stringify(texts(q1))}`)
  assert.ok(!texts(q1).some((t) => t.includes('会议A')), `前天不该命中 A：${JSON.stringify(texts(q1))}`)
  assert.equal((q1.hits.find((h) => String(h.text).includes('会议B')) || {}).origin, 'assistant', '来源应带 assistant')
  const q2 = recallUnified('昨天 会议')
  assert.ok(texts(q2).some((t) => t.includes('会议A')), `昨天应命中 A：${JSON.stringify(texts(q2))}`)
  assert.ok(!texts(q2).some((t) => t.includes('会议B')), `昨天不该命中 B：${JSON.stringify(texts(q2))}`)
  assert.equal((q2.hits.find((h) => String(h.text).includes('会议A')) || {}).origin, 'owner', '来源应带 owner')
  const q3 = recallUnified('会议')
  assert.ok(texts(q3).length >= 2, `不带时间应两条都出：${JSON.stringify(texts(q3))}`)
  const q4 = recallUnified('老板 会议')
  assert.equal((q4.hits[0] || {}).origin, 'owner', `问老板时 owner 原话应排第一：${JSON.stringify(q4.hits.map((h) => h.origin))}`)
} finally {
  fs.rmSync(TMP, { recursive: true, force: true })
}
console.log('test-time-recall: 通过（前天只出前天 / 昨天只出昨天 / 无时间都出）')
