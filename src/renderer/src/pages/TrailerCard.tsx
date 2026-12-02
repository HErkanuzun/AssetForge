// SPDX-License-Identifier: AGPL-3.0-only
// Fragman kartı: açık Unreal seviyesinin kameralarından (yoksa otomatik çekimlerden) Level Sequence kurar,
// istenirse Movie Render Queue ile MP4 render eder (release/store/trailer).
import { CardHead } from '../components/overlay'
import { useEffect, useState } from 'react'
import type { ReleaseSettings } from '../../../shared/build'
import type { TrailerResult, TrailerSound } from '../../../shared/trailer'
import { AsyncButton, Field, NumberInput } from '../components/ui'
import { forgeUrl, useStore } from '../store'

import { L } from '../../../shared/i18n'
const RES = [
  { v: '1920x1080', label: L('1920×1080 (Steam önerisi)', '1920×1080 (Steam recommended)') },
  { v: '2560x1440', label: '2560×1440' },
  { v: '3840x2160', label: '3840×2160' },
  { v: '1280x720', label: L('1280×720 (hızlı deneme)', '1280×720 (quick test)') }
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
      toast(
        render
          ? L(`Fragman render edildi (${r.duration} sn)`, `Trailer rendered (${r.duration} s)`)
          : L(`Fragman sekansı kuruldu: ${r.shots.length} çekim, ${r.duration} sn`, `Trailer sequence built: ${r.shots.length} shots, ${r.duration} s`),
        r.warnings.length ? 'info' : 'ok'
      )
    } finally {
      setBusy(false)
      setProgress('')
    }
  }

  return (
    <section className="card">
      <CardHead
        title={L('Fragman (Unreal Sequencer)', 'Trailer (Unreal Sequencer)')}
        sub={L('Açık seviyedeki kameralardan otomatik fragman.', 'An automatic trailer from the cameras in the open level.')}
        info={
          <>
            {L(
              'Açık seviyedeki her kameradan bir çekim (yavaş ileri itme), kamera kesmeleri, siyahtan açılış / kapanış ve müzik. Seviyede kamera yoksa seviyenin sınırlarına göre otomatik çekimler kurulur. Kameralar sekansın içindedir; seviyeye aktör eklenmez. Render sırasında Unreal seviyeyi oyun görünümünde oynatır.',
              'One shot from every camera in the open level (slow push-in), camera cuts, fade from / to black and music. If the level has no cameras, shots are built automatically from the level bounds. The cameras live inside the sequence; no actors are added to the level. While rendering, Unreal plays the level in game view.'
            )}
          </>
        }
      >
        <div className="row" style={{ gap: 8 }}>
          {busy && (
            <button className="btn ghost" onClick={() => window.forge.release.cancelTrailer()}>
              {L('İptal', 'Cancel')}
            </button>
          )}
          <AsyncButton
            disabled={busy}
            className="ghost"
            title={L('Level Sequence’i kurar; Sequencer’da açıp düzenleyebilirsiniz', 'Builds the Level Sequence; you can open and edit it in Sequencer')}
            onClick={() => run(false)}
          >
            {L('Sekansı kur', 'Build sequence')}
          </AsyncButton>
          <AsyncButton
            disabled={busy}
            className="primary"
            title={L('Sekansı kurar ve Movie Render Queue ile MP4’e render eder', 'Builds the sequence and renders it to MP4 with Movie Render Queue')}
            onClick={() => run(true)}
          >
            {busy ? L('Çalışıyor…', 'Working…') : L('Kur ve MP4 render et', 'Build and render MP4')}
          </AsyncButton>
        </div>
      </CardHead>
      <div className="grid2">
        <Field label={L('Çekim süresi (sn)', 'Shot length (s)')} help={L('Kamera başına; Steam fragmanı 2 dakikadan kısa olmalı', 'Per camera; a Steam trailer should be shorter than 2 minutes')}>
          <NumberInput value={shot} step={0.5} onChange={(v) => set({ trailerShot: Math.max(1.5, Math.min(15, v || 4)) })} />
        </Field>
        <Field label={L('Kare hızı', 'Frame rate')}>
          <select className="gd-in" value={fps} onChange={(e) => set({ trailerFps: Number(e.target.value) as 24 | 30 | 60 })}>
            <option value={24}>24</option>
            <option value={30}>30</option>
            <option value={60}>60</option>
          </select>
        </Field>
        <Field label={L('Çözünürlük', 'Resolution')}>
          <select className="gd-in" value={res} onChange={(e) => set({ trailerRes: e.target.value })}>
            {RES.map((r) => (
              <option key={r.v} value={r.v}>
                {r.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label={L('Müzik', 'Music')} help={L('Otomatik: Unreal’a aktarılmış müziklerden (SC_Music) en uzunu', 'Automatic: the longest music imported into Unreal (SC_Music)')}>
          <div className="row" style={{ gap: 6 }}>
            <select className="gd-in" value={music} onChange={(e) => set({ trailerMusic: e.target.value })}>
              <option value="">{L('Otomatik', 'Automatic')}</option>
              <option value="none">{L('Sessiz', 'Silent')}</option>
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
              title={L('Unreal projesindeki sesleri listeler', 'Lists the sounds in the Unreal project')}
              onClick={async () => {
                const r = await window.forge.release.trailerSounds(project)
                setSounds(r)
                if (!r.length) toast(L('Unreal’da aktarılmış ses yok', 'No sounds imported in Unreal'), 'info')
              }}
            >
              {L('Listele', 'List')}
            </AsyncButton>
          </div>
        </Field>
      </div>
      {busy && progress && <p className="small">{progress}</p>}
      {result && (
        <div className="pack-result">
          <div className="small">
            <code>{result.sequence}</code> — {L(`${result.shots.length} çekim, ${result.duration} sn, ${result.fps} fps`, `${result.shots.length} shots, ${result.duration} s, ${result.fps} fps`)}
            {result.music ? L(`, müzik: ${result.music.split('/').pop()}`, `, music: ${result.music.split('/').pop()}`) : L(', sessiz', ', silent')}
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
                  {L('Klasörü aç', 'Open folder')}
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
