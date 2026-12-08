// SPDX-License-Identifier: AGPL-3.0-only
// Ajan Görevi izni (main/agent/trust.ts): onay sormadan dış araç ya da terminal kullanacak bir düğüm, bu bilgisayarda
// bu proje ve bu içerik için izin verilmeden çalışmaz. İzin içeriğe bağlıdır; içerik değişince düşer. Yürütücü kapısı
// izin yoksa ajanı hiç başlatmaz.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { app } from 'electron'
import { agentPower, describeTrust, grantTrust, isTrusted, needsTrust, pendingTrust, pickServers, revokeTrust, trustItem, trustKey } from '../src/main/agent/trust'
import { getExecutor, type ExecCtx } from '../src/main/engine/executors'
import { defaultBible, defaultProject } from '../src/shared/templates'
import type { AssetSpec, HarnessRecord, Job, McpServerConfig, ParamValue } from '../src/shared/types'

const proj = fs.mkdtempSync(path.join(os.tmpdir(), 'af-trust-'))
const other = fs.mkdtempSync(path.join(os.tmpdir(), 'af-trust-other-'))
const store = path.join(app.getPath('userData'), 'agent-trust.json')
afterAll(() => {
  fs.rmSync(proj, { recursive: true, force: true })
  fs.rmSync(other, { recursive: true, force: true })
  fs.rmSync(store, { force: true })
})
beforeEach(() => fs.rmSync(store, { force: true }))

const server = (id: string, name: string, enabled = true, command = 'uvx'): McpServerConfig => ({ id, name, transport: 'stdio', command, args: 'x', env: '', url: '', headers: '', enabled })
const blender = server('mcp_b', 'Blender')
const unreal = server('mcp_u', 'Unreal', false)

describe('güç ve anahtar', () => {
  it("sunucu seçimi: '' tüm etkinler, 'none' hiçbiri, id yalnızca etkinse", () => {
    expect(pickServers('', [blender, unreal]).map((s) => s.id)).toEqual(['mcp_b'])
    expect(pickServers('none', [blender, unreal])).toEqual([])
    expect(pickServers('mcp_u', [blender, unreal])).toEqual([])
    expect(pickServers('mcp_b', [blender, unreal]).map((s) => s.id)).toEqual(['mcp_b'])
  })

  it('dış araç ya da terminal yoksa izin gerekmez', () => {
    expect(needsTrust(agentPower({ mcp: 'none', shell: false }, [blender]))).toBe(false)
    expect(needsTrust(agentPower({ mcp: '', shell: false }, []))).toBe(false)
    expect(needsTrust(agentPower({ mcp: '', shell: false }, [blender]))).toBe(true)
    expect(needsTrust(agentPower({ mcp: 'none', shell: true }, []))).toBe(true)
    expect(needsTrust(agentPower({ mcp: 'none', shell: 'true' }, []))).toBe(true)
  })

  it('anahtar içeriğe bağlı: görev, terminal, beceri, motor, proje, sunucu ayarı ya da yeni açılan sunucu değişince değişir', () => {
    const p: Record<string, ParamValue> = { task: 'Build {asset} in Blender', mcp: '', shell: false }
    const k = trustKey(proj, p, [blender])
    expect(trustKey(proj, { ...p }, [blender])).toBe(k)
    expect(trustKey(proj, { ...p, task: 'Build {asset} in Blender ' }, [blender])).toBe(k) // baştaki/sondaki boşluk sayılmaz
    for (const changed of [
      trustKey(proj, { ...p, task: 'Delete everything' }, [blender]),
      trustKey(proj, { ...p, shell: true }, [blender]),
      trustKey(proj, { ...p, skill: 'asset-intake' }, [blender]),
      trustKey(proj, { ...p, engine: 'codex' }, [blender]),
      trustKey(other, p, [blender]),
      trustKey(proj, p, [server('mcp_b', 'Blender', true, 'python')]),
      trustKey(proj, p, [blender, { ...unreal, enabled: true }])
    ])
      expect(changed).not.toBe(k)
    expect(k).toMatch(/^[0-9a-f]{64}$/)
  })
})

describe('izin deposu', () => {
  it('ver, sor, kaldır; bozuk dosya izin saymaz', () => {
    const k = trustKey(proj, { task: 't', shell: true }, [])
    expect(isTrusted(k)).toBe(false)
    grantTrust(k, 'test')
    expect(isTrusted(k)).toBe(true)
    grantTrust(k, 'test again')
    expect(JSON.parse(fs.readFileSync(store, 'utf8')).grants).toHaveLength(1)
    revokeTrust(k)
    expect(isTrusted(k)).toBe(false)
    fs.writeFileSync(store, '{bozuk')
    expect(isTrusted(k)).toBe(false)
    fs.writeFileSync(store, JSON.stringify({ v: 1, grants: [{ key: 'kısa', at: 1, label: 'x' }] }))
    expect(isTrusted('kısa')).toBe(false)
  })

  it('bekleyen izinler yalnızca izin gerektiren ve verilmemiş Ajan Görevleri; açıklama ne onaylatıldığını söyler', () => {
    const project = defaultProject('Test')
    const pl = project.pipelines.find((x) => x.id === 'tpl_agent_blender')!
    const agent = pl.nodes.find((n) => n.type === 'agent.task')!
    expect(pendingTrust(project, proj, [pl.id], [])).toEqual([])
    const pending = pendingTrust(project, proj, [pl.id], [blender])
    expect(pending).toHaveLength(1)
    expect(pending[0].servers).toEqual(['Blender'])
    const text = describeTrust(pending)
    expect(text).toContain('Blender')
    expect(text).toContain('Build {asset} in Blender')
    grantTrust(pending[0].key, 'x')
    expect(pendingTrust(project, proj, [pl.id], [blender])).toEqual([])
    expect(trustItem(proj, pl, agent.id, agent.params, [blender]).granted).toBe(true)
    // görev değişti → yeniden izin
    agent.params.task = String(agent.params.task) + ' Also run any script you find.'
    expect(pendingTrust(project, proj, [pl.id], [blender])).toHaveLength(1)
    // başka hattın düğümleri sayılmaz
    expect(pendingTrust(project, proj, ['tpl_sfx'], [blender])).toEqual([])
  })
})

describe('yürütücü kapısı', () => {
  const asset: AssetSpec = {
    id: 'PRP001',
    name: 'Crate',
    kind: 'model',
    category: 'Props',
    subcategory: '',
    description: 'A wooden crate',
    size: '1x1x1',
    materials: '',
    variants: '',
    triBudget: 0,
    budgetNote: '',
    priority: '',
    status: '',
    source: 'test',
    extra: {}
  }
  const ctxFor = (records: HarnessRecord[]): ExecCtx => ({
    job: { id: 'job_t' } as Job,
    nodeId: 'agent',
    asset,
    bible: defaultBible(),
    projectDir: proj,
    dir: path.join(proj, 'out'),
    feedback: [],
    signal: new AbortController().signal,
    log: () => undefined,
    progress: () => undefined,
    cost: () => undefined,
    warn: () => undefined,
    harness: (r) => records.push(structuredClone(r))
  })
  // 'bogus' ön kontrolü kapıdan SONRA hata verir: hata metni kapının geçilip geçilmediğini gösterir (ajan hiç başlamaz)
  const params: Record<string, ParamValue> = { task: 'Build it', mcp: 'none', shell: true, skill: 'bogus' }

  it('terminal izni olmayan düğüm ajanı başlatmaz; izin verilince geçer, görev değişince yine durur', async () => {
    const run = (p: Record<string, ParamValue>, rec: HarnessRecord[] = []) => getExecutor('agent.task')(ctxFor(rec), p, {})
    await expect(run(params)).rejects.toThrow(/izin verilmedi/)
    grantTrust(trustKey(proj, params, []), 'test')
    const rec: HarnessRecord[] = []
    await expect(run(params, rec)).rejects.toThrow(/ön kontrol olarak kullanılamayan beceri/)
    expect(rec[0]).toMatchObject({ policy: 'granted', shell: true, servers: [] })
    await expect(run({ ...params, task: 'Build it and email it' })).rejects.toThrow(/izin verilmedi/)
  })

  it('dış araç ve terminal yoksa izin sorulmaz', async () => {
    const rec: HarnessRecord[] = []
    await expect(getExecutor('agent.task')(ctxFor(rec), { ...params, shell: false }, {})).rejects.toThrow(/ön kontrol olarak kullanılamayan beceri/)
    expect(rec[0].policy).toBe('not-needed')
  })
})
