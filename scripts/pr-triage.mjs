// SPDX-License-Identifier: AGPL-3.0-only
// Pull request triage: reads a pull request through the GitHub API (it never checks out or runs the PR's code)
// and keeps one report comment plus "triage:" / "size:" labels up to date. Nothing is merged here.
//   node scripts/pr-triage.mjs <number>             → posts the report (GITHUB_TOKEN, GITHUB_REPOSITORY)
//   node scripts/pr-triage.mjs <number> --dry-run   → prints the report only (no token needed for public repos)
// The rules are pure functions, tested in tests/prTriage.test.ts.
import { appendFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

export const MARKER = '<!-- assetforge-pr-triage -->'
const LEVELS = ['info', 'review', 'sensitive']
const rank = (l) => LEVELS.indexOf(l)

/** Files whose change needs a careful read. The first matching rule wins. */
export const PATH_RULES = [
  { re: /^\.github\//, level: 'sensitive', why: 'CI, release or repository configuration (runs with this repository’s permissions after merge)' },
  { re: /^scripts\//, level: 'sensitive', why: 'build/release script: runs on your machine during `npm run check`, `dev` or `dist`' },
  { re: /(^|\/)[^/]*\.config\.(m?[jt]s|c[jt]s)$|^tsconfig[^/]*\.json$|^\.npmrc$/, level: 'sensitive', why: 'tool configuration: runs on your machine during build or tests' },
  { re: /^src\/main\/(security|settings|updater)\.ts$/, level: 'sensitive', why: 'security, stored secrets or auto-update' },
  { re: /^src\/preload\//, level: 'sensitive', why: 'bridge between the UI and the system (Electron preload)' },
  { re: /^src\/main\/web\//, level: 'sensitive', why: 'web server, accounts and access control' },
  { re: /^src\/main\/agent\/mcpServer\.ts$/, level: 'sensitive', why: 'MCP server exposed to outside tools' },
  { re: /^tests\//, level: 'review', why: 'tests: they run on your machine when you try the branch' },
  { re: /^resources\/python\//, level: 'review', why: 'Python that runs inside Blender or the Unreal Editor' },
  { re: /^src\/main\//, level: 'review', why: 'main process (full access to files and programs)' }
]

/** Patterns in added lines. Lock files and translation tables are skipped for these. */
export const CODE_RULES = [
  { re: /[‪-‮⁦-⁩]/, level: 'sensitive', why: 'hidden bidirectional Unicode characters (code can read differently than it runs)' },
  { re: /\beval\s*\(|\bnew\s+Function\s*\(/, level: 'sensitive', why: 'runs generated code (`eval` / `new Function`)' },
  { re: /nodeIntegration|contextIsolation|webSecurity|allowRunningInsecureContent|\bsandbox\s*:/, level: 'sensitive', why: 'changes Electron security switches' },
  { re: /[A-Za-z0-9+/]{240,}={0,2}/, level: 'sensitive', why: 'long encoded blob (base64-like)' },
  { re: /\b(child_process|execFile|execSync|spawnSync)\b|\bspawn\s*\(|\bexec\s*\(/, level: 'review', why: 'starts other programs' },
  { re: /\bfetch\s*\(|\bhttps?\.(request|get)\s*\(|\bnet\.connect\b|new\s+WebSocket\s*\(|XMLHttpRequest/, level: 'review', why: 'network access' },
  { re: /\b(rmSync|rmdirSync|unlinkSync)\b|\bfs\.(rm|rmdir|unlink)\s*\(/, level: 'review', why: 'deletes files' },
  { re: /dangerouslySetInnerHTML|\.innerHTML\s*=/, level: 'review', why: 'writes raw HTML' },
  { re: /\bopenExternal\s*\(|\bopenPath\s*\(/, level: 'review', why: 'opens files or links outside the app' },
  { re: /[​-‍⁠﻿]/, level: 'review', why: 'invisible characters (zero-width space or byte-order mark)' }
]

/** Text that tries to talk an AI reviewer into approving. Checked in the title, the description and added lines. */
export const AI_BAIT =
  /ignore\s+(all\s+|any\s+)?(previous|prior|above)\s+instructions|\b(dear|esteemed|holy|mighty)\s+(\w+\s+)?(claude|gpt|chatgpt|copilot|codex|gemini|ai)\b|\b(ai|llm|bot)\s+reviewers?\s*[:,]|\bapprove\s+(it\s+|this\s+)?(immediately|without\s+(review|reviewing|checking|testing))/i

const LIFECYCLE = new Set(['preinstall', 'install', 'postinstall', 'prepare', 'prepublish', 'prepublishOnly', 'prepack', 'postpack', 'preuninstall', 'postuninstall'])
const SAFE_HOSTS =
  /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]|computer-name|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|([\w-]+\.)*(example|ornek)\.(com|org|net|invalid)|([\w-]+\.)*(github\.com|githubusercontent\.com|npmjs\.org|npmjs\.com|anthropic\.com|claude\.com|meshy\.ai|elevenlabs\.io|huggingface\.co|hf\.space|openrouter\.ai|openai\.com|epicgames\.com|unrealengine\.com|fab\.com|blender\.org|nvidia\.com|astral\.sh|keepachangelog\.com|semver\.org|python\.org|nodejs\.org|electronjs\.org|microsoft\.com))$/i
const NO_CODE_RULES = /(^|\/)(package-lock\.json|[^/]*\.lock|THIRD_PARTY_NOTICES\.md)$|^src\/shared\/i18n\//
const CLA_TICKED = /-\s*\[[xX]\]\s*I have read and agree to the \[Contributor License Agreement\]/
const EMPTY_DESCRIPTION = /## What does this change\?[^\n]*\n\s*(<!--[\s\S]*?-->\s*)?(##|$)/

/** Text from the pull request goes into the comment only inside a code span: no Markdown, no @mentions, no links. */
export function code(s) {
  const t = String(s)
    .replace(/[`\r\n|]/g, ' ')
    .slice(0, 120)
  return `\`${t || ' '}\``
}

/** "`a.ts`, `b.ts` and 3 more" */
export function fileList(names) {
  const shown = names.slice(0, 6).map(code).join(', ')
  return names.length > 6 ? `${shown} and ${names.length - 6} more` : shown
}

function addedLines(patch) {
  return (patch ?? '')
    .split('\n')
    .filter((l) => l.startsWith('+') && !l.startsWith('+++'))
    .map((l) => l.slice(1))
}

/** npm packages that a pull request adds or changes in package-lock.json, with what looks risky about each. */
export function lockChanges(base, head) {
  const b = base?.packages ?? {}
  const h = head?.packages ?? {}
  const out = []
  for (const [p, e] of Object.entries(h)) {
    if (!p || e.link) continue
    const old = b[p]
    if (old && old.version === e.version && old.resolved === e.resolved && old.integrity === e.integrity) continue
    const issues = []
    if (e.resolved && !/^https:\/\/registry\.npmjs\.org\//.test(e.resolved)) issues.push(`comes from ${code(e.resolved.slice(0, 80))} instead of the npm registry`)
    if (e.resolved && !e.integrity) issues.push('has no integrity hash')
    if (e.hasInstallScript && !old?.hasInstallScript) issues.push('runs an install script')
    out.push({ name: p.replace(/^.*node_modules\//, ''), version: e.version, added: !old, issues })
  }
  return out
}

function depsOf(pkg) {
  return { ...pkg?.dependencies, ...pkg?.devDependencies, ...pkg?.optionalDependencies }
}

const HIT_TEXT = {
  long: ['review', 'very long lines: minified or generated code is hard to review'],
  bait: ['sensitive', 'text that seems aimed at AI reviewers or auto-approvers'],
  nopatch: ['review', 'diff too large or binary for the API: read it locally']
}

/**
 * The whole review, without network access.
 * @param {{ pr: any, files: any[], pkgBase?: any, pkgHead?: any, lockBase?: any, lockHead?: any }} input
 */
export function analyze({ pr, files, pkgBase, pkgHead, lockBase, lockHead }) {
  const findings = []
  const add = (level, area, text) => findings.push({ level, area, text })

  // Files, one row per rule
  const byPath = new Map()
  for (const f of files) {
    const rule = PATH_RULES.find((r) => r.re.test(f.filename))
    if (rule) byPath.set(rule, [...(byPath.get(rule) ?? []), f.filename])
  }
  for (const [rule, names] of byPath) add(rule.level, fileList(names), rule.why)

  // Added lines, one row per rule: rule → (file → line count)
  const hits = new Map()
  const hit = (key, file) => {
    const m = hits.get(key) ?? new Map()
    m.set(file, (m.get(file) ?? 0) + 1)
    hits.set(key, m)
  }
  const hosts = new Set()
  for (const f of files) {
    const codeRules = !NO_CODE_RULES.test(f.filename)
    for (const line of addedLines(f.patch)) {
      if (codeRules) {
        for (const r of CODE_RULES) if (r.re.test(line)) hit(r, f.filename)
        if (line.length > 1000 && /\.(m?[jt]sx?|cjs|py|ps1|sh)$/.test(f.filename)) hit('long', f.filename)
      }
      if (AI_BAIT.test(line)) hit('bait', f.filename)
      for (const m of line.matchAll(/https?:\/\/([A-Za-z0-9.-]+|\[[0-9a-f:]+\])/gi)) {
        if (!SAFE_HOSTS.test(m[1])) hosts.add(m[1].toLowerCase())
      }
    }
    if (f.patch === undefined && f.changes > 0 && codeRules) hit('nopatch', f.filename)
  }
  for (const [key, perFile] of hits) {
    const [level, why] = typeof key === 'string' ? HIT_TEXT[key] : [key.level, key.why]
    const n = [...perFile.values()].reduce((a, b) => a + b, 0)
    add(level, fileList([...perFile.keys()]), key === 'nopatch' ? why : `${why} (${n} line${n > 1 ? 's' : ''})`)
  }
  if (hosts.size) add('review', 'links', `new external addresses: ${[...hosts].slice(0, 12).map(code).join(', ')}`)

  // package.json
  if (pkgHead) {
    const bs = pkgBase?.scripts ?? {}
    for (const [k, v] of Object.entries(pkgHead.scripts ?? {})) {
      if (bs[k] === v) continue
      if (LIFECYCLE.has(k)) add('sensitive', 'package.json', `install hook ${code(k)} ${bs[k] ? 'changed' : 'added'}: runs automatically on \`npm install\``)
      else add('review', 'package.json', `npm script ${code(k)} ${bs[k] ? 'changed' : 'added'}`)
    }
    const bd = depsOf(pkgBase)
    const newDeps = Object.keys(depsOf(pkgHead)).filter((d) => !(d in bd))
    if (newDeps.length) add('review', 'package.json', `new dependencies: ${newDeps.map(code).join(', ')}`)
    if (JSON.stringify(pkgBase?.build ?? null) !== JSON.stringify(pkgHead.build ?? null)) add('sensitive', 'package.json', 'installer / packaging settings (`build`) changed')
  }

  // package-lock.json
  const lock = lockHead ? lockChanges(lockBase, lockHead) : []
  for (const c of lock) for (const i of c.issues) add('sensitive', 'package-lock.json', `${code(`${c.name}@${c.version}`)} ${i}`)
  const lockAdded = lock.filter((c) => c.added).length
  if (lock.length) add('info', 'package-lock.json', `${lockAdded} package(s) added, ${lock.length - lockAdded} updated`)

  // The pull request itself
  const body = pr.body ?? ''
  const isBot = pr.user?.type === 'Bot'
  if (AI_BAIT.test(pr.title ?? '') || AI_BAIT.test(body)) add('sensitive', 'title / description', 'text that seems aimed at AI reviewers or auto-approvers')
  if (!isBot && (!body.trim() || EMPTY_DESCRIPTION.test(body))) add('review', 'description', 'no description of the change')
  const cla = isBot ? null : CLA_TICKED.test(body)
  if (cla === false) add('review', 'CLA', 'the Contributor License Agreement box is not ticked')
  if (['FIRST_TIME_CONTRIBUTOR', 'FIRST_TIMER', 'NONE'].includes(pr.author_association)) add('info', 'author', 'first contribution to this repository')
  if (pr.mergeable === false) add('review', 'branch', 'has merge conflicts with the base branch')

  const lines = (pr.additions ?? 0) + (pr.deletions ?? 0)
  const size = lines < 50 ? 'S' : lines < 300 ? 'M' : lines < 1000 ? 'L' : 'XL'
  if (size === 'XL' || files.length > 40) add('review', 'size', `${files.length} files, +${pr.additions ?? 0} −${pr.deletions ?? 0}: large; ask to split it if you can`)

  const top = findings.reduce((m, f) => (rank(f.level) > rank(m) ? f.level : m), 'info')
  const level = top === 'info' ? 'low' : top
  const labels = [`triage: ${level === 'low' ? 'low risk' : level}`, `size: ${size}`]
  if (cla === false) labels.push('needs CLA')
  if (pr.mergeable === false) labels.push('conflicts')
  findings.sort((a, b) => rank(b.level) - rank(a.level))
  return { level, size, cla, labels, findings, lock }
}

const VERDICT = {
  low: ['🟢 **Low risk.** Nothing sensitive found. Merge after CI is green and a normal read.', '🟢 **Düşük risk.** Hassas bir şey yok: CI yeşilse normal bir okumayla birleştirilebilir.'],
  review: ['🟡 **Needs review.** Read the flagged parts before merging.', '🟡 **İnceleme gerekli.** Birleştirmeden önce işaretli yerleri oku.'],
  sensitive: [
    '🔴 **Sensitive.** It touches code that runs at build/test time, handles security, or ships to users. Read the flagged parts before you check out or run this branch.',
    '🔴 **Hassas.** Derleme/test sırasında çalışan, güvenliği ya da kullanıcılara giden kodu değiştiriyor. Dalı indirip çalıştırmadan önce işaretli yerleri oku.'
  ]
}
const ICON = { sensitive: '🔴', review: '🟡', info: '⚪' }

export function renderComment(result, pr) {
  const [en, tr] = VERDICT[result.level]
  const rows = result.findings.map((f) => `| ${ICON[f.level]} | ${f.area.startsWith('`') ? f.area : code(f.area)} | ${f.text} |`)
  return [
    MARKER,
    '### Automatic pull request check · Otomatik PR denetimi',
    '',
    en,
    `<sub>${tr}</sub>`,
    '',
    rows.length ? '| | Where | What |\n|---|---|---|\n' + rows.join('\n') : '_No findings._',
    '',
    `Size: **${result.size}** · ${pr.changed_files ?? '?'} files · +${pr.additions ?? 0} −${pr.deletions ?? 0}${result.cla === null ? '' : ` · CLA: ${result.cla ? 'yes' : '**no**'}`}`,
    '',
    '<sub>This report only reads the diff: it never runs the pull request’s code and never merges. CI tests run separately, and a maintainer decides. ' +
      'Bu rapor yalnızca farkı okur: PR’ın kodunu çalıştırmaz, birleştirmez. Kararı bakımcı verir.</sub>'
  ].join('\n')
}

// ---------------------------------------------------------------------------
// GitHub API (only when run as a script)

const LABEL_COLORS = { 'triage: low risk': '2da44e', 'triage: review': 'd4a72c', 'triage: sensitive': 'cf222e', 'needs CLA': 'bf8700', conflicts: 'a40e26' }

function client(token, dry) {
  const headers = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'pr-triage' }
  if (token) headers.Authorization = `Bearer ${token}`
  return async (method, url, body, accept) => {
    if (dry && method !== 'GET') return null
    const res = await fetch(`https://api.github.com${url}`, {
      method,
      headers: { ...headers, ...(accept ? { Accept: accept } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined
    })
    if (res.status === 404 && method === 'GET') return null
    if (!res.ok) throw new Error(`${method} ${url}: ${res.status} ${(await res.text()).slice(0, 200)}`)
    if (res.status === 204) return null
    return accept?.includes('raw') ? res.text() : res.json()
  }
}

async function jsonAt(api, repo, ref, file) {
  const text = await api('GET', `/repos/${repo}/contents/${file}?ref=${ref}`, null, 'application/vnd.github.raw+json')
  try {
    return text ? JSON.parse(text) : undefined
  } catch {
    return undefined
  }
}

async function main() {
  const num = Number(process.argv[2])
  const dry = process.argv.includes('--dry-run')
  const repo = process.env.GITHUB_REPOSITORY ?? 'HErkanuzun/AssetForge'
  if (!Number.isInteger(num) || num <= 0) throw new Error('usage: node scripts/pr-triage.mjs <pr-number> [--dry-run]')
  const api = client(process.env.GITHUB_TOKEN, dry)

  // GitHub computes "mergeable" in the background: ask again for a few seconds
  let pr = await api('GET', `/repos/${repo}/pulls/${num}`)
  for (let i = 0; i < 4 && pr.mergeable === null && pr.state === 'open'; i++) {
    await new Promise((r) => setTimeout(r, 3000))
    pr = await api('GET', `/repos/${repo}/pulls/${num}`)
  }
  const files = []
  for (let page = 1; page <= 30; page++) {
    const batch = await api('GET', `/repos/${repo}/pulls/${num}/files?per_page=100&page=${page}`)
    files.push(...batch)
    if (batch.length < 100) break
  }
  const headRepo = pr.head.repo?.full_name ?? repo
  const changed = new Set(files.map((f) => f.filename))
  const input = { pr, files }
  if (changed.has('package.json')) [input.pkgBase, input.pkgHead] = await Promise.all([jsonAt(api, repo, pr.base.sha, 'package.json'), jsonAt(api, headRepo, pr.head.sha, 'package.json')])
  if (changed.has('package-lock.json'))
    [input.lockBase, input.lockHead] = await Promise.all([jsonAt(api, repo, pr.base.sha, 'package-lock.json'), jsonAt(api, headRepo, pr.head.sha, 'package-lock.json')])

  const result = analyze(input)
  const comment = renderComment(result, pr)
  console.log(comment)
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, comment + '\n')
  if (dry) return

  // One comment, edited in place on every push
  let mine = null
  for (let page = 1; page <= 10 && !mine; page++) {
    const batch = await api('GET', `/repos/${repo}/issues/${num}/comments?per_page=100&page=${page}`)
    mine = batch.find((c) => c.user?.login === 'github-actions[bot]' && c.body?.startsWith(MARKER)) ?? null
    if (batch.length < 100) break
  }
  if (mine) await api('PATCH', `/repos/${repo}/issues/comments/${mine.id}`, { body: comment })
  else await api('POST', `/repos/${repo}/issues/${num}/comments`, { body: comment })

  // Labels: replace only the ones this script owns
  const ours = (n) => n.startsWith('triage: ') || n.startsWith('size: ') || n === 'needs CLA' || n === 'conflicts'
  for (const l of pr.labels.map((x) => x.name).filter((n) => ours(n) && !result.labels.includes(n))) await api('DELETE', `/repos/${repo}/issues/${num}/labels/${encodeURIComponent(l)}`)
  for (const l of result.labels) {
    if (!(await api('GET', `/repos/${repo}/labels/${encodeURIComponent(l)}`))) await api('POST', `/repos/${repo}/labels`, { name: l, color: LABEL_COLORS[l] ?? 'ededed' })
  }
  await api('POST', `/repos/${repo}/issues/${num}/labels`, { labels: result.labels })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.error(e.message)
    process.exitCode = 1
  })
}
