// 改｜2026-11-28 21:08｜大鱼·工作班｜授权：主人（2026-11-28：Phase 3 候选记忆）｜lib/memory-candidates.js:1-160｜新增：候选记忆队列（addCandidate/listCandidates/decideCandidate/extractCandidates）｜为什么：自动抽到就写进自我记忆/人格会把她写歪，得先入队、她点头才算数｜验证：node --check lib/memory-candidates.js；node scripts/test-memory-candidates.mjs（抽取只挑有落点的、去重、accept/reject 只改状态、add 不重复、list 过滤）｜可改：可改；只写候选，不写卡片/自我记忆
/* 标签
 * id: lib-memory-candidates
 * kind: module
 * summary: 候选记忆队列：后台抽到“可能值得记”的事实/反思先放这里，她确认才进；accept/reject 只改候选状态。
 * tags: 候选记忆, 队列, 确认, 反思, 去重
 * created: 2026-11-28 21:08
 * changed: 2026-11-28 21:08
 * author: 大鱼·工作班
 * authority: 老板（2026-11-28：Phase 3 候选记忆）
 * audience: dayu/m1.js 的 yushen_candidates、以后的后台抽取/注入
 * owner: 框架；这里只记候选与状态，**不写卡片、不写自我记忆、不改人格**
 * mutable: 可改；去重口径（同 text 且 pending 不重加）别放宽
 * usage: addCandidate({kind,text,source,ref,now}) / listCandidates({status,limit}) / decideCandidate(id,{status,now}) / extractCandidates({role,days,limit})
 * why: 「抽到就记」等于模型替她下定义；先入队、她确认才进，才不把人格写歪
 * result: ~/.dsh/dayu/memory-candidates.jsonl 一行一条；status 只有 pending/accepted/rejected
 */
// Copyright (c) 2026 从零开始 · 鱼神双子星 · AGPL-3.0-or-later（保留本行）
// 候选记忆：**先放队列，她确认才进**。
//
// 三条边界（别越）：
//   ① 这里只碰 memory-candidates.jsonl 这一个文件；accept/reject 只改那一行的 status/decidedAt，
//      不写卡片、不写自我记忆（self-memory）、不改人格（soul）——那些入口各有各的账。
//   ② 去重只看 pending：同一句已经躺着等确认，就不再添一条；已经被拒绝的，将来还能再进队。
//   ③ extractCandidates 是**规则版**，不调模型：只挑“有落点”的句子（决定/以后/记住…），
//      宁少勿滥；模型抽的那些以后走 addCandidate({source:'model'})，同一套队列。
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { dataRoot } from '../memory-core/runtime/root.js'

const HOME = process.env.DSH_HOME || path.join(os.homedir(), '.dsh')
const DATA = dataRoot(HOME)
const FILE = path.join(DATA, 'memory-candidates.jsonl')
const KINDS = ['fact', 'reflection']
const SOURCES = ['rule', 'model']
const DECISIONS = ['accepted', 'rejected']
const MAX_TEXT = 200

// 「有落点」的句子：下过决定的、立过规矩的、认过错/记教训的、答应过的。没有这些词的只算流水。
// 「不错/没错」是口头语，不是落点：先剔掉再判，免得“今天天气不错”也进队。
const LANDING = /(决定|以后|记住|答应|承诺|错|教训|别再|改成)/
const hasLanding = (text) => LANDING.test(String(text || '').replace(/不错|没错/g, ''))

/** 落盘位置：给测试和排查用（不是给人手改的入口）。 */
export function candidatesFile() { return FILE }

const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()
const clip = (s, n = MAX_TEXT) => (clean(s).length > n ? clean(s).slice(0, n) : clean(s))
const iso = (now) => new Date(Number(now) || Date.now()).toISOString()

function readAll() {
  const out = []
  let text = ''
  try { text = fs.readFileSync(FILE, 'utf8') } catch { return out } // 还没有这个文件
  for (const line of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    if (!line.trim()) continue
    try {
      const row = JSON.parse(line)
      if (row && typeof row === 'object' && row.id) out.push(row)
    } catch { /* 坏行跳过，不拖垮别人 */ }
  }
  return out
}

function writeAll(rows) {
  fs.mkdirSync(path.dirname(FILE), { recursive: true })
  const tmp = `${FILE}.${process.pid}.tmp`
  fs.writeFileSync(tmp, rows.map((r) => JSON.stringify(r)).join('\n') + (rows.length ? '\n' : ''), 'utf8')
  fs.renameSync(tmp, FILE) // 原子替换：别让半个文件被读到
}

/**
 * 放一条候选进队。
 * 去重：同 text（空白归一后）且还在 pending → 不重加，返回已有那条 + duplicate=true。
 * text 超过 200 字截断；kind 只收 fact/reflection，source 只收 rule/model。
 * @returns {{ok:boolean, row?:object, duplicate?:boolean, why?:string}}
 */
export function addCandidate({ kind = 'fact', text = '', source = 'rule', ref = '', now = Date.now() } = {}) {
  const k = String(kind || 'fact').trim()
  const s = String(source || 'rule').trim()
  if (!KINDS.includes(k)) return { ok: false, why: `kind 只能是 ${KINDS.join('/')}：${k}` }
  if (!SOURCES.includes(s)) return { ok: false, why: `source 只能是 ${SOURCES.join('/')}：${s}` }
  const body = clip(text)
  if (!body) return { ok: false, why: 'text 不能为空' }
  const rows = readAll()
  const same = rows.find((r) => r.status === 'pending' && clip(r.text) === body)
  if (same) return { ok: true, row: same, duplicate: true }
  const at = iso(now)
  const row = {
    id: `cand-${Date.parse(at) || Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    at,
    kind: k,
    text: body,
    source: s,
    ref: clean(ref),
    status: 'pending',
    decidedAt: '',
  }
  rows.push(row)
  writeAll(rows)
  return { ok: true, row }
}

/**
 * 看队列（新的在前）。
 * @returns {{ok:boolean, count:number, rows:object[]}}
 */
export function listCandidates({ status = 'pending', limit = 20 } = {}) {
  const want = String(status || '').trim() || 'pending'
  const n = Math.max(1, Math.min(200, Number(limit) || 20))
  const all = readAll()
  const rows = (want === 'all' ? all : all.filter((r) => r.status === want)).slice(-n).reverse()
  return { ok: true, count: rows.length, total: all.length, rows }
}

/**
 * 决定一条候选：**只改 status/decidedAt**，不写卡片、不写自我记忆、不记别的账。
 * 已经定过的（accepted/rejected）再改会被拒；同状态重复点算幂等（unchanged=true）。
 * @returns {{ok:boolean, row?:object, unchanged?:boolean, why?:string}}
 */
export function decideCandidate(id, { status = '', now = Date.now() } = {}) {
  const key = String(id || '').trim()
  const next = String(status || '').trim()
  if (!key) return { ok: false, why: 'id 不能为空' }
  if (!DECISIONS.includes(next)) return { ok: false, why: `status 只能是 ${DECISIONS.join('/')}：${next}` }
  const rows = readAll()
  const idx = rows.findIndex((r) => String(r.id) === key)
  if (idx < 0) return { ok: false, why: `没有这条候选：${key}` }
  const row = rows[idx]
  if (row.status === next) return { ok: true, row, unchanged: true }
  if (row.status !== 'pending') return { ok: false, why: `已经决定过（${row.status}），不翻案：要新的就重新入队`, row }
  rows[idx] = { ...row, status: next, decidedAt: iso(now) }
  writeAll(rows)
  return { ok: true, row: rows[idx] }
}

/** 角色 → 记忆文件：名册（characters.json）说了算，没有名册就照出厂约定 soul/memory/<role>.json。 */
function memoryFileOf(role) {
  const id = String(role || 'dayu').trim() || 'dayu'
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(DATA, 'characters.json'), 'utf8').replace(/^\uFEFF/, ''))
    const row = (Array.isArray(raw?.characters) ? raw.characters : []).find((c) => String(c?.id || '') === id)
    const rel = clean(row?.memory)
    if (rel) return path.isAbsolute(rel) ? rel : path.resolve(path.join(DATA, 'soul'), rel)
  } catch { /* 没有名册 */ }
  return path.join(DATA, 'soul', 'memory', `${id}.json`)
}

/**
 * 规则版抽取（不调模型）：从该角色记忆最近的 events 里挑“有落点”的句子，逐条入队（kind=fact、source=rule）。
 * 只看最近 days 天（at 解析不出来的一律算“最近”，老数据没时间字段也不至于漏掉新增）。
 * 新的先看；同一批里同一句只取一次；已在 pending 的由 addCandidate 去重挡掉。
 * @returns {{ok:boolean, added:number, scanned:number, skipped:number, rows:object[]}}
 */
export function extractCandidates({ role = 'dayu', days = 2, limit = 10, now = Date.now() } = {}) {
  const n = Math.max(1, Math.min(50, Number(limit) || 10))
  const d = Math.max(0, Number(days) || 2)
  const base = Number(now) || Date.now()
  const cutoff = base - d * 86400e3
  let events = []
  try {
    const doc = JSON.parse(fs.readFileSync(memoryFileOf(role), 'utf8').replace(/^\uFEFF/, ''))
    events = Array.isArray(doc?.events) ? doc.events : []
  } catch { return { ok: true, added: 0, scanned: 0, skipped: 0, rows: [] } }
  const added = []
  const seen = new Set()
  let scanned = 0
  let skipped = 0
  for (let i = events.length - 1; i >= 0; i -= 1) {
    const e = events[i]
    if (!e || typeof e !== 'object') continue
    const text = clean(e.text)
    if (!text) continue
    const t = Date.parse(String(e.at || e.occurredAt || ''))
    if (Number.isFinite(t) && t < cutoff) continue // 太旧的不抽
    if (!hasLanding(text)) continue // 没有落点的流水不抽
    scanned += 1
    // 2026-11-28：候选要“一句落点”，不是整段回答；否则 accept 会把 200 字长文塞进记忆。
    const m = text.match(/[^。！？!?\n]{0,60}(决定|以后|记住|答应|承诺|错|教训|别再|改成)[^。！？!?\n]{0,60}/)
    const body = (m ? m[0] : clip(text)).replace(/\s+/g, ' ').trim().slice(0, 100)
    if (seen.has(body)) { skipped += 1; continue }
    seen.add(body)
    const r = addCandidate({ kind: 'fact', text: body, source: 'rule', ref: clean(e.id), now: base })
    if (!r.ok || r.duplicate) { skipped += 1; continue }
    added.push(r.row)
    if (added.length >= n) break
  }
  return { ok: true, added: added.length, scanned, skipped, rows: added }
}
