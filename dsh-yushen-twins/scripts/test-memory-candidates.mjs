// 改｜2026-11-28 21:08｜大鱼·工作班｜授权：主人（2026-11-28：Phase 3 候选记忆）｜scripts/test-memory-candidates.mjs:1-110｜新增：候选记忆自测（临时家；规则抽只挑有落点的 / 去重 / accept·reject 只改状态 / add 不重复 / list 过滤）｜为什么：候选队列的边界（不写卡片/自我记忆、pending 去重、不翻案）得机器验，不能靠人眼｜验证：node scripts/test-memory-candidates.mjs 通过；只写并只删 mkdtemp(yushen-cand-)，不碰真 ~/.dsh｜可改：可改；只加断言别放宽
/* 标签
 * id: test-memory-candidates
 * kind: module
 * tags: 测试, 候选记忆, 队列, 去重
 * created: 2026-11-28 21:08
 * changed: 2026-11-28 21:08
 * author: 大鱼·工作班
 * authority: 老板（2026-11-28：Phase 3 候选记忆）
 * why: 「先入队、她确认才进」这条边界最容易在改动里被悄悄破掉
 * result: 抽取只挑有落点的、pending 去重、accept/reject 只改状态、list 按状态过滤
 * mutable: 可改；临时家只删自己 mkdtemp 出来的那份
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'yushen-cand-'))
process.env.DSH_HOME = TMP
delete process.env.DSH_MEMORY_HOME // 机器若设了出厂根，别让测试写到真家去
const DAYU = path.join(TMP, 'dayu')
const SOUL = path.join(DAYU, 'soul', 'memory')
fs.mkdirSync(SOUL, { recursive: true })

const NOW = Date.now()
const ago = (ms) => new Date(NOW - ms).toISOString()

fs.writeFileSync(path.join(DAYU, 'characters.json'), JSON.stringify({
  characters: [{ id: 'dayu', name: '大鱼', memory: 'memory/dayu.json' }],
}), 'utf8')
const MEM_FILE = path.join(SOUL, 'dayu.json')
fs.writeFileSync(MEM_FILE, JSON.stringify({
  version: 1,
  events: [
    { id: 'ev-1', at: ago(3600e3), text: '决定：以后备份每天跑一次', kind: 'decision' },
    { id: 'ev-2', at: ago(1800e3), text: '今天天气不错，吃了个苹果', kind: 'note' },
  ],
}), 'utf8')
const MEM_BEFORE = fs.readFileSync(MEM_FILE, 'utf8')

const { addCandidate, listCandidates, decideCandidate, extractCandidates, candidatesFile } = await import('../lib/memory-candidates.js')

try {
  // 数据落在 <DSH_HOME>/dayu/memory-candidates.jsonl
  assert.equal(path.resolve(candidatesFile()), path.resolve(path.join(DAYU, 'memory-candidates.jsonl')))

  // 1) 规则抽取：只挑“有落点”的那条（含“决定/以后”），普通流水不要
  const first = extractCandidates({ role: 'dayu', days: 2, limit: 10, now: NOW })
  assert.equal(first.ok, true)
  assert.equal(first.added, 1, `只该抽到 1 条，实际 ${first.added}`)
  assert.match(first.rows[0].text, /以后备份每天跑/)
  assert.equal(first.rows[0].kind, 'fact')
  assert.equal(first.rows[0].source, 'rule')
  assert.equal(first.rows[0].ref, 'ev-1')
  assert.equal(first.rows[0].status, 'pending')
  assert.equal(listCandidates({ status: 'pending' }).count, 1)

  // 2) 再抽一次不重复（同 text 且 pending 不重加）
  assert.equal(extractCandidates({ role: 'dayu', days: 2, limit: 10, now: NOW }).added, 0)
  assert.equal(listCandidates({ status: 'pending' }).count, 1)

  // 3) add：同句不重复；超 200 字截断；坏 kind 直接拒
  const dup = addCandidate({ kind: 'fact', text: '决定：以后备份每天跑一次', source: 'model', now: NOW })
  assert.equal(dup.duplicate, true)
  assert.equal(dup.ok, true)
  assert.equal(listCandidates({ status: 'pending' }).count, 1)
  const long = addCandidate({ kind: 'reflection', text: `反思：${'反'.repeat(260)}`, source: 'model', now: NOW })
  assert.equal(long.ok, true)
  assert.equal(long.row.text.length, 200, 'text 最多 200 字')
  assert.equal(long.row.kind, 'reflection')
  assert.equal(addCandidate({ kind: '幻想', text: '不该收' }).ok, false)
  assert.equal(addCandidate({ kind: 'fact', text: '   ' }).ok, false)

  // 4) accept：只改状态——记忆原文一个字不动，也不建卡片
  const acc = decideCandidate(first.rows[0].id, { status: 'accepted', now: NOW })
  assert.equal(acc.ok, true)
  assert.equal(acc.row.status, 'accepted')
  assert.ok(acc.row.decidedAt)
  assert.equal(fs.readFileSync(MEM_FILE, 'utf8'), MEM_BEFORE, 'accept 不该动记忆原文')
  assert.equal(fs.existsSync(path.join(DAYU, 'soul', 'cards')), false, 'accept 不该建卡片目录')

  // 5) list 按状态过滤
  assert.equal(listCandidates({ status: 'pending' }).count, 1) // 截断那条还 pending
  assert.equal(listCandidates({ status: 'accepted' }).count, 1)
  assert.equal(listCandidates({ status: 'rejected' }).count, 0)
  assert.equal(listCandidates({ status: 'all' }).count, 2)
  assert.equal(listCandidates({ status: 'pending', limit: 1 }).count, 1)

  // 6) reject：改状态；不翻案；同状态重复点算幂等；坏 status / 不存在的 id 都拒
  const pendingId = listCandidates({ status: 'pending' }).rows[0].id
  const rej = decideCandidate(pendingId, { status: 'rejected', now: NOW })
  assert.equal(rej.ok, true)
  assert.equal(rej.row.status, 'rejected')
  assert.equal(listCandidates({ status: 'rejected' }).count, 1)
  assert.equal(listCandidates({ status: 'pending' }).count, 0)
  assert.equal(decideCandidate(pendingId, { status: 'accepted', now: NOW }).ok, false, '定过的不能翻案')
  assert.equal(decideCandidate(pendingId, { status: 'rejected', now: NOW }).unchanged, true)
  assert.equal(decideCandidate('cand-没有这一条', { status: 'accepted' }).ok, false)
  assert.equal(decideCandidate(pendingId, { status: 'pending' }).ok, false)

  // 7) 拒绝过的那句将来还能再进队（去重只看 pending）
  const again = addCandidate({ kind: 'reflection', text: long.row.text, source: 'rule', now: NOW })
  assert.equal(again.ok, true)
  assert.equal(again.duplicate, undefined)
  assert.equal(listCandidates({ status: 'pending' }).count, 1)
} finally {
  fs.rmSync(TMP, { recursive: true, force: true })
}
console.log('test-memory-candidates: 通过（抽取只挑有落点的 / 去重 / accept·reject 只改状态 / add 不重复 / list 过滤）')
