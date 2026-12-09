// SPDX-License-Identifier: AGPL-3.0-only
// Kimodo kurulmamışken "Kimodo servisi çalışmıyor → Servisi başlat" hatası (kullanıcı raporu, 2026-12-09):
//   - kurulu sayılmak için klasörün var olması yetmez (durum sorgusu bile klasörü oluşturuyordu),
//   - üretim kuyruğa girmeden ne eksik olduğu söylenir,
//   - kuruluysa ama servis kapalıysa üretim servisi kendisi açar ve hazır olmasını bekler,
//   - kurulum klasörünün diskindeki boş alan bildirilir; durum sorgusu klasör oluşturmaz, uv önbelleği kurulum diskinde.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'af-kimodo-'))
vi.mock('electron', async (orig) => {
  const real = await orig<typeof import('./stubs/electron')>()
  return { ...real, app: { ...real.app, getPath: () => tmp } }
})
const ps = vi.hoisted(() => ({ calls: [] as string[], status: {} as Record<string, boolean>, codes: {} as Record<string, number>, gpu: '' }))
vi.mock('../src/main/integrations/process', () => ({
  run: async (cmd: string, args: string[]) => {
    if (cmd === 'nvidia-smi') return ps.gpu ? { code: 0, out: ps.gpu + '\n' } : { code: -1, out: '' }
    const step = args[args.indexOf('-Step') + 1]
    ps.calls.push(step)
    if (step === 'status') return { code: 0, out: `[forge] x\n${JSON.stringify(ps.status)}` }
    return { code: ps.codes[step] ?? 0, out: '' }
  }
}))

const settings = await import('../src/main/settings')
const { diskFreeGb, ensureKimodo, forgetKimodoStatus, kimodoInstall, kimodoInstalled, kimodoPrecheck, kimodoSetupProblem, kimodoStatus, LLAMA_LICENSE_URL } =
  await import('../src/main/integrations/kimodo')

const home = path.join(tmp, 'kimodo')
const ALL = { venv: true, torch: true, cloned: true, kimodo: true, token: true, running: false }

/** /health yanıtları sırayla; bitince sonuncusu tekrarlanır */
function healthSeq(...oks: boolean[]) {
  let i = 0
  vi.stubGlobal('fetch', async (url: string) => {
    expect(url).toBe('http://127.0.0.1:9551/health')
    const ok = oks[Math.min(i++, oks.length - 1)]
    if (!ok) throw new Error('ECONNREFUSED')
    return new Response(JSON.stringify({ model: 'kimodo', device: 'cuda' }), { status: 200 })
  })
}

beforeEach(() => {
  fs.rmSync(home, { recursive: true, force: true })
  settings.setSettings({ kimodoBackend: 'native', kimodoHome: home, kimodoUrl: 'http://127.0.0.1:9551', secrets: { huggingface: '' } })
  forgetKimodoStatus()
  ps.calls = []
  ps.status = {}
  ps.codes = {}
  ps.gpu = ''
  vi.unstubAllGlobals()
})
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }))

function install() {
  fs.mkdirSync(path.join(home, 'venv', 'Scripts'), { recursive: true })
  fs.writeFileSync(path.join(home, 'venv', 'Scripts', 'python.exe'), '')
  fs.mkdirSync(path.join(home, 'kimodo', '.git'), { recursive: true })
  settings.setSettings({ secrets: { huggingface: 'hf_test' } })
}

describe('kurulu mu', () => {
  it('yalnızca klasörün var olması "kurulu" saydırmaz; eksikler adıyla söylenir', () => {
    fs.mkdirSync(path.join(home, 'hf'), { recursive: true })
    expect(kimodoInstalled()).toBe(false)
    const why = kimodoSetupProblem()
    expect(why).toMatch(/kurulu değil/)
    expect(why).toContain('Python 3.12 + PyTorch')
    expect(why).toContain('Kimodo deposu')
    expect(why).toContain('Hugging Face')
    expect(why).toContain('NVIDIA Kimodo')
  })

  it('Python ortamı, depo ve Hugging Face anahtarı varsa sorun yok', () => {
    install()
    expect(kimodoInstalled()).toBe(true)
    expect(kimodoSetupProblem()).toBeNull()
  })
})

describe('üretimden önce (ensureKimodo)', () => {
  it('servis hazırsa PowerShell’e hiç sorulmaz', async () => {
    healthSeq(true)
    await ensureKimodo()
    expect(ps.calls).toEqual([])
  })

  it('kurulum eksikse servis başlatılmaz; hata ne eksik olduğunu söyler', async () => {
    healthSeq(false)
    ps.status = { ...ALL, venv: false, torch: false, cloned: false, kimodo: false, token: false }
    await expect(ensureKimodo()).rejects.toThrow(/kurulu değil \(eksik: Python 3.12 \+ PyTorch \(CUDA\), Kimodo deposu \(NVIDIA\), Kimodo bağımlılıkları, Hugging Face/)
    expect(ps.calls).not.toContain('start')
  })

  it('kuruluysa ama kapalıysa servisi kendisi açar ve hazır olmasını bekler', async () => {
    settings.setSettings({ secrets: { huggingface: 'hf_test' } })
    healthSeq(false, false, false, true)
    ps.status = ALL
    const log: string[] = []
    await ensureKimodo(undefined, (l) => log.push(l), { waitMs: 5000, pollMs: 5 })
    expect(ps.calls).toEqual(['status', 'start'])
    expect(log.join('\n')).toMatch(/açılıyor/)
    expect(log.at(-1)).toMatch(/hazır/)
  })

  it('zaten açılıyorsa yeniden başlatmaz; süre dolarsa ya da iptal edilirse açık bir hata verir', async () => {
    settings.setSettings({ secrets: { huggingface: 'hf_test' } })
    healthSeq(false)
    ps.status = { ...ALL, running: true }
    await expect(ensureKimodo(undefined, undefined, { waitMs: 30, pollMs: 5 })).rejects.toThrow(/hazır olmadı/)
    expect(ps.calls).not.toContain('start')

    const ac = new AbortController()
    ac.abort()
    await expect(ensureKimodo(ac.signal, undefined, { waitMs: 5000, pollMs: 5 })).rejects.toThrow(/İptal/)
  })
})

describe('disk ve kurulum betiği', () => {
  it('boş alan, henüz olmayan klasörün en yakın üst klasöründen okunur', () => {
    const gb = diskFreeGb(path.join(tmp, 'yok', 'daha', 'derin'))
    expect(gb).toBeGreaterThan(0)
    expect(gb).toBe(diskFreeGb(tmp))
  })

  it('durum / günlük / durdurma klasör oluşturmaz; uv önbelleği kurulum klasöründe', () => {
    const ps1 = fs.readFileSync(path.join(__dirname, '..', 'resources', 'kimodo', 'setup_native.ps1'), 'utf8')
    const mk = ps1.split(/\r?\n/).filter((l) => /New-Item -ItemType Directory -Force -Path \$Root, \$HfHome/.test(l))
    expect(mk).toHaveLength(1)
    expect(mk[0]).toMatch(/-notin @\('status', 'logs', 'stop'\)/)
    expect(ps1).toMatch(/\$env:UV_CACHE_DIR = Join-Path \$Root 'uv-cache'/)
  })

  it('yerel araçların stderr çıktısı betiği durdurmaz (git clone "Cloning into…" ile düşüyordu)', () => {
    // Windows PowerShell 5.1'de $ErrorActionPreference = 'Stop' altında "2>&1" stderr satırını hata kaydına çevirip
    // betiği durdurur: yönlendirme yalnızca 'Continue' altında çalışan Invoke-Quiet içinde olmalı
    const lines = fs.readFileSync(path.join(__dirname, '..', 'resources', 'kimodo', 'setup_native.ps1'), 'utf8').split(/\r?\n/)
    const redirects = lines.filter((l) => !l.trim().startsWith('#') && l.includes('2>&1'))
    expect(redirects).toHaveLength(1)
    expect(redirects[0]).toMatch(/try \{ & \$Cmd 2>&1 \| Out-Null \}/)
    expect(lines.some((l) => l.includes('Invoke-Quiet { git clone'))).toBe(true)
  })
})

describe('tek tıkla kurulum (kimodoInstall)', () => {
  const NONE = { venv: false, torch: false, cloned: false, kimodo: false, token: false, running: false }

  it('eksik adımlar sırayla kurulur; yapılmış adımlar atlanır', async () => {
    settings.setSettings({ secrets: { huggingface: 'hf_test' } })
    ps.status = { ...NONE, venv: true, torch: true }
    const log: string[] = []
    await kimodoInstall((l) => log.push(l))
    expect(ps.calls).toEqual(['status', 'clone', 'deps', 'token', 'start'])
    expect(log[0]).toMatch(/Adım 1\/4: Kimodo deposu/)
    expect(log.at(-1)).toMatch(/Kimodo kuruldu/)
  })

  it('Hugging Face anahtarı yoksa büyük indirmeler yapılır, anahtar adımında açık bir mesajla durur', async () => {
    ps.status = NONE
    await expect(kimodoInstall(() => undefined)).rejects.toThrow(/Hugging Face.*Kuruluma devam et/s)
    expect(ps.calls).toEqual(['status', 'env', 'clone', 'deps'])
  })

  it('Llama-3 lisansı kabul edilmemişse lisans sayfasını söyler; başka bir adım düşerse hangisi olduğunu', async () => {
    settings.setSettings({ secrets: { huggingface: 'hf_test' } })
    ps.status = { ...NONE, venv: true, torch: true, cloned: true, kimodo: true }
    ps.codes = { token: 3 }
    await expect(kimodoInstall(() => undefined)).rejects.toThrow(LLAMA_LICENSE_URL)

    ps.calls = []
    ps.status = NONE
    ps.codes = { clone: 1 }
    await expect(kimodoInstall(() => undefined)).rejects.toThrow(/Kimodo deposu \(NVIDIA\)” adımı başarısız \(kod 1\)/)
    expect(ps.calls).toEqual(['status', 'env', 'clone'])
  })

  it('WSL yolunda tek tık yok (adımlar yönetici onayı ve yeniden başlatma ister)', async () => {
    settings.setSettings({ kimodoBackend: 'wsl' })
    await expect(kimodoInstall(() => undefined)).rejects.toThrow(/Yerel Windows/)
    settings.setSettings({ kimodoBackend: 'native' })
  })

  it('ön denetim: ekran kartı, Hugging Face ve Blender', async () => {
    ps.gpu = 'NVIDIA GeForce RTX 3070, 8192'
    const a = await kimodoPrecheck()
    expect(a.gpu).toEqual({ name: 'NVIDIA GeForce RTX 3070', vramGb: 8 })
    expect(a).toMatchObject({ backend: 'native', huggingface: false, installed: false, needsGb: 30 })
    expect(a.diskFreeGb).toBeGreaterThan(0)
    ps.gpu = ''
    settings.setSettings({ secrets: { huggingface: 'hf_test' } })
    const b = await kimodoPrecheck()
    expect(b.gpu).toBeUndefined()
    expect(b.huggingface).toBe(true)
  })
})

describe('kurulum durumu önbelleği', () => {
  it('durum betiği 60 sn içinde bir kez çalışır; bir adım çalışınca yeniden sorulur', async () => {
    ps.status = { venv: true, torch: true, cloned: false, kimodo: false, token: false, running: false }
    await kimodoStatus()
    await kimodoStatus()
    expect(ps.calls.filter((c) => c === 'status')).toHaveLength(1)
    settings.setSettings({ secrets: { huggingface: 'hf_test' } })
    await kimodoStatus()
    expect(ps.calls.filter((c) => c === 'status')).toHaveLength(2)
    await kimodoInstall(() => undefined)
    await kimodoStatus()
    expect(ps.calls.filter((c) => c === 'status')).toHaveLength(4)
  })
})
