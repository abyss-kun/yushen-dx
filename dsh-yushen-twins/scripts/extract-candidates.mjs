// 改｜2026-11-28 21:50｜大鱼·工作台｜授权：主人（2026-11-28：Phase 3 接线）｜scripts/extract-candidates.mjs:1｜每天从最近事件里抽候选（规则版，不调模型），进候选队列等她确认｜为什么：候选模块不接维护链，队列永远空｜验证：node scripts/extract-candidates.mjs｜可改：可改
/* 标签
 * id: extract-candidates
 * kind: script
 * tags: 维护, 候选记忆
 * created: 2026-11-28 21:50
 * author: 大鱼·工作班
 * authority: 老板（2026-11-28：Phase 3）
 * why: 抽了不接等于没抽
 * result: 输出 {ok, roles:[{role,added}]}
 * mutable: 可改
 */
import { extractCandidates } from '../lib/memory-candidates.js'
import { residentRoles } from '../lib/residence.js'

const roles = (() => { try { return residentRoles() } catch { return ['dayu'] } })()
const out = []
for (const role of roles) {
  try {
    const r = extractCandidates({ role, days: 2, limit: 10 })
    out.push({ role, added: Number(r?.added || 0) })
  } catch (e) {
    out.push({ role, added: 0, error: String(e?.message || e) })
  }
}
console.log(JSON.stringify({ ok: out.every((x) => !x.error), roles: out }))
