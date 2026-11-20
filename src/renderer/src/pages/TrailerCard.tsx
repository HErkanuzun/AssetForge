// SPDX-License-Identifier: AGPL-3.0-only
// Fragman kartı: açık Unreal seviyesinin kameralarından (yoksa otomatik çekimlerden) Level Sequence kurar,
// istenirse Movie Render Queue ile MP4 render eder (release/store/trailer).
import { useEffect, useState } from 'react'
import type { ReleaseSettings } from '../../../shared/build'
import type { TrailerResult, TrailerSound } from '../../../shared/trailer'
import { AsyncButton, Field, NumberInput } from '../components/ui'
import { forgeUrl, useStore } from '../store'

const RES = [
  { v: '1920x1080', label: '1920×1080 (Steam önerisi)' },
  { v: '2560x1440', label: '2560×1440' },
  { v: '3840x2160', label: '3840×2160' },
  { v: '1280x720', label: '1280×720 (hızlı deneme)' }
]

export default function TrailerCard() {
  const { project, update, toast, saveNow } = useStore()
  const rs: ReleaseSettings = project?.release ?? {}
  const set = (p: Partial<ReleaseSettings>) => update((pr) => ({ ...pr, release: { ...pr.release, ...p } }))
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState('')
  const [sounds, setSounds] = useState<TrailerSound[] | null>(null)
  const [result, setResult] = useState<TrailerResult | null>(null)
  const [stamp, setStamp] = useState(0)

  useEffect(() => {
    const off = window.forge.release.onTrailerProgress((m) => setProgress(m))
    window.forge.release.trailerRunning().then(
      (r) => r && setBusy(true),
      () => undefined
    )
    return off
  }, [])

  if (!project) return null
  const shot = rs.trailerShot ?? 4
  const fps = rs.trailerFps ?? 30
  const res = rs.trailerRes ?? '1920x1080'
  const music = rs.trailerMusic ?? ''

  const run = async (render: boolean) => {
    await saveNow()
    const [width, height] = res.split('x').map(Number)
    setBusy(true)
    setResult(null)
    setProgress('')
    try {
      const r = await window.forge.release.trailer(project, { shot, fps, music, render, width, height })
      setResult(r)
      setStamp(Date.now())
      toast(render ? `Fragman render edildi (${r.duration} sn)` : `Fragman sekansı kuruldu: ${r.shots.length} çekim, ${r.duration} sn`, r.warnings.length ? 'info' : 'ok')
    } finally {
      setBusy(false)
      setProgress('')
    }
  }

  return (
    <section className="card">
      <div className="row between">
        <h3>Fragman (Unreal Sequencer)</h3>
        <div className="row" style={{ gap: 8 }}>
          {busy && (
            <button className="btn ghost" onClick={() => window.forge.release.cancelTrailer()}>
              İptal
            </button>
          )}
          <AsyncButton disabled={busy} className="ghost" title="Level Sequence’i kurar; Sequencer’da açıp düzenleyebilirsiniz" onClick={() => run(false)}>
            Sekansı kur
          </AsyncButton>
          <AsyncButton disabled={busy} className="primary" title="Sekansı kurar ve Movie Render Queue ile MP4’e render eder" onClick={() => run(true)}>
            {busy ? 'Çalışıyor…' : 'Kur ve MP4 render et'}
          </AsyncButton>
        </div>
      </div>
      <p className="muted small">
        Açık seviyedeki her kameradan bir çekim (yavaş ileri itme), kamera kesmeleri, siyahtan açılış / kapanış ve müzik. Seviyede kamera yoksa seviyenin sınırlarına göre otomatik çekimler kurulur.
        Kameralar sekansın içindedir; seviyeye aktör eklenmez. Render sırasında Unreal seviyeyi oyun görünümünde oynatır.
      </p>
      <div className="grid2">
        <Field label="Çekim süresi (sn)" help="Kamera başına; Steam fragmanı 2 dakikadan kısa olmalı">
          <NumberInput value={shot} step={0.5} onChange={(v) => set({ trailerShot: Math.max(1.5, Math.min(15, v || 4)) })} />
        </Field>
        <Field label="Kare hızı">
          <select className="gd-in" value={fps} onChange={(e) => set({ trailerFps: Number(e.target.value) as 24 | 30 | 60 })}>
            <option value={24}>24</option>
            <option value={30}>30</option>
            <option value={60}>60</option>
          </select>
        </Field>
        <Field label="Çözünürlük">
          <select className="gd-in" value={res} onChange={(e) => set({ trailerRes: e.target.value })}>
            {RES.map((r) => (
              <option key={r.v} value={r.v}>
                {r.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Müzik" help="Otomatik: Unreal’a aktarılmış müziklerden (SC_Music) en uzunu">
          <div className="row" style={{ gap: 6 }}>
            <select className="gd-in" value={music} onChange={(e) => set({ trailerMusic: e.target.value })}>
              <option value="">Otomatik</option>
              <option value="none">Sessiz</option>
              {music && music !== 'none' && !sounds?.some((s) => s.path === music) && <option value={music}>{music.split('/').pop()}</option>}
              {sounds?.map((s) => (
                <option key={s.path} value={s.path}>
                  {s.music ? '♪ ' : ''}
                  {s.name} ({Math.round(s.duration)} sn)
                </option>
              ))}
            </select>
            <AsyncButton
              className="ghost small"
              title="Unreal projesindeki sesleri listeler"
              onClick={async () => {
                const r = await window.forge.release.trailerSounds(project)
                setSounds(r)
                if (!r.length) toast('Unreal’da aktarılmış ses yok', 'info')
              }}
            >
              Listele
            </AsyncButton>
          </div>
        </Field>
      </div>
      {busy && progress && <p className="small">{progress}</p>}
      {result && (
        <div className="pack-result">
          <div className="small">
            <code>{result.sequence}</code> — {result.shots.length} çekim, {result.duration} sn, {result.fps} fps{result.music ? `, müzik: ${result.music.split('/').pop()}` : ', sessiz'}
          </div>
          <ol className="small">
            {result.shots.map((s, i) => (
              <li key={i}>
                {s.label} — {s.start} sn’den {s.seconds} sn
              </li>
            ))}
          </ol>
          {result.video && (
            <>
              <video src={`${forgeUrl(result.video)}?t=${stamp}`} controls style={{ width: '100%', maxWidth: 720, borderRadius: 6 }} />
              <div className="row" style={{ gap: 8 }}>
                <button className="btn ghost small" onClick={() => window.forge.openPath(result.video!.replace(/[\\/][^\\/]+$/, ''))}>
                  Klasörü aç
                </button>
              </div>
            </>
          )}
          {result.warnings.length > 0 && (
            <ul className="small gd-issues">
              {result.warnings.map((w, i) => (
                <li key={i}>⚠ {w}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  )
}
