// SPDX-License-Identifier: AGPL-3.0-only
// Derlemeden sonra paketli oyunun kısa açılış denemesi: pencere ve ses olmadan (-nullrhi -nosound) açılır, ilk haritanın
// yüklendiği günlükten okunur, sonra kapatılır. Açılışta çöken (eksik eklenti, eksik asset, Blueprint hatası) bir derleme
// "hazır" görünmesin. Shipping günlük yazmaz: orada yalnızca birkaç saniye açık kaldığına bakılır.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import type { LaunchTest } from '../../shared/build'
import { L } from '../../shared/i18n'

const strip = (l: string) =>
  l
    .replace(/^\[[^\]]*\]\[\s*\d+\]/, '')
    .replace(/^LogWindows: Error:\s?/, '')
    .trim()

/** Günlükteki ölümcül hata (eksik eklenti satırı ve ardından gelen açıklama önce) */
export function fatalOf(log: string): string | undefined {
  const lines = log.split(/\r?\n/)
  const plugin = lines.findIndex((l) => /Unable to load plugin/.test(l))
  if (plugin >= 0)
    return lines
      .slice(plugin, plugin + 3)
      .map(strip)
      .filter(Boolean)
      .join(' ')
  const i = lines.findIndex((l) => /Fatal error:|Assertion failed:|Unhandled Exception:|=== Critical error: ===/.test(l))
  if (i < 0) return undefined
  // "Fatal error: [File:…] [Line: …]" yalnızca konum: sonraki dolu satır asıl iletidir
  const tail = lines
    .slice(i, i + 6)
    .map(strip)
    .filter((l) => l && !l.startsWith('=== Critical error'))
  return tail.slice(0, 2).join(' ') || strip(lines[i])
}

/** İlk yüklenen harita ve oyun modu */
export function loadedOf(log: string): { map?: string; gameMode?: string; complete: boolean } {
  const maps = [...log.matchAll(/LoadMap: ([^\s?]+)/g)].map((m) => m[1])
  const modes = [...log.matchAll(/Game class is '([^']+)'/g)].map((m) => m[1])
  return { map: maps.at(-1), gameMode: modes.at(-1), complete: /Load map complete/.test(log) }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export async function launchTest(gameDir: string, exe: string, o: { log: string; shipping?: boolean; timeoutMs?: number; settleMs?: number }): Promise<LaunchTest> {
  const t0 = Date.now()
  const seconds = () => Math.round((Date.now() - t0) / 1000)
  fs.rmSync(o.log, { force: true })
  let proc: ReturnType<typeof spawn>
  try {
    proc = spawn(path.join(gameDir, exe), ['-nullrhi', '-nosound', '-unattended', '-nosplash', `-abslog=${o.log}`], { cwd: gameDir, windowsHide: true, stdio: 'ignore' })
  } catch (e) {
    // geçersiz / bozuk exe: Windows süreci hiç başlatmaz
    return {
      ok: false,
      seconds: 0,
      error: L(`Oyun başlatılamadı: ${(e as Error).message}`, `The game could not be started: ${(e as Error).message}`, `游戏无法启动：${(e as Error).message}`),
      log: o.log
    }
  }
  let exitCode: number | null | undefined
  let spawnError = ''
  proc.on('exit', (c) => (exitCode = c))
  proc.on('error', (e) => (spawnError = e.message))
  const read = () => {
    try {
      return fs.readFileSync(o.log, 'utf8')
    } catch {
      return ''
    }
  }
  const timeout = o.timeoutMs ?? 120_000
  const settle = o.settleMs ?? 4000
  let loadedAt = 0
  try {
    while (Date.now() - t0 < timeout) {
      await sleep(1000)
      if (spawnError) return { ok: false, seconds: seconds(), error: spawnError, log: o.log }
      const text = read()
      const fatal = fatalOf(text)
      if (fatal) return { ok: false, seconds: seconds(), exitCode, error: fatal, log: o.log, ...loadedOf(text) }
      if (exitCode !== undefined)
        return {
          ok: false,
          seconds: seconds(),
          exitCode,
          error: L(`Oyun açılışta kapandı (çıkış kodu ${exitCode})`, `The game closed at startup (exit code ${exitCode})`, `游戏在启动时退出（退出代码 ${exitCode}）`),
          log: o.log,
          ...loadedOf(text)
        }
      const l = loadedOf(text)
      if (!loadedAt && l.complete) loadedAt = Date.now()
      if (loadedAt && Date.now() - loadedAt >= settle) return { ok: true, seconds: seconds(), map: l.map, gameMode: l.gameMode, log: o.log }
      // Shipping günlük yazmaz: çökmeden bu kadar açık kaldıysa yeter
      if (o.shipping && !text && Date.now() - t0 >= 20_000) return { ok: true, seconds: seconds(), log: o.log }
    }
    return {
      ok: false,
      seconds: seconds(),
      error: L(
        `Oyun ${Math.round(timeout / 1000)} sn içinde bir harita yüklemedi`,
        `The game did not load a map within ${Math.round(timeout / 1000)} s`,
        `游戏未能在 ${Math.round(timeout / 1000)} 秒内加载地图`
      ),
      log: o.log,
      ...loadedOf(read())
    }
  } finally {
    if (exitCode === undefined && proc.pid) {
      await new Promise<void>((r) => spawn('taskkill', ['/pid', String(proc.pid), '/T', '/F'], { windowsHide: true }).on('close', () => r()))
    }
    // Kökteki exe yalnızca başlatıcıdır; asıl oyun (…/Binaries/Win64/<ad>.exe) alt süreçtir ve başlatıcı ölünce kalabilir
    await killUnder(gameDir)
  }
}

/** Yolu klasörün altında olan tüm süreçleri kapatır (paketli oyunun başlatıcısı ve asıl oyun) */
export function killUnder(dir: string): Promise<void> {
  if (process.platform !== 'win32') return Promise.resolve()
  const like = `${path.resolve(dir).replace(/'/g, "''")}\\*`
  const ps = `Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -like '${like}' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`
  return new Promise<void>((r) => {
    const p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { windowsHide: true, stdio: 'ignore' })
    p.on('close', () => r())
    p.on('error', () => r())
  })
}
