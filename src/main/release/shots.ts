// SPDX-License-Identifier: AGPL-3.0-only
// Mağaza ekran görüntüleri: açık Unreal seviyesindeki her kameradan (CameraActor / CineCameraActor) ya da kamera
// yoksa mevcut görünümden yüksek çözünürlüklü görüntü. Yakalama bir sonraki karede olur: her kamera ayrı çağrı,
// dosya beklenir; sonunda görünüm kamerası eski yerine konur. Dosyalar Saved/Screenshots'tan release/store'a taşınır.
import fs from 'node:fs'
import path from 'node:path'
import { runInUe } from '../integrations/ue'
import { sleep } from '../util'
import { L } from '../../shared/i18n'

export interface ShotOptions {
  width: number
  height: number
  /** En fazla kaç kamera (varsayılan 10) */
  max?: number
}

export interface ShotResult {
  dir: string
  files: { file: string; camera: string; w: number; h: number }[]
  cameras: number
  warnings: string[]
}

interface ShotInfo {
  saved: string
  view: [number, number, number, number, number, number]
  cameras: { label: string; path: string }[]
  /** "Use Less CPU when in Background" önceki değeri (null = okunamadı, dokunulmadı) */
  throttle: boolean | null
}

// Arka plandaki editör (Use Less CPU when in Background) görünümü hiç çizmez, istek bekler. Ayar yakalama
// süresince yalnızca bellekte kapatılır (SaveConfig yok) ve sonunda önceki değerine döner.
const PERF = 'unreal.find_object(None, "/Script/UnrealEd.Default__EditorPerformanceSettings")'
const THROTTLE = 'bThrottleCPUWhenNotForeground'
/** Görünümü yeniden çizdir (gerçek zamanlı değilse istek bir sonraki çizime kalır) */
const NUDGE = 'unreal.get_editor_subsystem(unreal.LevelEditorSubsystem).editor_invalidate_viewports()\n'
export const NUDGE_PY = `import unreal\n${NUDGE}`

function forgeResult<T>(r: { output: string; result: string }): T {
  const line = r.output.split('\n').find((l) => l.startsWith('FORGE_RESULT '))
  if (!line) throw new Error(r.result || r.output.slice(-400) || L('Unreal betiği çalışmadı', 'The Unreal script did not run', 'Unreal 脚本未运行'))
  return JSON.parse(line.slice(13)) as T
}

const INFO_PY = `import json, unreal
ues = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem)
loc, rot = ues.get_level_viewport_camera_info()
acts = unreal.get_editor_subsystem(unreal.EditorActorSubsystem).get_all_level_actors()
cams = sorted([{"label": a.get_actor_label(), "path": a.get_path_name()} for a in acts if isinstance(a, unreal.CameraActor)], key=lambda c: c["label"].lower())
throttle = None
try:
    perf = ${PERF}
    throttle = bool(perf.get_editor_property("${THROTTLE}"))
    perf.set_editor_property("${THROTTLE}", False)
except Exception:
    throttle = None
print("FORGE_RESULT " + json.dumps({"saved": unreal.Paths.convert_relative_path_to_full(unreal.Paths.screen_shot_dir()), "view": [loc.x, loc.y, loc.z, rot.pitch, rot.yaw, rot.roll], "cameras": cams, "throttle": throttle}))
`

export function shotPy(name: string, w: number, h: number, cameraPath?: string): string {
  const cam = cameraPath
    ? `cam = next((a for a in unreal.get_editor_subsystem(unreal.EditorActorSubsystem).get_all_level_actors() if a.get_path_name() == ${JSON.stringify(cameraPath)}), None)\nif cam is None:\n    raise RuntimeError("kamera bulunamadı")\n`
    : 'cam = None\n'
  return `import json, unreal\n${cam}unreal.AutomationLibrary.take_high_res_screenshot(${w}, ${h}, ${JSON.stringify(name)}, camera=cam, force_game_view=True)\n${NUDGE}print("FORGE_RESULT " + json.dumps({"ok": True}))\n`
}

/** Görünüm kamerasını (kamera kullanıldıysa) ve arka plan ayarını (değiştirildiyse) geri koyar */
export function restorePy(v: ShotInfo['view'] | null, throttle: boolean | null): string {
  const L = ['import json, unreal']
  if (v)
    L.push(
      `unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).set_level_viewport_camera_info(unreal.Vector(${v[0]}, ${v[1]}, ${v[2]}), unreal.Rotator(roll=${v[5]}, pitch=${v[3]}, yaw=${v[4]}))`
    )
  if (throttle !== null) L.push(`${PERF}.set_editor_property("${THROTTLE}", ${throttle ? 'True' : 'False'})`)
  L.push('print("FORGE_RESULT " + json.dumps({"ok": True}))', '')
  return L.join('\n')
}

/** Dosya oluşup boyutu iki ölçümde sabit kalana dek bekler; dosya yokken 2 sn'de bir dürter */
export async function waitForFile(file: string, timeoutMs = 45000, stepMs = 300, nudge?: () => Promise<unknown>): Promise<boolean> {
  const t0 = Date.now()
  let last = -1
  let nudged = Date.now()
  while (Date.now() - t0 < timeoutMs) {
    if (nudge && last < 0 && Date.now() - nudged > 2000) {
      nudged = Date.now()
      await nudge().catch(() => undefined)
    }
    if (fs.existsSync(file)) {
      const size = fs.statSync(file).size
      if (size > 0 && size === last) return true
      last = size
    }
    await sleep(stepMs)
  }
  return false
}

/** Saved/Screenshots içindeki yalnızca bizim geçici dosyalarımız (AF_shot_*): zaman aşımına uğramış istek sonradan düşebilir */
function sweepTemp(savedDir: string): void {
  try {
    for (const f of fs.readdirSync(savedDir)) if (/^AF_shot_[a-z0-9]+_\d+\.png$/i.test(f)) fs.rmSync(path.join(savedDir, f), { force: true })
  } catch {
    // klasör yoksa Unreal henüz görüntü almamıştır
  }
}

export async function captureScreenshots(projectDir: string, o: ShotOptions): Promise<ShotResult> {
  const w = Math.max(320, Math.min(7680, Math.round(o.width)))
  const h = Math.max(180, Math.min(4320, Math.round(o.height)))
  const info = forgeResult<ShotInfo>(await runInUe(INFO_PY, 30000))
  const dir = path.join(projectDir, 'release', 'store', 'screenshots')
  fs.mkdirSync(dir, { recursive: true })
  // Önceki çekimin görüntüleri (kamera adları değişmiş olabilir) ve Unreal'da sonradan düşmüş geçici dosyalarımız
  for (const f of fs.readdirSync(dir)) if (/^shot_\d+_.*\.png$/i.test(f)) fs.rmSync(path.join(dir, f), { force: true })
  sweepTemp(info.saved)
  const cams = info.cameras.slice(0, Math.max(1, o.max ?? 10))
  const targets: { label: string; path?: string }[] = cams.length ? cams : [{ label: 'görünüm' }]
  const warnings: string[] = []
  if (!cams.length)
    warnings.push(
      L(
        'Seviyede kamera yok: mevcut görünüm yakalandı. Steam en az 5 görüntü ister; seviyeye CameraActor yerleştirip tekrar deneyin.',
        'No camera in the level: the current view was captured. Steam needs at least 5 screenshots; place CameraActors in the level and try again.',
        '关卡中没有相机：已截取当前视图。Steam 至少需要 5 张截图；请在关卡中放置 CameraActor 后重试。'
      )
    )
  else if (info.cameras.length > cams.length)
    warnings.push(
      L(
        `${info.cameras.length} kameradan ilk ${cams.length} tanesi kullanıldı`,
        `Used the first ${cams.length} of ${info.cameras.length} cameras`,
        `已使用 ${info.cameras.length} 个相机中的前 ${cams.length} 个`
      )
    )
  const stamp = Date.now().toString(36)
  const files: ShotResult['files'] = []
  try {
    for (let i = 0; i < targets.length; i++) {
      const t = targets[i]
      const name = `AF_shot_${stamp}_${String(i + 1).padStart(2, '0')}`
      const src = path.join(info.saved, `${name}.png`)
      try {
        forgeResult(await runInUe(shotPy(name, w, h, t.path), 30000))
      } catch (e) {
        warnings.push(`${t.label}: ${(e as Error).message}`)
        continue
      }
      if (!(await waitForFile(src, 60000, 300, () => runInUe(NUDGE_PY, 10000)))) {
        warnings.push(
          L(
            `${t.label}: görüntü dosyası oluşmadı (Unreal penceresi küçültülmüş olabilir; açıp yeniden deneyin)`,
            `${t.label}: no image file was made (the Unreal window may be minimized; restore it and try again)`,
            `${t.label}：没有生成图像文件（Unreal 窗口可能已最小化；请恢复后重试）`
          )
        )
        continue
      }
      const dest = path.join(dir, `shot_${String(files.length + 1).padStart(2, '0')}_${t.label.replace(/[^\w-]+/g, '_').slice(0, 40)}.png`)
      fs.copyFileSync(src, dest)
      fs.rmSync(src, { force: true })
      files.push({ file: dest, camera: t.label, w, h })
    }
  } finally {
    if (cams.length || info.throttle !== null) {
      try {
        forgeResult(await runInUe(restorePy(cams.length ? info.view : null, info.throttle), 30000))
      } catch (e) {
        warnings.push(
          L(
            `Görünüm / editör ayarı geri konamadı: ${(e as Error).message}`,
            `Could not restore the view / editor setting: ${(e as Error).message}`,
            `无法恢复视图或编辑器设置：${(e as Error).message}`
          )
        )
      }
    }
    sweepTemp(info.saved)
  }
  if (files.length && files.length < 5)
    warnings.push(
      L(
        `${files.length} görüntü var; Steam mağaza sayfası en az 5 ister`,
        `There are ${files.length} screenshots; the Steam store page needs at least 5`,
        `共有 ${files.length} 张截图；Steam 商店页面至少需要 5 张`
      )
    )
  return { dir, files, cameras: info.cameras.length, warnings }
}
