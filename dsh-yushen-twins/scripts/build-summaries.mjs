// 改｜2026-11-28 21:45｜大鱼·工作台｜授权：主人（2026-11-28：Phase 5 日维护）｜scripts/build-summaries.mjs:1｜新增：每天写昨天/今天的日摘要（纯规则，不调模型）｜为什么：摘要原来只能手动 yushen_summary build，维护链没有它｜验证：node scripts/build-summaries.mjs｜可改：可改；只写 summaries/
/* 标签
 * id: build-summaries
 * kind: script
 * tags: 维护, 摘要, 日维护
 * created: 2026-11-28 21:45
 * author: 大鱼·工作班
 * authority: 老板（2026-11-28：Phase 5）
 * why: 摘要不自动，等于没有
 * result: 输出 {ok, days:[{day,ok}]}
 * mutable: 可改
 */
import { writeSummary } from '../lib/summary-tree.js'

const day = (offset = 0) => {
  const d = new Date(Date.now() - offset * 24 * 3600 * 1000)
  return d.toISOString().slice(0, 10)
}

const out = []
for (const d of [day(1), day(0)]) {
  try {
    const r = writeSummary(d)
    out.push({ day: d, ok: Boolean(r?.ok), file: r?.file || '' })
  } catch (e) {
    out.push({ day: d, ok: false, error: String(e?.message || e) })
  }
}
console.log(JSON.stringify({ ok: out.every((x) => x.ok), days: out }))
