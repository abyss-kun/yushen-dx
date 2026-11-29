// 改｜2026-11-28 21:30｜大鱼·工作台｜授权：主人（2026-11-28：Phase 2 来源/上限）｜scripts/test-source-origin.mjs:1｜新增：事件带 origin（owner/assistant）、important 超 200 自动降最旧｜为什么：来源不分就分不清“你说的/我说的”；上限靠人手降档会反复红｜验证：node scripts/test-source-origin.mjs｜可改：可改；只写临时家
/* 标签
 * id: test-source-origin
 * kind: module
 * tags: 测试, 来源, 记忆上限
 * created: 2026-11-28 21:30
 * author: 大鱼·工作班
 * authority: 老板（2026-11-28：Phase 2）
 * why: 来源与上限都要机器验
 * result: origin 落盘；important 自动不超过 200
 * mutable: 可改
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'yushen-origin-'))
process.env.DSH_HOME = TMP
const DAYU = path.join(TMP, 'dayu')
fs.mkdirSync(DAYU, { recursive: true })
fs.writeFileSync(path.join(DAYU, 'characters.json'), JSON.stringify({
  characters: [{ id: 'dayu', name: '大鱼', memory: 'memory/dayu.json' }, { id: 'xiaoyu', name: '小鱼', memory: 'memory/xiaoyu.json' }],
}), 'utf8')

const { appendEvent } = await import(pathToFileURL('D:/DSH/大小鱼/dsh-yushen-twins/memory-core/store.mjs').href)
const file = path.join(DAYU, 'soul', 'memory', 'dayu.json')

try {
  appendEvent('dayu', { text: '老板说的：今天做 Phase 2', origin: 'owner', tier: 'normal' })
  appendEvent('dayu', { text: '她回的：我记下了', origin: 'assistant', tier: 'normal' })
  const rows = JSON.parse(fs.readFileSync(file, 'utf8')).events
  assert.equal(rows.find((r) => r.text.includes('老板说的'))?.origin, 'owner')
  assert.equal(rows.find((r) => r.text.includes('她回的'))?.origin, 'assistant')

  // important 超 200：自动把最旧的降成 normal，不删正文
  for (let i = 0; i < 205; i += 1) appendEvent('dayu', { text: `重要事件 ${i}`, tier: 'important' })
  const after = JSON.parse(fs.readFileSync(file, 'utf8')).events
  const imp = after.filter((e) => e.tier === 'important')
  assert.ok(imp.length <= 200, `important 应 ≤200，实际 ${imp.length}`)
  assert.ok(after.length >= 200, '热档至少还有 200 条，不该删光')

  // 全局上限：xiaoyu 再加 important，总量仍 ≤200（不是每个角色各 200）
  for (let i = 0; i < 5; i += 1) appendEvent('xiaoyu', { text: `小鱼重要 ${i}`, tier: 'important' })
  appendEvent('dayu', { text: '再来一条', tier: 'important' })
  const totalImp = ['dayu', 'xiaoyu'].reduce((n, r) => {
    const p = path.join(DAYU, 'soul', 'memory', `${r}.json`)
    try { return n + (JSON.parse(fs.readFileSync(p, 'utf8')).events || []).filter((e) => e.tier === 'important').length } catch { return n }
  }, 0)
  assert.ok(totalImp <= 200, `全局 important 应 ≤200，实际 ${totalImp}`)
} finally {
  fs.rmSync(TMP, { recursive: true, force: true })
}
console.log('test-source-origin: 通过（来源落盘 / important 自动≤200）')
