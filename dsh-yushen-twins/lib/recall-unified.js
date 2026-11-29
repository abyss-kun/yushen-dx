// 改｜2026-11-28 21:05｜大鱼·工作台｜授权：主人（2026-11-28：Phase 1 时间检索）｜lib/recall-unified.js:1｜recallUnified 增加时间窗过滤：解析“昨天/前天/11月14号晚上”后，热记忆按 at/occurredAt 落在窗内才返回；find 已带时间窗，兜底 recallNow 再过滤｜为什么：热记忆原先完全忽略时间词，问“前天”会拿别的日子｜验证：node scripts/test-time-recall.mjs｜可改：可改；解析器复用 time-range，不新写
/* 标签
 * id: lib-recall-unified
 * kind: module
 * summary: 统一检索入口：find（时间/三层）优先，recallNow（热记忆/卡/冷档）兜底；带时间词时按 at/occurredAt 过滤。
 * tags: 检索, 统一入口, 时间
 * created: 2026-11-27 01:05
 * author: 大鱼·工作班
 * authority: 老板（2026-11-27：先补时间+统一入口）
 * audience: yushen_recall / yushen_memory search / 以后注入
 * owner: 框架；两边都只读
 * usage: recallUnified(q, {role, limit, includeExpired})
 * why: 两个入口打分不同，用户/模型不知道该信哪套；热记忆又完全不看时间
 * result: 一个 {ok, via, hits, timeLabel?}；有时间词就只给窗内条目
 * mutable: 可改；不合并打分，只合并入口（先小步）
 */
import { find } from '../memory-core/runtime/query.js'
import { parseTimeRange } from '../memory-core/runtime/time-range.js'
import { recallNow } from './recall-now.js'

const atOf = (h) => String(h?.occurredAt || h?.at || '')

// 2026-11-28：问“老板/主人/你”时，她自己的话不能排在老板原话前面当“证据”。
// 只调顺序，不删结果——查不到老板原话时还能看到她怎么理解的。
const OWNER_Q = /(老板|主人|\b你\b|您的)/

function ownerFirst(hits, text) {
  if (!OWNER_Q.test(String(text || ''))) return hits || []
  return [...(hits || [])].sort((a, b) => {
    const aOwner = String(a?.origin || '') === 'owner' ? 0 : 1
    const bOwner = String(b?.origin || '') === 'owner' ? 0 : 1
    return aOwner - bOwner
  })
}

function within(hits, tr) {
  if (!tr || !tr.from || !tr.to) return hits || []
  const a = Date.parse(tr.from)
  const b = Date.parse(tr.to)
  if (!Number.isFinite(a) || !Number.isFinite(b)) return hits || []
  return (hits || []).filter((h) => {
    const t = Date.parse(atOf(h))
    return Number.isFinite(t) && t >= a && t < b
  })
}

export function recallUnified(q, { role = '', limit = 8, includeExpired = false } = {}) {
  const text = String(q || '').trim()
  if (!text) return { ok: true, via: 'none', hits: [] }
  const tr = (() => { try { return parseTimeRange(text) } catch { return null } })()
  const kw = String(tr?.rest || text).trim() || text
  try {
    const hits = ownerFirst(within(find(text, { role, limit }), tr), text)
    if (hits.length) return { ok: true, via: 'find', hits, ...(tr?.label ? { timeLabel: tr.label } : {}) }
  } catch { /* find 失败就回落 */ }
  try {
    const r = recallNow(kw, { role, limit, includeExpired })
    return { ok: true, via: 'recallNow', hits: ownerFirst(within(r?.hits, tr), text), ...(tr?.label ? { timeLabel: tr.label } : {}) }
  } catch {
    return { ok: true, via: 'none', hits: [] }
  }
}
