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
  { v: '1920x1080', label: L('1920×1080 (Steam önerisi)', '1920×1080 (Steam recommended)', '1920×1080（Steam 推荐）') },
  { v: '2560x1440', label: '2560×1440' },
  { v: '3840x2160', label: '3840×2160' },
  { v: '1280x720', label: L('1280×720 (hızlı deneme)', '1280×720 (quick test)', '1280×720（快速测试）') }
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
          ? L(`Fragman render edildi (${r.duration} sn)`, `Trailer rendered (${r.duration} s)`, `预告片已渲染（${r.duration} 秒）`)
          : L(
              `Fragman sekansı kuruldu: ${r.shots.length} çekim, ${r.duration} sn`,
              `Trailer sequence built: ${r.shots.length} shots, ${r.duration} s`,
              `已构建预告片序列：${r.shots.length} 个镜头，${r.duration} 秒`
            ),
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
        title={L('Fragman (Unreal Sequencer)', 'Trailer (Unreal Sequencer)', '预告片（Unreal Sequencer）')}
        sub={L('Açık seviyedeki kameralardan otomatik fragman.', 'An automatic trailer from the cameras in the open level.', '用已打开关卡中的相机自动生成预告片。')}
        info={
          <>
            {L(
              'Açık seviyedeki her kameradan bir çekim (yavaş ileri itme), kamera kesmeleri, siyahtan açılış / kapanış ve müzik. Seviyede kamera yoksa seviyenin sınırlarına göre otomatik çekimler kurulur. Kameralar sekansın içindedir; seviyeye aktör eklenmez. Render sırasında Unreal seviyeyi oyun görünümünde oynatır.',
              'One shot from every camera in the open level (slow push-in), camera cuts, fade from / to black and music. If the level has no cameras, shots are built automatically from the level bounds. The cameras live inside the sequence; no actors are added to the level. While rendering, Unreal plays the level in game view.',
              '已打开关卡中的每台相机各生成一个镜头（缓慢推近），并包含相机切换、从黑场淡入/淡出和音乐。如果关卡中没有相机，会根据关卡边界自动构建镜头。相机位于序列内部；不会向关卡添加 Actor。渲染时，Unreal 会以游戏视图播放关卡。'
            )}
          </>
        }
      >
        <div className="row" style={{ gap: 8 }}>
          {busy && (
            <button className="btn ghost" onClick={() => window.forge.release.cancelTrailer()}>
              {L('İptal', 'Cancel', '取消')}
            </button>
          )}
          <AsyncButton
            disabled={busy}
            className="ghost"
            title={L(
              'Level Sequence’i kurar; Sequencer’da açıp düzenleyebilirsiniz',
              'Builds the Level Sequence; you can open and edit it in Sequencer',
              '构建 Level Sequence；可在 Sequencer 中打开并编辑'
            )}
            onClick={() => run(false)}
          >
            {L('Sekansı kur', 'Build sequence', '构建序列')}
          </AsyncButton>
          <AsyncButton
            disabled={busy}
            className="primary"
            title={L('Sekansı kurar ve Movie Render Queue ile MP4’e render eder', 'Builds the sequence and renders it to MP4 with Movie Render Queue', '构建序列并用 Movie Render Queue 渲染为 MP4')}
            onClick={() => run(true)}
          >
            {busy ? L('Çalışıyor…', 'Working…', '正在处理…') : L('Kur ve MP4 render et', 'Build and render MP4', '构建并渲染 MP4')}
          </AsyncButton>
        </div>
      </CardHead>
      <div className="grid2">
        <Field
          label={L('Çekim süresi (sn)', 'Shot length (s)', '镜头时长（秒）')}
          help={L('Kamera başına; Steam fragmanı 2 dakikadan kısa olmalı', 'Per camera; a Steam trailer should be shorter than 2 minutes', '每台相机；Steam 预告片应短于 2 分钟')}
        >
          <NumberInput value={shot} step={0.5} onChange={(v) => set({ trailerShot: Math.max(1.5, Math.min(15, v || 4)) })} />
        </Field>
        <Field label={L('Kare hızı', 'Frame rate', '帧率')}>
          <select className="gd-in" value={fps} onChange={(e) => set({ trailerFps: Number(e.target.value) as 24 | 30 | 60 })}>
            <option value={24}>24</option>
            <option value={30}>30</option>
            <option value={60}>60</option>
          </select>
        </Field>
        <Field label={L('Çözünürlük', 'Resolution', '分辨率')}>
          <select className="gd-in" value={res} onChange={(e) => set({ trailerRes: e.target.value })}>
            {RES.map((r) => (
              <option key={r.v} value={r.v}>
                {r.label}
              </option>
            ))}
          </select>
        </Field>
        <Field
          label={L('Müzik', 'Music', '音乐')}
          help={L('Otomatik: Unreal’a aktarılmış müziklerden (SC_Music) en uzunu', 'Automatic: the longest music imported into Unreal (SC_Music)', '自动：使用导入到 Unreal 的最长音乐（SC_Music）')}
        >
          <div className="row" style={{ gap: 6 }}>
            <select className="gd-in" value={music} onChange={(e) => set({ trailerMusic: e.target.value })}>
              <option value="">{L('Otomatik', 'Automatic', '自动')}</option>
              <option value="none">{L('Sessiz', 'Silent', '无声')}</option>
              {music && music !== 'none' && !sounds?.some((s) => s.path === music) && <option value={music}>{music.split('/').pop()}</option>}
              {sounds?.map((s) => (
                <option key={s.path} value={s.path}>
                  {s.music ? '♪ ' : ''}
                  {s.name} ({Math.round(s.duration)} {L('sn)', 's)', '秒）')}
                </option>
              ))}
            </select>
            <AsyncButton
              className="ghost small"
              title={L('Unreal projesindeki sesleri listeler', 'Lists the sounds in the Unreal project', '列出 Unreal 项目中的声音')}
              onClick={async () => {
                const r = await window.forge.release.trailerSounds(project)
                setSounds(r)
                if (!r.length) toast(L('Unreal’da aktarılmış ses yok', 'No sounds imported in Unreal', 'Unreal 中没有导入的声音'), 'info')
              }}
            >
              {L('Listele', 'List', '列出')}
            </AsyncButton>
          </div>
        </Field>
      </div>
      {busy && progress && <p className="small">{progress}</p>}
      {result && (
        <div className="pack-result">
          <div className="small">
            <code>{result.sequence}</code> —{' '}
            {L(
              `${result.shots.length} çekim, ${result.duration} sn, ${result.fps} fps`,
              `${result.shots.length} shots, ${result.duration} s, ${result.fps} fps`,
              `${result.shots.length} 个镜头，${result.duration} 秒，${result.fps} fps`
            )}
            {result.music
              ? L(`, müzik: ${result.music.split('/').pop()}`, `, music: ${result.music.split('/').pop()}`, `，音乐：${result.music.split('/').pop()}`)
              : L(', sessiz', ', silent', '，无声')}
          </div>
          <ol className="small">
            {result.shots.map((s, i) => (
              <li key={i}>
                {s.label} — {s.start} {L('sn’den', 's', '秒起，时长')} {s.seconds} {L('sn', 's', '秒')}
              </li>
            ))}
          </ol>
          {result.video && (
            <>
              <video src={`${forgeUrl(result.video)}?t=${stamp}`} controls style={{ width: '100%', maxWidth: 720, borderRadius: 6 }} />
              <div className="row" style={{ gap: 8 }}>
                <button className="btn ghost small" onClick={() => window.forge.openPath(result.video!.replace(/[\\/][^\\/]+$/, ''))}>
                  {L('Klasörü aç', 'Open folder', '打开文件夹')}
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
