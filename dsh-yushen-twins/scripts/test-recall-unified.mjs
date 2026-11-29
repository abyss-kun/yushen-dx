// 改｜2026-11-27 01:08｜大鱼·工作台｜授权：主人（2026-11-27：Phase 1 验收）｜scripts/test-recall-unified.mjs:1｜新增测试：find 无命中回落 recallNow；空查询不崩｜为什么：统一入口先做小步，得钉住回落行为｜验证：node scripts/test-recall-unified.mjs｜可改：可改；只写临时家
/* 标签
 * id: test-recall-unified
 * kind: module
 * tags: 测试, 检索, 统一入口
 * created: 2026-11-27 01:08
 * author: 大鱼·工作班
 * authority: 老板（2026-11-27：Phase 1）
 * why: 统一入口不能把原有召回弄丢
 * result: 空查询空；无 find 命中时能回落热记忆
 * mutable: 可改
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'yushen-recall-unified-'))
process.env.DSH_HOME = TMP
const memDir = path.join(TMP, 'dayu', 'soul', 'memory')
fs.mkdirSync(memDir, { recursive: true })
fs.writeFileSync(path.join(memDir, 'dayu.json'), JSON.stringify({ events: [
  { at: new Date().toISOString(), text: '时间检索锚点：2026-11-27 统一入口', kind: 'say', tier: 'normal' },
] }), 'utf8')

const { recallUnified } = await import(pathToFileURL('D:/DSH/大小鱼/dsh-yushen-twins/lib/recall-unified.js').href)

try {
  assert.deepEqual(recallUnified('').hits, [], '空查询应为空')
  const r = recallUnified('锚点')
  assert.equal(r.ok, true)
  assert.ok(r.hits.length >= 1, `应回落热记忆并命中：${JSON.stringify(r)}`)
  assert.equal(r.via, 'recallNow', 'find 没命中时应回落 recallNow')
} finally {
  fs.rmSync(TMP, { recursive: true, force: true })
}
console.log('test-recall-unified: 通过（空查询 / 回落热记忆）')
