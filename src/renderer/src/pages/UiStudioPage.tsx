// SPDX-License-Identifier: AGPL-3.0-only
// Arayüz Stüdyosu: oyun arayüzünün teması (renkler, düğme ve panel biçimi, yazı, üzerine gelme / basma hareketi) ve
// aynı tınıdan türeyen UI ses seti (üzerine gelme, seçim kayması, tıklama, onay, geri, hata, anahtarlar, kaydırıcı,
// sekme, panel açılış / kapanış). Canlı oyun menüsü önizlemesinde fare ve klavyeyle denenir, Müzik Odası'ndan menü
// müziği çalar. Dosyalar ui/<ad>/ altına yazılır; Unreal'a 9 dilimli dokular, UI sesleri ve Slate stilleri gider.
import { useCallback, useEffect, useRef, useState } from 'react'
import type { AiEngine } from '../../../shared/aiFill'
import {
  EVENT_HINT,
  EVENT_LABEL,
  EASE_LABEL,
  FOCUS_LABEL,
  FONT_LABEL,
  MAX_UI,
  PALETTE_KEYS,
  PALETTE_LABEL,
  PRESET_HINT,
  PRESET_LABEL,
  STYLE_LABEL,
  TIMBRE_LABEL,
  UI_EASES,
  UI_EVENTS,
  UI_FOCUS,
  UI_FONTS,
  UI_PARTS,
  UI_PRESETS,
  UI_RATE,
  UI_STYLES,
  UI_TIMBRES,
  buttonFill,
  buttonText,
  contrast,
  normalizeUiBank,
  normalizeUiTheme,
  presetTheme,
  randomUiTheme,
  rasterUi,
  renderUiSound,
  uiPad,
  type UiImage,
  type UiPart,
  type UiSoundOut,
  type UiTextureOut,
  type UiUeResult
} from '../../../shared/uiStudio'
import { fromRole, normalizeMusicBank, ROLE_GLYPH } from '../../../shared/music'
import { writeWav } from '../../../shared/audioDsp'
import { newId } from '../../../shared/design'
import { enPlural, L } from '../../../shared/i18n'
import type { UiDesign, UiEvent, UiMotion, UiPalette, UiShape, UiSoundSet, UiTheme } from '../../../shared/types'
import { useStore } from '../store'
import { Icon } from '../components/icons'
import { Modal, PageHead, confirmDialog } from '../components/overlay'
import { readEngine, saveEngine } from '../components/AiFill'
import { Knob } from '../components/sound/Controls'
import { computeMusic } from '../components/music/musicCompute'
import UiPreview, { type Skin } from '../components/uistudio/Preview'
import { MenuSceneStudio } from '../components/uistudio/MenuSceneStudio'
import '../sound.css'
import '../texture.css'
import '../uistudio.css'
import { engineOptions } from '../needs'

interface Draft {
  name: string
  theme: UiTheme
  id?: string
}
let lastDraft: Draft | null = null
const newSeed = () => Math.floor(Math.random() * 2 ** 30) + 1
const MUSIC_RATE_PREVIEW = 24000

function toCanvas(img: UiImage): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = img.w
  c.height = img.h
  c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(img.data), img.w, img.h), 0, 0)
  return c
}
function makeSkin(t: UiTheme): Skin {
  const imgs = Object.fromEntries(UI_PARTS.map((p) => [p, rasterUi(t, p, 2)])) as Record<UiPart, UiImage>
  const urls = Object.fromEntries(UI_PARTS.map((p) => [p, toCanvas(imgs[p]).toDataURL('image/png')])) as Record<UiPart, string>
  return { imgs, urls, pad: uiPad(t) }
}
async function pngOf(img: UiImage): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((res) => toCanvas(img).toBlob(res, 'image/png'))
  if (!blob) throw new Error(L('PNG oluşturulamadı', 'Could not make the PNG', '无法创建 PNG'))
  return new Uint8Array(await blob.arrayBuffer())
}

export default function UiStudioPage() {
  const { project, update, toast } = useStore()
  const bank = normalizeUiBank(project!.uiStudio)
  const musicBank = normalizeMusicBank(project!.musicRoom)
  const [d, setD] = useState<Draft>(() => lastDraft ?? { name: PRESET_LABEL('fantasy'), theme: presetTheme('fantasy', newSeed()) })
  useEffect(() => {
    lastDraft = d
  }, [d])
  const t = d.theme
  const [mode, setMode] = useState<'theme' | 'scene'>(() => (localStorage.getItem('forge.ui.mode') === 'scene' ? 'scene' : 'theme'))
  useEffect(() => localStorage.setItem('forge.ui.mode', mode), [mode])
  const setTheme = (fn: (x: UiTheme) => unknown) => setD((x) => ({ ...x, theme: normalizeUiTheme({ ...(fn(x.theme) as object), preset: 'custom' }) }))
  const setPalette = (k: keyof UiPalette, v: string) => setTheme((x) => ({ ...x, palette: { ...x.palette, [k]: v } }))
  const setShape = (patch: Partial<UiShape>) => setTheme((x) => ({ ...x, shape: { ...x.shape, ...patch } }))
  const setMotion = (patch: Partial<UiMotion>) => setTheme((x) => ({ ...x, motion: { ...x.motion, ...patch } }))
  const setSounds = (patch: Partial<UiSoundSet>) => setTheme((x) => ({ ...x, sounds: { ...x.sounds, ...patch } }))
  const setEvent = (e: UiEvent, patch: Partial<UiSoundSet['events'][UiEvent]>) =>
    setTheme((x) => ({ ...x, sounds: { ...x.sounds, events: { ...x.sounds.events, [e]: { ...x.sounds.events[e], ...patch } } } }))

  // ---- dokular (önizleme ve dışa aktarma aynı görüntüyü kullanır); sürüklerken kısa gecikmeyle
  const [skin, setSkin] = useState<Skin | null>(null)
  const look = JSON.stringify([t.palette, t.shape])
  useEffect(() => {
    const [palette, shape] = JSON.parse(look) as [UiPalette, UiShape]
    const h = setTimeout(() => setSkin(makeSkin(normalizeUiTheme({ palette, shape }))), 60)
    return () => clearTimeout(h)
  }, [look])

  // ---- sesler: her olay bir kez hesaplanır, ayar değişince yeniden
  const ac = useRef<AudioContext | null>(null)
  const uiGain = useRef<GainNode | null>(null)
  const musicGain = useRef<GainNode | null>(null)
  const cache = useRef(new Map<string, AudioBuffer>())
  const [uiVol, setUiVol] = useState(0.8)
  const [musicVol, setMusicVol] = useState(0.6)
  const ctx = useCallback((): AudioContext => {
    if (!ac.current) {
      const c = new AudioContext()
      uiGain.current = c.createGain()
      uiGain.current.connect(c.destination)
      musicGain.current = c.createGain()
      musicGain.current.connect(c.destination)
      ac.current = c
    }
    void ac.current.resume()
    return ac.current
  }, [])
  useEffect(() => {
    if (uiGain.current) uiGain.current.gain.value = uiVol
  }, [uiVol])
  useEffect(() => {
    if (musicGain.current && ac.current) musicGain.current.gain.setTargetAtTime(musicVol * 0.9, ac.current.currentTime, 0.05)
  }, [musicVol])
  const soundKey = JSON.stringify(t.sounds)
  useEffect(() => {
    cache.current.clear()
  }, [soundKey])
  const play = useCallback(
    (e: UiEvent, pitch = 0) => {
      const set = JSON.parse(soundKey) as UiSoundSet
      if (!set.events[e].on) return
      const c = ctx()
      uiGain.current!.gain.value = uiVol
      const key = `${e}|${pitch}`
      let buf = cache.current.get(key)
      if (!buf) {
        const x = renderUiSound(set, e, UI_RATE, { pitch })
        buf = c.createBuffer(1, Math.max(1, x.length), UI_RATE)
        buf.copyToChannel(new Float32Array(x), 0)
        cache.current.set(key, buf)
      }
      const src = c.createBufferSource()
      src.buffer = buf
      src.connect(uiGain.current!)
      src.start()
    },
    [soundKey, ctx, uiVol]
  )

  // ---- menü müziği (Müzik Odası bankasından ya da yeni bir menü parçası)
  const [musicSrc, setMusicSrc] = useState('')
  const [musicOn, setMusicOn] = useState(false)
  const [musicBusy, setMusicBusy] = useState(false)
  const musicNode = useRef<AudioBufferSourceNode | null>(null)
  const musicSeed = useRef(newSeed())
  const stopMusic = useCallback(() => {
    const n = musicNode.current
    musicNode.current = null
    if (n && ac.current) {
      musicGain.current!.gain.setTargetAtTime(0, ac.current.currentTime, 0.12)
      n.stop(ac.current.currentTime + 0.6)
    }
    setMusicOn(false)
  }, [])
  const startMusic = async (src: string) => {
    stopMusic()
    setMusicBusy(true)
    try {
      const cue = musicBank.find((c) => c.id === src)
      const params = cue ? cue.params : { ...fromRole('menu', musicSeed.current), bars: 8 }
      const r = await computeMusic(params, MUSIC_RATE_PREVIEW)
      const c = ctx()
      const buf = c.createBuffer(2, r.l.length, r.sampleRate)
      buf.copyToChannel(new Float32Array(r.l), 0)
      buf.copyToChannel(new Float32Array(r.r), 1)
      const n = c.createBufferSource()
      n.buffer = buf
      n.loop = r.loop
      n.connect(musicGain.current!)
      musicGain.current!.gain.cancelScheduledValues(c.currentTime)
      musicGain.current!.gain.setValueAtTime(0, c.currentTime)
      musicGain.current!.gain.setTargetAtTime(musicVol * 0.9, c.currentTime, 0.3)
      n.start()
      musicNode.current = n
      setMusicOn(true)
    } catch (e) {
      toast((e as Error).message, 'error')
    } finally {
      setMusicBusy(false)
    }
  }
  // Çıkış penceresinde müzik alçalır
  const onScreen = useCallback(
    (s: string) => {
      if (musicGain.current && ac.current) musicGain.current.gain.setTargetAtTime((s === 'quit' ? 0.45 : 1) * musicVol * 0.9, ac.current.currentTime, 0.15)
    },
    [musicVol]
  )
  useEffect(
    () => () => {
      musicNode.current?.stop()
      musicNode.current = null
      void ac.current?.close()
      ac.current = null
    },
    []
  )

  // ---- banka
  const setBank = (fn: (b: UiDesign[]) => UiDesign[]) => update((pr) => ({ ...pr, uiStudio: fn(normalizeUiBank(pr.uiStudio)) }))
  const save = (asNew: boolean) => {
    const id = !asNew && d.id && bank.some((b) => b.id === d.id) ? d.id : newId('ui')
    if (id !== d.id && bank.length >= MAX_UI) return toast(L(`Bankada en fazla ${MAX_UI} tema`, `At most ${MAX_UI} themes in the bank`, `主题库中最多可保存 ${MAX_UI} 个主题`), 'info')
    const item: UiDesign = { id, name: d.name.trim() || L('Arayüz', 'Interface', '界面'), theme: t, at: Date.now() }
    setBank((b) => (b.some((x) => x.id === id) ? b.map((x) => (x.id === id ? item : x)) : [item, ...b]))
    setD((x) => ({ ...x, id }))
    toast(L(`"${item.name}" bankaya kaydedildi`, `"${item.name}" saved to the bank`, `“${item.name}”已保存到主题库`), 'ok')
  }

  // ---- dışa aktarma
  const [written, setWritten] = useState<{ folder: string; key: string } | null>(null)
  const [work, setWork] = useState<'' | 'files' | 'ue'>('')
  const [ueResult, setUeResult] = useState<UiUeResult | null>(null)
  const name = d.name.trim() || L('Arayüz', 'Interface', '界面')
  const exportKey = JSON.stringify([name, t])
  const writeFiles = async (): Promise<string> => {
    const textures: UiTextureOut[] = []
    for (const part of UI_PARTS) {
      const img = rasterUi(t, part, 2)
      textures.push({ part, png: await pngOf(img), size: img.size, nine: img.nine, padding: img.padding, scale: 2 })
    }
    const sounds: UiSoundOut[] = UI_EVENTS.filter((e) => t.sounds.events[e].on).map((e) => ({ event: e, wav: writeWav({ sampleRate: UI_RATE, channels: [renderUiSound(t.sounds, e)] }) }))
    const r = await window.forge.uiStudio.save(name, t, textures, sounds)
    setWritten({ folder: r.folder, key: exportKey })
    return r.folder
  }
  const exportFiles = async () => {
    setWork('files')
    try {
      const folder = await writeFiles()
      toast(
        L(
          `Yazıldı: ui/${folder.split(/[\\/]/).pop()} (dokular, sesler, tema bilgisi)`,
          `Written: ui/${folder.split(/[\\/]/).pop()} (textures, sounds, theme info)`,
          `已写入：ui/${folder.split(/[\\/]/).pop()}（纹理、声音、主题信息）`
        ),
        'ok'
      )
    } catch (e) {
      toast((e as Error).message, 'error')
    } finally {
      setWork('')
    }
  }
  const sendUe = async () => {
    setWork('ue')
    setUeResult(null)
    try {
      if (!written || written.key !== exportKey) await writeFiles()
      const r = await window.forge.uiStudio.ue(name)
      setUeResult(r)
      toast(
        r.warnings.length ? L('Unreal’a aktarıldı (uyarılarla)', 'Imported into Unreal (with warnings)', '已导入 Unreal（有警告）') : L('Unreal’a aktarıldı', 'Imported into Unreal', '已导入 Unreal'),
        r.warnings.length ? 'info' : 'ok'
      )
    } catch (e) {
      toast((e as Error).message, 'error')
    } finally {
      setWork('')
    }
  }

  const [aiOpen, setAiOpen] = useState(false)
  const textContrast = contrast(t.palette.panel, t.palette.text)
  const btnContrast = contrast(buttonFill(t), buttonText(t))

  return (
    <div className="page texlab uistudio">
      <PageHead
        icon={<Icon name="uistudio" size={22} />}
        title={L('Arayüz Stüdyosu', 'UI Studio', '界面')}
        lead={L(
          'Oyun arayüzünün görünüşü, hareketi ve sesleri: tek tema, canlı menüde',
          'How your game UI looks, moves and sounds: one theme, in a live menu',
          '一套主题统一游戏 UI 的外观、动效与音效，并可在实时菜单中直接体验。'
        )}
        info={L(
          'Düğme, panel, kaydırıcı ve onay kutusu dokuları burada çizilir; önizleme Unreal’a gidenin aynısını gösterir. Bütün UI sesleri aynı tınıdan türetilir, böylece set birlikte tutarlı duyulur. Önizlemeye tıklayıp ok tuşları, Enter ve Esc ile de gezebilirsiniz. Dosyalar proje klasöründe ui/<ad>/ altına yazılır.',
          'Button, panel, slider and check box textures are drawn here; the preview shows exactly what goes to Unreal. Every UI sound comes from the same timbre, so the set sounds consistent. Click the preview and use the arrow keys, Enter and Esc too. Files are written under ui/<name>/ in the project folder.',
          '按钮、面板、滑块和复选框纹理都在这里绘制，预览效果与发送到 Unreal 的内容完全一致。所有 UI 音效都源自同一音色，因此整组听感统一。点击预览后，还可以用方向键、Enter 和 Esc 操作。文件会写入项目文件夹下的 ui/<name>/ 中。'
        )}
      />
      <div className={`tx ${mode === 'scene' ? 'scene-mode' : ''}`}>
        <aside className="fx-side tx-side">
          <h4>{L('Hazır temalar', 'Starter themes', '预设主题')}</h4>
          <div className="us-presets">
            {UI_PRESETS.map((p) => {
              const th = presetTheme(p)
              return (
                <button key={p} className={`us-preset ${t.preset === p ? 'on' : ''}`} title={PRESET_HINT(p)} onClick={() => setD({ name: PRESET_LABEL(p), theme: presetTheme(p, newSeed()) })}>
                  <span className="us-sw" style={{ background: th.palette.bg }}>
                    <i style={{ background: th.palette.panel }} />
                    <i style={{ background: th.palette.accent, borderRadius: Math.min(8, th.shape.radius) }} />
                  </span>
                  {PRESET_LABEL(p)}
                </button>
              )
            })}
          </div>
          <div className="fx-two">
            <button className="fx-kind" onClick={() => setD({ name: L('Rastgele tema', 'Random theme', '随机主题'), theme: randomUiTheme(newSeed()) })}>
              <span>🎲</span>
              {L('Rastgele', 'Random', '随机')}
            </button>
            <button
              className="fx-kind"
              title={L('Aynı tını, sesin küçük ayrıntıları yeniden', 'Same timbre, new small details in the sounds', '保持音色，重新生成音效细节')}
              onClick={() => setSounds({ seed: newSeed() })}
            >
              <span>🔔</span>
              {L('Yeni ses varyasyonu', 'New sound variation', '新的音效变体')}
            </button>
          </div>
          <button className="btn ai-fill-btn fx-ai" onClick={() => setAiOpen(true)}>
            <Icon name="wand" size={14} /> {L('Yapay zekâya tarif et', 'Describe it to AI', '向 AI 描述')}
          </button>
          <h4 className="us-bank-h">
            {L('Tema bankası', 'Theme bank', '主题库')} <span>{bank.length}</span>
          </h4>
          {!bank.length && (
            <p className="fx-tip">
              {L(
                'Beğendiğiniz temayı "Bankaya kaydet" ile saklayın; ayarlar proje dosyasında kalır.',
                'Keep a theme you like with "Save to bank"; the settings stay in the project file.',
                '用“保存到主题库”留住你喜欢的主题；设置会保存在项目文件中。'
              )}
            </p>
          )}
          <div className="fx-list">
            {bank.map((b) => (
              <div key={b.id} className={`fx-item ${d.id === b.id ? 'on' : ''}`}>
                <button className="fx-item-name" onClick={() => setD({ name: b.name, theme: b.theme, id: b.id })}>
                  <b>
                    <span className="us-dot" style={{ background: b.theme.palette.accent }} /> {b.name}
                  </b>
                  <small>
                    {STYLE_LABEL(b.theme.shape.style)} · {TIMBRE_LABEL(b.theme.sounds.timbre)}
                  </small>
                </button>
                <button
                  className="lm-x"
                  title={L('Sil', 'Delete', '删除')}
                  onClick={async () => {
                    if (
                      await confirmDialog({
                        title: L(`"${b.name}" silinsin mi?`, `Delete "${b.name}"?`, `删除“${b.name}”？`),
                        message: L('Yazılmış dosyalar ve Unreal’daki asset’ler kalır.', 'Files already written and assets in Unreal stay.', '已写入的文件和 Unreal 中的资产会保留。'),
                        danger: true,
                        ok: L('Sil', 'Delete', '删除')
                      })
                    )
                      setBank((x) => x.filter((y) => y.id !== b.id))
                  }}
                >
                  <Icon name="x" size={11} />
                </button>
              </div>
            ))}
          </div>
        </aside>

        <section className="fx-main">
          <div className="seg us-mode">
            <button className={mode === 'theme' ? 'on' : ''} onClick={() => setMode('theme')}>
              {L('Tema', 'Theme', '主题')}
            </button>
            <button className={mode === 'scene' ? 'on' : ''} onClick={() => setMode('scene')}>
              {L('Sahneli menü', 'Scene menu', '场景菜单')}
            </button>
          </div>
          {mode === 'scene' ? (
            skin ? (
              <MenuSceneStudio theme={t} skin={skin} play={play} title={project!.bible?.projectName || project!.name || name} />
            ) : (
              <div className="uip uip-wait">
                <span className="spinner" />
              </div>
            )
          ) : (
            <>
              <div className="fx-hero">
                <span className="us-glyph" style={{ background: t.palette.bg, color: t.palette.accent, borderColor: t.palette.accent }}>
                  Aa
                </span>
                <div className="fx-title">
                  <input value={d.name} onChange={(e) => setD((x) => ({ ...x, name: e.target.value }))} />
                  <small>
                    {PRESET_LABEL(t.preset)} · {STYLE_LABEL(t.shape.style)} · {FONT_LABEL(t.font)} · {TIMBRE_LABEL(t.sounds.timbre)}
                  </small>
                </div>
                <span className="grow" />
                {d.id && bank.some((b) => b.id === d.id) ? (
                  <>
                    <button className="btn ghost" onClick={() => save(true)}>
                      {L('Kopya kaydet', 'Save a copy', '保存副本')}
                    </button>
                    <button className="btn" onClick={() => save(false)}>
                      <Icon name="check" size={14} /> {L('Kaydet', 'Save', '保存')}
                    </button>
                  </>
                ) : (
                  <button className="btn" onClick={() => save(true)}>
                    <Icon name="plus" size={14} /> {L('Bankaya kaydet', 'Save to bank', '保存到主题库')}
                  </button>
                )}
              </div>

              <div className="us-stage">
                <div className="mu-transport">
                  <b className="us-stage-h">{L('Canlı önizleme', 'Live preview', '实时预览')}</b>
                  <span className="grow" />
                  <label className="lm-inline">
                    {L('Menü müziği', 'Menu music', '菜单音乐')}
                    <select
                      value={musicSrc}
                      onChange={(e) => {
                        setMusicSrc(e.target.value)
                        if (musicOn) void startMusic(e.target.value)
                      }}
                    >
                      <option value="">{L('Yeni menü müziği', 'A new menu cue', '新的菜单音乐')}</option>
                      {musicBank.map((c) => (
                        <option key={c.id} value={c.id}>
                          {ROLE_GLYPH[c.params.role]} {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    className={`tp-play ${musicOn ? 'on' : ''}`}
                    disabled={musicBusy}
                    title={L('Menü müziğini çal / durdur', 'Play / stop the menu music', '播放 / 停止菜单音乐')}
                    onClick={() => (musicOn ? stopMusic() : void startMusic(musicSrc))}
                  >
                    {musicBusy ? <span className="spinner" /> : <Icon name={musicOn ? 'pause' : 'play'} size={15} />}
                  </button>
                </div>
                {skin ? (
                  <UiPreview
                    theme={t}
                    skin={skin}
                    title={project!.bible?.projectName || project!.name || name}
                    play={play}
                    musicVol={musicVol}
                    uiVol={uiVol}
                    setMusicVol={setMusicVol}
                    setUiVol={setUiVol}
                    onScreen={onScreen}
                  />
                ) : (
                  <div className="uip uip-wait">
                    <span className="spinner" />
                  </div>
                )}
              </div>

              <div className="fx-params us-sounds">
                <div className="fx-group">
                  <h5>{L('UI ses seti', 'UI sound set', 'UI 音效集')}</h5>
                  <div className="seg us-timbres">
                    {UI_TIMBRES.map((x) => (
                      <button key={x} className={t.sounds.timbre === x ? 'on' : ''} onClick={() => setSounds({ timbre: x })}>
                        {TIMBRE_LABEL(x)}
                      </button>
                    ))}
                  </div>
                  <div className="fx-knobs">
                    <div className="fx-k">
                      <Knob
                        label={L('Perde', 'Pitch', '音高')}
                        value={t.sounds.root}
                        min={-12}
                        max={12}
                        def={0}
                        step={1}
                        size={36}
                        fmt={(v) => `${v > 0 ? '+' : ''}${Math.round(v)}`}
                        onChange={(v) => setSounds({ root: Math.round(v) })}
                      />
                      <small>
                        {t.sounds.root > 0 ? '+' : ''}
                        {t.sounds.root}
                      </small>
                    </div>
                    <div className="fx-k">
                      <Knob
                        label={L('Parlaklık', 'Brightness', '亮度')}
                        value={t.sounds.bright}
                        min={0}
                        max={1}
                        def={0.5}
                        step={0.01}
                        size={36}
                        fmt={(v) => v.toFixed(2)}
                        onChange={(v) => setSounds({ bright: v })}
                      />
                      <small>{Math.round(t.sounds.bright * 100)}%</small>
                    </div>
                    <div className="fx-k">
                      <Knob
                        label={L('Uzunluk', 'Length', '音长')}
                        value={t.sounds.length}
                        min={0.5}
                        max={2}
                        def={1}
                        step={0.01}
                        size={36}
                        fmt={(v) => `×${v.toFixed(2)}`}
                        onChange={(v) => setSounds({ length: v })}
                      />
                      <small>×{t.sounds.length.toFixed(2)}</small>
                    </div>
                    <div className="fx-k">
                      <Knob
                        label={L('Oda', 'Room', '空间感')}
                        value={t.sounds.space}
                        min={0}
                        max={1}
                        def={0.3}
                        step={0.01}
                        size={36}
                        fmt={(v) => v.toFixed(2)}
                        onChange={(v) => setSounds({ space: v })}
                      />
                      <small>{Math.round(t.sounds.space * 100)}%</small>
                    </div>
                    <div className="fx-k">
                      <Knob
                        label={L('Ses', 'Volume', '音量')}
                        value={t.sounds.volume}
                        min={0}
                        max={1}
                        def={0.8}
                        step={0.01}
                        size={36}
                        fmt={(v) => v.toFixed(2)}
                        onChange={(v) => setSounds({ volume: v })}
                      />
                      <small>{Math.round(t.sounds.volume * 100)}%</small>
                    </div>
                  </div>
                </div>
                <div className="us-events">
                  {[0, 1].map((k) => (
                    <div key={`h${k}`} className={`us-ev us-ev-h ${k ? 'second' : ''}`}>
                      <span />
                      <span>{L('Olay', 'Event', '事件')}</span>
                      <span>{L('Açık', 'On', '启用')}</span>
                      <span>{L('Seviye', 'Level', '音量')}</span>
                      <span>{L('Perde', 'Pitch', '音高')}</span>
                    </div>
                  ))}
                  {UI_EVENTS.map((e) => {
                    const x = t.sounds.events[e]
                    return (
                      <div key={e} className={`us-ev ${x.on ? '' : 'off'}`} title={EVENT_HINT(e)}>
                        <button className="us-ev-play" disabled={!x.on} onClick={() => play(e)} title={L('Dinle', 'Listen', '试听')}>
                          <Icon name="play" size={11} />
                        </button>
                        <b>{EVENT_LABEL(e)}</b>
                        <input type="checkbox" checked={x.on} title={L('Bu olayın sesi', 'A sound for this event', '此事件的音效')} onChange={(ev) => setEvent(e, { on: ev.target.checked })} />
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={x.gain}
                          disabled={!x.on}
                          title={L('Seviye', 'Level', '音量')}
                          onChange={(ev) => setEvent(e, { gain: Number(ev.target.value) })}
                        />
                        <input
                          type="range"
                          min={-12}
                          max={12}
                          step={1}
                          value={x.pitch}
                          disabled={!x.on}
                          title={L('Perde (yarım ton)', 'Pitch (semitones)', '音高（半音）')}
                          onChange={(ev) => setEvent(e, { pitch: Number(ev.target.value) })}
                        />
                      </div>
                    )
                  })}
                </div>
              </div>

              <div className="fx-foot">
                <span className="grow" />
                {written && (
                  <button className="btn ghost" onClick={() => void window.forge.texture.show(written.folder).catch((e: Error) => toast(e.message, 'error'))}>
                    <Icon name="folder" size={14} /> {L('Klasörde göster', 'Show in folder', '在文件夹中显示')}
                  </button>
                )}
                <button
                  className="btn"
                  disabled={!!work}
                  onClick={() => void exportFiles()}
                  title={L(
                    'Dokular (PNG, 9 dilimli), sesler (WAV) ve tema bilgisi (JSON): her oyun motoru için',
                    'Textures (9-slice PNG), sounds (WAV) and theme info (JSON): for any engine',
                    '纹理（九宫格 PNG）、音效（WAV）和主题信息（JSON）：适用于任何引擎'
                  )}
                >
                  {work === 'files' ? <span className="spinner" /> : <Icon name="download" size={14} />} {L('Dosyaları yaz', 'Write files', '写入文件')}
                </button>
                <button
                  className="btn primary"
                  disabled={!!work}
                  onClick={() => void sendUe()}
                  title={L(
                    'Açık Unreal editörüne: UI dokuları ve fırçaları, UI sesleri, düğme ve onay kutusu stilleri',
                    'Into the open Unreal editor: UI textures and brushes, UI sounds, button and check box styles',
                    '发送到已打开的 Unreal 编辑器：UI 纹理和笔刷、UI 音效、按钮和复选框样式'
                  )}
                >
                  {work === 'ue' ? <span className="spinner" /> : <Icon name="send" size={14} />} {L('Unreal’a gönder', 'Send to Unreal', '发送到 Unreal')}
                </button>
              </div>
              {ueResult && (
                <div className="vx-ue">
                  <b>
                    <Icon name="check" size={13} />{' '}
                    {ueResult.styles.length
                      ? ueResult.styles.map((s) => s.split('/').pop()?.split('.')[0]).join(' · ')
                      : L(`${ueResult.assets.length} asset`, `${ueResult.assets.length} ${enPlural(ueResult.assets.length, 'asset')}`, `${ueResult.assets.length} 项资产`)}
                  </b>
                  {ueResult.notes.map((n, i) => (
                    <small key={`n${i}`}>✓ {n}</small>
                  ))}
                  {ueResult.warnings.map((n, i) => (
                    <small key={`w${i}`} className="warn">
                      ! {n}
                    </small>
                  ))}
                </div>
              )}
            </>
          )}
        </section>

        <aside className="fx-bank us-side">
          <h4>{L('Renkler', 'Colors', '颜色')}</h4>
          <div className="us-colors">
            {PALETTE_KEYS.map((k) => (
              <label key={k} className="us-color">
                <input type="color" value={t.palette[k]} onChange={(e) => setPalette(k, e.target.value)} />
                <span>{PALETTE_LABEL(k)}</span>
                <code>{t.palette[k]}</code>
              </label>
            ))}
          </div>
          <p className={`us-contrast ${textContrast < 4.5 || btnContrast < 3 ? 'warn' : ''}`}>
            {L('Okunurluk', 'Readability', '可读性')}: {L('panel yazısı', 'panel text', '面板文本')} {textContrast.toFixed(1)}:1 · {L('düğme', 'button', '按钮')} {btnContrast.toFixed(1)}:1
            {(textContrast < 4.5 || btnContrast < 3) && <> · {L('düşük', 'low', '偏低')}</>}
          </p>

          <h4>{L('Biçim', 'Shape', '形状')}</h4>
          <div className="seg us-styles">
            {UI_STYLES.map((s) => (
              <button key={s} className={t.shape.style === s ? 'on' : ''} onClick={() => setShape({ style: s })}>
                {STYLE_LABEL(s)}
              </button>
            ))}
          </div>
          <div className="fx-knobs us-knobs">
            <div className="fx-k">
              <Knob
                label={L('Köşe', 'Corner', '圆角')}
                value={t.shape.radius}
                min={0}
                max={32}
                def={8}
                step={1}
                size={34}
                fmt={(v) => `${Math.round(v)} px`}
                onChange={(v) => setShape({ radius: Math.round(v) })}
              />
              <small>{t.shape.radius} px</small>
            </div>
            <div className="fx-k">
              <Knob
                label={L('Kenarlık', 'Border', '边框')}
                value={t.shape.border}
                min={0}
                max={6}
                def={1}
                step={1}
                size={34}
                fmt={(v) => `${Math.round(v)} px`}
                onChange={(v) => setShape({ border: Math.round(v) })}
              />
              <small>{t.shape.border} px</small>
            </div>
            <div className="fx-k">
              <Knob label={L('Kabartma', 'Bevel', '斜面')} value={t.shape.bevel} min={0} max={1} def={0.3} step={0.01} size={34} fmt={(v) => v.toFixed(2)} onChange={(v) => setShape({ bevel: v })} />
              <small>{Math.round(t.shape.bevel * 100)}%</small>
            </div>
            <div className="fx-k">
              <Knob label={L('Parıltı', 'Glow', '发光')} value={t.shape.glow} min={0} max={1} def={0} step={0.01} size={34} fmt={(v) => v.toFixed(2)} onChange={(v) => setShape({ glow: v })} />
              <small>{Math.round(t.shape.glow * 100)}%</small>
            </div>
            <div className="fx-k">
              <Knob label={L('Gölge', 'Shadow', '阴影')} value={t.shape.shadow} min={0} max={1} def={0.3} step={0.01} size={34} fmt={(v) => v.toFixed(2)} onChange={(v) => setShape({ shadow: v })} />
              <small>{Math.round(t.shape.shadow * 100)}%</small>
            </div>
          </div>
          <label className="lm-inline us-row">
            {L('Yazı tipi', 'Font', '字体')}
            <select value={t.font} onChange={(e) => setTheme((x) => ({ ...x, font: e.target.value }))}>
              {UI_FONTS.map((f) => (
                <option key={f} value={f}>
                  {FONT_LABEL(f)}
                </option>
              ))}
            </select>
          </label>

          <h4>{L('Hareket ve his', 'Motion and feel', '动效与手感')}</h4>
          <div className="seg us-styles">
            {UI_EASES.map((x) => (
              <button key={x} className={t.motion.ease === x ? 'on' : ''} onClick={() => setMotion({ ease: x })}>
                {EASE_LABEL(x)}
              </button>
            ))}
          </div>
          <div className="fx-knobs us-knobs">
            <div className="fx-k">
              <Knob
                label={L('Süre', 'Duration', '时长')}
                value={t.motion.duration}
                min={40}
                max={500}
                def={150}
                step={1}
                size={34}
                fmt={(v) => `${Math.round(v)} ms`}
                onChange={(v) => setMotion({ duration: Math.round(v) })}
              />
              <small>{t.motion.duration} ms</small>
            </div>
            <div className="fx-k" title={L('Üzerine gelince büyüme', 'Grows when hovered', '悬停时放大')}>
              <Knob
                label={L('Büyüme', 'Grow', '放大')}
                value={t.motion.hoverScale}
                min={1}
                max={1.15}
                def={1.03}
                step={0.01}
                size={34}
                fmt={(v) => `×${v.toFixed(2)}`}
                onChange={(v) => setMotion({ hoverScale: v })}
              />
              <small>×{t.motion.hoverScale.toFixed(2)}</small>
            </div>
            <div className="fx-k" title={L('Üzerine gelince yükselme', 'Lifts when hovered', '悬停时上浮')}>
              <Knob
                label={L('Yükselme', 'Lift', '上浮')}
                value={t.motion.hoverLift}
                min={0}
                max={8}
                def={1}
                step={1}
                size={34}
                fmt={(v) => `${Math.round(v)} px`}
                onChange={(v) => setMotion({ hoverLift: Math.round(v) })}
              />
              <small>{t.motion.hoverLift} px</small>
            </div>
            <div className="fx-k" title={L('Basınca küçülme', 'Shrinks when pressed', '按下时缩小')}>
              <Knob
                label={L('Basma', 'Press', '按下')}
                value={t.motion.pressScale}
                min={0.85}
                max={1}
                def={0.97}
                step={0.01}
                size={34}
                fmt={(v) => `×${v.toFixed(2)}`}
                onChange={(v) => setMotion({ pressScale: v })}
              />
              <small>×{t.motion.pressScale.toFixed(2)}</small>
            </div>
            <div className="fx-k" title={L('Basınca içeri gömülme', 'Sinks when pressed', '按下时下沉')}>
              <Knob
                label={L('Gömülme', 'Sink', '下沉')}
                value={t.motion.pressDepth}
                min={0}
                max={6}
                def={2}
                step={1}
                size={34}
                fmt={(v) => `${Math.round(v)} px`}
                onChange={(v) => setMotion({ pressDepth: Math.round(v) })}
              />
              <small>{t.motion.pressDepth} px</small>
            </div>
          </div>
          <label className="lm-inline us-row">
            {L('Seçim işareti', 'Focus mark', '焦点标记')}
            <select value={t.motion.focus} onChange={(e) => setMotion({ focus: e.target.value as UiMotion['focus'] })}>
              {UI_FOCUS.map((f) => (
                <option key={f} value={f}>
                  {FOCUS_LABEL(f)}
                </option>
              ))}
            </select>
          </label>
          <label className="lm-check">
            <input type="checkbox" checked={t.motion.ripple} onChange={(e) => setMotion({ ripple: e.target.checked })} />
            {L('Basınca dalga efekti', 'Ripple when pressed', '按下时产生波纹')}
          </label>
        </aside>
      </div>
      <UiAiDialog open={aiOpen} onClose={() => setAiOpen(false)} base={t} onResult={(x) => setD({ name: x.name, theme: x.theme })} />
    </div>
  )
}

// ---------------------------------------------------------------------------

const AI_EXAMPLES = [
  L('Karanlık fantastik RPG, eski altın ve parşömen', 'Dark fantasy RPG, old gold and parchment', '黑暗奇幻 RPG，复古金与羊皮纸'),
  L('Uzay istasyonu, soğuk mavi hologramlar', 'Space station, cold blue holograms', '空间站，冷蓝色全息影像'),
  L('Sevimli çiftlik oyunu, yumuşak ve neşeli', 'A cute farming game, soft and cheerful', '可爱的农场游戏，柔和又欢快'),
  L('Psikolojik korku, sessiz ve boğuk', 'Psychological horror, quiet and muffled', '心理恐怖，安静而沉闷'),
  L('80’ler arcade, neon ve 8-bit', '80s arcade, neon and 8-bit', '80 年代街机，霓虹与 8 位')
]

function UiAiDialog(props: { open: boolean; onClose: () => void; base: UiTheme; onResult: (r: { name: string; theme: UiTheme }) => void }) {
  const { project, toast } = useStore()
  const [text, setText] = useState('')
  const [useBase, setUseBase] = useState(false)
  const [engine, setEngine] = useState<AiEngine>(readEngine)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  useEffect(() => {
    if (props.open) {
      setError('')
      setNote('')
    }
  }, [props.open])
  const go = async () => {
    setBusy(true)
    setError('')
    setNote('')
    try {
      const r = await window.forge.uiStudio.ai({ project: project!, engine, prompt: text, base: useBase ? props.base : undefined })
      props.onResult(r)
      setNote(r.note)
      if (r.usd) toast(`$${r.usd.toFixed(3)}`, 'info')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      open={props.open}
      onClose={props.onClose}
      title={L('Yapay zekâya tarif et', 'Describe it to AI', '向 AI 描述')}
      sub={L(
        'Oyunun arayüzünü anlatın; Claude renkleri, biçimi, yazıyı, hareketi ve ses tınısını seçer.',
        'Describe your game’s interface; Claude picks the colors, shape, font, motion and sound timbre.',
        '描述你的游戏界面，Claude 会挑选配色、形状、字体、动效和音色。'
      )}
      icon={<Icon name="wand" size={18} />}
      size="md"
      footer={
        <>
          <label className="ai-engine" title={L('Yapay zekâ motoru', 'AI engine', 'AI 引擎')}>
            <Icon name="bolt" size={13} />
            <select
              value={engine}
              onChange={(e) => {
                setEngine(e.target.value as AiEngine)
                saveEngine(e.target.value as AiEngine)
              }}
            >
              {engineOptions().map((e) => (
                <option key={e.value} value={e.value}>
                  {e.label}
                </option>
              ))}
            </select>
          </label>
          <span className="grow" />
          <button className="btn ghost" onClick={props.onClose}>
            {L('Kapat', 'Close', '关闭')}
          </button>
          <button className="btn primary" disabled={busy || !text.trim()} onClick={() => void go()}>
            {busy ? <span className="spinner" /> : <Icon name="wand" size={14} />} {note ? L('Yeniden dene', 'Try again', '重试') : L('Üret', 'Make it', '生成')}
          </button>
        </>
      }
    >
      <div className="gen">
        <textarea
          className="input"
          rows={3}
          autoFocus
          value={text}
          placeholder={L('Oyunun türü, havası, renkleri…', 'The genre, the mood, the colors…', '类型、氛围、配色……')}
          onChange={(e) => setText(e.target.value)}
        />
        <div className="chip-row">
          {AI_EXAMPLES.map((x) => (
            <button key={x} type="button" className="chip soft ai-example" onClick={() => setText(x)}>
              {x}
            </button>
          ))}
        </div>
        <label className="lm-check">
          <input type="checkbox" checked={useBase} onChange={(e) => setUseBase(e.target.checked)} />
          {L('Açık olan temayı temel al (istenen yönde değiştirilir)', 'Start from the open theme (changed as asked)', '以当前主题为基础（按要求修改）')}
        </label>
        {busy && (
          <div className="lm-ai-wait">
            <span className="spinner" /> {L('Tasarlanıyor…', 'Designing…', '正在设计……')}
          </div>
        )}
        {error && <div className="ai-error">{error}</div>}
        {note && <p className="ai-note">{note}</p>}
      </div>
    </Modal>
  )
}
