// SPDX-License-Identifier: AGPL-3.0-only
// Piksel Atölyesi yapay zekâ penceresi: tariften sprite ve animasyon. İki yol: Claude ızgarayı piksel piksel çizer
// (palet ve boyut kesin, animasyon kareleri tutarlı) ya da bir görsel modeli (OpenAI uyumlu / Meshy) kaynak görsel
// üretir ve uygulama onu seçilen tekniklerle (baskın renk, dithering, kontur, temizlik) piksel ızgarasına indirir.
import { useEffect, useMemo, useState } from 'react'
import type { AiEngine } from '../../../shared/aiFill'
import { enPlural, L } from '../../../shared/i18n'
import { MAX_FRAMES, PALETTES, decodeFrame, encodeFrame, newPixelDoc } from '../../../shared/pixel'
import { pixelizeImage, type DitherMode, type DownsampleMethod, type PixelizeOptions, type Rgba } from '../../../shared/pixelFx'
import { AI_MAX_CELLS, AI_MAX_FRAMES, AI_MAX_SIDE, SPRITE_ANIMS, SPRITE_DENSITIES, SPRITE_KINDS, SPRITE_VIEWS, type SpriteAnim, type SpriteKind, type SpriteView } from '../../../shared/pixelAi'
import type { PixelDoc } from '../../../shared/types'
import { forgeUrl, useStore } from '../store'
import { Icon } from '../components/icons'
import { Modal } from '../components/overlay'
import { readEngine, saveEngine } from '../components/AiFill'
import { MiniAnim, loadRgba } from './PixelTools'
import { engineOptions } from '../needs'

// ---------------------------------------------------------------------------
// Pikselleştirme teknikleri (yapay zekâ görseli ve içe aktarma ortak)

export interface Technique {
  method: DownsampleMethod
  dither: DitherMode
  strength: number
  knockout: boolean
  clean: boolean
  outline: boolean
}

const TECH_KEY = 'forge.px.tech'
export const DEFAULT_TECH: Technique = { method: 'mode', dither: 'none', strength: 50, knockout: true, clean: true, outline: false }

export function readTech(): Technique {
  try {
    return { ...DEFAULT_TECH, ...(JSON.parse(localStorage.getItem(TECH_KEY) ?? '{}') as Partial<Technique>) }
  } catch {
    return DEFAULT_TECH
  }
}
export function saveTech(t: Technique): void {
  localStorage.setItem(TECH_KEY, JSON.stringify(t))
}

export function techOptions(t: Technique, w: number, h: number, palette: string[] | undefined, colors: number): PixelizeOptions {
  return { w, h, method: t.method, knockout: t.knockout, palette, colors, dither: t.dither, ditherStrength: t.strength / 100, outline: t.outline, clean: t.clean }
}

export function TechniqueFields(props: { value: Technique; onChange: (t: Technique) => void }) {
  const t = props.value
  const set = (p: Partial<Technique>) => {
    const next = { ...t, ...p }
    saveTech(next)
    props.onChange(next)
  }
  return (
    <div className="px-tech">
      <label>
        <span>{L('Küçültme', 'Downsampling', '降采样')}</span>
        <select value={t.method} onChange={(e) => set({ method: e.target.value as DownsampleMethod })}>
          <option value="mode">{L('Baskın renk (yapay zekâ görselleri)', 'Dominant color (AI images)', '主色（AI 图像）')}</option>
          <option value="average">{L('Ortalama (yumuşak geçiş)', 'Average (soft blends)', '平均（柔和过渡）')}</option>
          <option value="nearest">{L('En yakın (büyütülmüş piksel sanatı)', 'Nearest (upscaled pixel art)', '最近邻（放大像素画）')}</option>
        </select>
      </label>
      <label>
        <span>{L('Dithering', 'Dithering', '抖动')}</span>
        <select value={t.dither} onChange={(e) => set({ dither: e.target.value as DitherMode })}>
          <option value="none">{L('Yok (düz renk alanları)', 'None (flat color areas)', '无（纯色区域）')}</option>
          <option value="ordered">{L('Düzenli · Bayer (8/16-bit deseni)', 'Ordered · Bayer (8/16-bit pattern)', '有序 · Bayer（8/16 位图案）')}</option>
          <option value="floyd">{L('Floyd–Steinberg (yumuşak)', 'Floyd–Steinberg (smooth)', 'Floyd–Steinberg（柔和）')}</option>
        </select>
      </label>
      {t.dither !== 'none' && (
        <label className="px-fps">
          {L('Güç', 'Strength', '强度')}
          <input type="range" min={10} max={100} value={t.strength} onChange={(e) => set({ strength: Number(e.target.value) })} />
          <b>{t.strength}</b>
        </label>
      )}
      <div className="px-tech-checks">
        <label className="lm-check" title={L('Kenara bağlı düz zemini saydam yapar', 'Makes the flat background touching the edges transparent', '将与边缘相接的平坦背景变为透明')}>
          <input type="checkbox" checked={t.knockout} onChange={(e) => set({ knockout: e.target.checked })} /> {L('Zemini sil', 'Remove background', '移除背景')}
        </label>
        <label className="lm-check" title={L('Etrafı tek renk olan tek pikselleri o renge çeker', 'Pulls single stray pixels into the color around them', '将孤立的单个像素并入周围颜色')}>
          <input type="checkbox" checked={t.clean} onChange={(e) => set({ clean: e.target.checked })} /> {L('Kırıntıları temizle', 'Clean stray pixels', '清除杂散像素')}
        </label>
        <label className="lm-check" title={L('Paletin en koyu rengiyle 1 piksel dış kontur', 'A 1-pixel outer outline in the darkest palette color', '用调色板中最暗的颜色绘制 1 像素外轮廓')}>
          <input type="checkbox" checked={t.outline} onChange={(e) => set({ outline: e.target.checked })} /> {L('Kontur ekle', 'Add outline', '添加轮廓')}
        </label>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------

const EXAMPLES = [
  L('Kırmızı pelerinli şövalye, kılıç ve kalkan', 'Knight with a red cape, sword and shield', '披红色斗篷、手持剑盾的骑士'),
  L('Zıplayan yeşil slime', 'Bouncy green slime', '弹跳的绿色史莱姆'),
  L('Altın süslemeli hazine sandığı', 'Treasure chest with gold trim', '带金色饰边的宝箱'),
  L('Çiçekli çimen döşemesi', 'Grass tile with small flowers', '带小花的草地瓦片'),
  L('Mavi iksir şişesi', 'Blue potion bottle', '蓝色药水瓶'),
  L('Turuncu ateş topu', 'Orange fireball', '橙色火球')
]

/** Animasyon türüne göre önerilen oynatma hızı */
const ANIM_FPS: Partial<Record<SpriteAnim, number>> = { idle: 6, walk: 10, run: 12, attack: 12, jump: 10, hurt: 10, death: 8, cast: 10 }

type Route = 'claude' | 'image'

interface Result {
  name: string
  frames: Uint8Array[]
  palette: string[]
  w: number
  h: number
  note: string
}

export function AiSpriteDialog(props: {
  open: boolean
  /** animate: mevcut kareyi temel alıp canlandırma ile açılır */
  start: 'new' | 'animate'
  onClose: () => void
  doc: PixelDoc | null
  frame: Uint8Array | null
  room: number
  onNew: (d: PixelDoc) => void
  onAdd: (frames: Uint8Array[], tag: string | null, replaceFirst: boolean) => void
}) {
  const { project, settings, toast } = useStore()
  const [prompt, setPrompt] = useState('')
  const [kind, setKind] = useState<SpriteKind>('character')
  const [view, setView] = useState<SpriteView>('side')
  const [density, setDensity] = useState('16bit')
  const [target, setTarget] = useState<'new' | 'doc'>('new')
  const [route, setRoute] = useState<Route>('claude')
  const [engine, setEngine] = useState<AiEngine>(readEngine)
  const [source, setSource] = useState('')
  const [palId, setPalId] = useState('endesga32')
  const [anim, setAnim] = useState<SpriteAnim>('none')
  const [count, setCount] = useState(4)
  const [motion, setMotion] = useState('')
  const [useBase, setUseBase] = useState(false)
  const [outline, setOutline] = useState(true)
  const [tech, setTech] = useState<Technique>(readTech)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [res, setRes] = useState<Result | null>(null)
  const [src, setSrc] = useState<{ file: string; rgba: Rgba; model: string } | null>(null)

  // Açılışta: canlandırma isteğinde mevcut belge, temel kare ve Claude yolu
  useEffect(() => {
    if (!props.open) return
    setError('')
    setRes(null)
    setSrc(null)
    if (props.start === 'animate' && props.doc) {
      setTarget('doc')
      setRoute('claude')
      setUseBase(true)
      setAnim((a) => (a === 'none' ? 'idle' : a))
      setCount((c) => c || 4)
    } else {
      setUseBase(false)
      setAnim('none')
    }
  }, [props.open, props.start, props.doc])

  const imageSources = useMemo(() => {
    const list = (settings?.llmProviders ?? []).filter((p) => !p.builtin && p.kind === 'openai').map((p) => ({ value: p.id, label: `${p.name} · gpt-image-1` }))
    if (settings?.hasKeys.meshy) list.push({ value: 'meshy', label: 'Meshy · Nano Banana 2' })
    return list
  }, [settings])
  useEffect(() => {
    if (imageSources.length && !imageSources.some((s) => s.value === source)) setSource(imageSources[0].value)
  }, [imageSources, source])

  const dens = SPRITE_DENSITIES.find((d) => d.id === density) ?? SPRITE_DENSITIES[1]
  const onDoc = target === 'doc' && !!props.doc
  const w = onDoc ? props.doc!.w : route === 'claude' ? Math.min(AI_MAX_SIDE, dens.size) : dens.size
  const h = onDoc ? props.doc!.h : w
  const presetPal = PALETTES.find((p) => p.id === palId)?.colors
  const palette = onDoc ? props.doc!.palette : palId === 'image' ? undefined : (presetPal ?? props.doc?.palette ?? PALETTES[2].colors)
  const animSpec = SPRITE_ANIMS.find((a) => a.id === anim) ?? SPRITE_ANIMS[0]
  const frames = route === 'claude' && anim !== 'none' ? Math.min(AI_MAX_FRAMES, Math.max(2, count)) : 1
  const cellsOk = w * h * frames <= AI_MAX_CELLS
  const tooBig = route === 'claude' && (w > AI_MAX_SIDE || h > AI_MAX_SIDE)
  const noRoom = onDoc && frames > props.room + (useBase ? 1 : 0)
  const canGo = !busy && (!!prompt.trim() || (useBase && onDoc)) && !tooBig && cellsOk && !noRoom && (route === 'claude' || !!imageSources.length)

  // Görsel yolunda teknik değişince kaynak görsel yeniden pikselleştirilir (yeni üretim gerekmez)
  useEffect(() => {
    if (!src) return
    const r = pixelizeImage(src.rgba, techOptions(tech, w, h, palette, dens.colors))
    setRes((old) => ({ name: old?.name || 'Sprite', frames: [r.data], palette: r.palette, w, h, note: old?.note ?? '' }))
  }, [src, tech, w, h, palette, dens.colors])

  const go = async () => {
    setBusy(true)
    setError('')
    try {
      if (route === 'claude') {
        const pal = palette ?? PALETTES[2].colors
        const r = await window.forge.pixel.sprite({
          project: project!,
          engine,
          prompt: prompt.trim(),
          w,
          h,
          palette: pal,
          kind,
          view,
          density,
          anim,
          frames,
          motion: motion.trim() || undefined,
          base: useBase && onDoc && props.frame ? encodeFrame(props.frame) : undefined,
          outline
        })
        setSrc(null)
        setRes({ name: r.name, frames: r.frames.map((f) => decodeFrame(f, w * h, pal.length)), palette: pal, w, h, note: r.note })
        if (r.usd) toast(`$${r.usd.toFixed(3)}`, 'info')
      } else {
        const r = await window.forge.pixel.image({ project: project!, source, prompt: prompt.trim(), kind, view, density, colors: dens.colors })
        const rgba = await loadRgba(r.files[0])
        setRes({ name: prompt.trim().slice(0, 40), frames: [], palette: palette ?? [], w, h, note: L(`Kaynak: ${r.model}`, `Source: ${r.model}`, `来源：${r.model}`) })
        setSrc({ file: r.files[0], rgba, model: r.model })
        if (r.credits) toast(L(`${r.credits} Meshy kredisi`, `${r.credits} Meshy credits`, `${r.credits} Meshy 额度`), 'info')
      }
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const apply = () => {
    if (!res?.frames.length) return
    const tag = res.frames.length > 1 ? (anim === 'custom' ? 'anim' : anim) : null
    if (onDoc) props.onAdd(res.frames, tag, useBase && res.frames.length > 1)
    else {
      const d = newPixelDoc(res.name || 'Sprite', res.w, res.h, res.palette)
      props.onNew({
        ...d,
        frames: res.frames.map(encodeFrame),
        fps: ANIM_FPS[anim] ?? 8,
        ...(tag ? { tags: [{ name: tag, from: 0, to: res.frames.length - 1, dir: 'forward' as const }] } : {})
      })
    }
    props.onClose()
  }

  return (
    <Modal
      open={props.open}
      onClose={props.onClose}
      title={L('Yapay zekâ ile sprite', 'Sprite with AI', '用 AI 生成精灵图')}
      sub={L(
        'Tarif edin, ayrıntı düzeyini ve animasyonu seçin. Claude ızgarayı paletinizle piksel piksel çizer; görsel modeli yolu daha zengin bir görsel üretip seçtiğiniz tekniklerle piksele indirir.',
        'Describe it, pick the detail level and the animation. Claude draws the grid pixel by pixel with your palette; the image model route makes a richer picture and brings it down to pixels with the techniques you pick.',
        '描述你想要的内容，选择细节程度和动画。Claude 会用你的调色板逐像素绘制网格；图像模型方式会生成更丰富的画面，再按你选择的技术降采样为像素。'
      )}
      icon={<Icon name="wand" size={18} />}
      size="xl"
      footer={
        <>
          {route === 'claude' ? (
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
          ) : (
            <label className="ai-engine" title={L('Görsel modeli', 'Image model', '图像模型')}>
              <Icon name="image" size={13} />
              <select value={source} onChange={(e) => setSource(e.target.value)} disabled={!imageSources.length}>
                {imageSources.length ? (
                  imageSources.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))
                ) : (
                  <option value="">{L('Görsel modeli yok', 'No image model', '无图像模型')}</option>
                )}
              </select>
            </label>
          )}
          <span className="grow" />
          <button className="btn ghost" disabled={!canGo} onClick={() => void go()}>
            {busy ? <span className="spinner" /> : <Icon name="wand" size={14} />} {res ? L('Yeniden üret', 'Make again', '重新生成') : L('Üret', 'Make it', '生成')}
          </button>
          <button className="btn primary" disabled={!res?.frames.length || busy} onClick={apply}>
            {onDoc
              ? L(`${res?.frames.length ?? ''} kareyi ekle`, `Add ${res?.frames.length ?? ''} frames`, `添加 ${res?.frames.length ?? ''} 帧`)
              : L('Yeni sprite olarak aç', 'Open as a new sprite', '作为新精灵图打开')}
          </button>
        </>
      }
    >
      <div className="px-aig">
        <div className="px-aig-form">
          <textarea
            className="input"
            rows={2}
            autoFocus
            value={prompt}
            placeholder={
              useBase && onDoc
                ? L('İsteğe bağlı: hareketi ya da değişikliği anlatın', 'Optional: describe the motion or the change', '可选：描述动作或改动')
                : L('Ne çizilsin?', 'What should be drawn?', '要画什么？')
            }
            onChange={(e) => setPrompt(e.target.value)}
          />
          <div className="chip-row">
            {EXAMPLES.map((x) => (
              <button key={x} type="button" className="chip soft ai-example" onClick={() => setPrompt(x)}>
                {x}
              </button>
            ))}
          </div>

          <div className="px-aig-row">
            <label>
              <span>{L('Tür', 'Type', '类型')}</span>
              <select value={kind} onChange={(e) => setKind(e.target.value as SpriteKind)}>
                {SPRITE_KINDS.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>{L('Görünüş', 'View', '视图')}</span>
              <select value={view} disabled={kind === 'tile' || kind === 'icon' || kind === 'effect'} onChange={(e) => setView(e.target.value as SpriteView)}>
                {SPRITE_VIEWS.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="px-aig-sec">
            <span>{L('Yöntem', 'Method', '方法')}</span>
            <div className="px-route">
              <button
                type="button"
                className={route === 'claude' ? 'on' : ''}
                onClick={() => {
                  setRoute('claude')
                  if (palId === 'image') setPalId('endesga32')
                }}
              >
                <b>{L('Yapay zekâ çizer', 'AI draws', 'AI 绘制')}</b>
                <small>
                  {L(
                    'Piksel piksel, paletinizle; animasyon da yapar. En çok 64×64.',
                    'Pixel by pixel with your palette; also animates. Up to 64×64.',
                    '使用你的调色板逐像素绘制，还能生成动画。上限 64×64。'
                  )}
                </small>
              </button>
              <button
                type="button"
                className={route === 'image' ? 'on' : ''}
                onClick={() => {
                  setRoute('image')
                  setPalId('image')
                }}
              >
                <b>{L('Görsel modeli + pikselleştir', 'Image model + pixelize', '图像模型 + 像素化')}</b>
                <small>
                  {imageSources.length
                    ? L(
                        'Daha zengin görsel, tek kare; teknikleri sonra değiştirebilirsiniz.',
                        'Richer picture, one frame; you can change the techniques afterwards.',
                        '画面更丰富，只有单帧；之后可以更改处理方式。'
                      )
                    : L(
                        'Ayarlar’da OpenAI uyumlu bir sağlayıcı ya da Meshy anahtarı gerekir.',
                        'Needs an OpenAI-compatible provider or a Meshy key in Settings.',
                        '需要在设置中配置 OpenAI 兼容服务商或 Meshy 密钥。'
                      )}
                </small>
              </button>
            </div>
          </div>

          <div className="px-aig-sec">
            <span>{L('Hedef', 'Target', '目标')}</span>
            <div className="seg">
              <button className={target === 'new' ? 'on' : ''} onClick={() => setTarget('new')}>
                {L('Yeni sprite', 'New sprite', '新建精灵图')}
              </button>
              <button className={target === 'doc' ? 'on' : ''} disabled={!props.doc} onClick={() => setTarget('doc')}>
                {props.doc
                  ? L(
                      `Bu belge (${props.doc.w}×${props.doc.h}, ${props.doc.palette.length} renk)`,
                      `This document (${props.doc.w}×${props.doc.h}, ${props.doc.palette.length} colors)`,
                      `此文档（${props.doc.w}×${props.doc.h}，${props.doc.palette.length} 色）`
                    )
                  : L('Bu belge', 'This document', '此文档')}
              </button>
            </div>
          </div>

          <div className="px-aig-sec">
            <span>{onDoc ? L('Ayrıntı düzeyi', 'Detail level', '细节程度') : L('Piksel yoğunluğu', 'Pixel density', '像素密度')}</span>
            <div className="chip-row">
              {SPRITE_DENSITIES.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  className={`chip soft ${density === d.id ? 'on' : ''}`}
                  disabled={!onDoc && route === 'claude' && d.size > AI_MAX_SIDE}
                  onClick={() => setDensity(d.id)}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>

          {!onDoc && (
            <div className="px-aig-row">
              <label>
                <span>{L('Palet', 'Palette', '调色板')}</span>
                <select value={palId} onChange={(e) => setPalId(e.target.value)}>
                  {route === 'image' && <option value="image">{L(`Görselden çıkar (${dens.colors} renk)`, `From the picture (${dens.colors} colors)`, `从图像提取（${dens.colors} 色）`)}</option>}
                  {props.doc && (
                    <option value="doc">
                      {L(`Açık belgenin paleti (${props.doc.palette.length})`, `The open document's palette (${props.doc.palette.length})`, `当前文档的调色板（${props.doc.palette.length}）`)}
                    </option>
                  )}
                  {PALETTES.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.colors.length})
                    </option>
                  ))}
                </select>
              </label>
              {route === 'claude' && (
                <label className="lm-check px-aig-inline">
                  <input type="checkbox" checked={outline} onChange={(e) => setOutline(e.target.checked)} /> {L('Koyu kontur', 'Dark outline', '深色轮廓')}
                </label>
              )}
            </div>
          )}

          {route === 'claude' ? (
            <div className="px-aig-sec">
              <span>{L('Animasyon', 'Animation', '动画')}</span>
              <div className="px-aig-row">
                <select
                  value={anim}
                  onChange={(e) => {
                    const a = e.target.value as SpriteAnim
                    setAnim(a)
                    setCount(SPRITE_ANIMS.find((x) => x.id === a)?.frames ?? 4)
                  }}
                >
                  {SPRITE_ANIMS.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.label}
                    </option>
                  ))}
                </select>
                {anim !== 'none' && (
                  <label className="px-fps">
                    {L('Kare', 'Frames', '帧')}
                    <input type="range" min={2} max={Math.min(AI_MAX_FRAMES, MAX_FRAMES)} value={count} onChange={(e) => setCount(Number(e.target.value))} />
                    <b>{frames}</b>
                  </label>
                )}
              </div>
              {anim === 'custom' && (
                <input
                  className="input"
                  value={motion}
                  placeholder={L('Hareketi anlatın: ör. kanatlarını çırpıp havada süzülüyor', 'Describe the motion: e.g. flaps its wings and hovers', '描述动作，例如扇动翅膀并悬停')}
                  onChange={(e) => setMotion(e.target.value)}
                />
              )}
              {anim !== 'none' && anim !== 'custom' && <p className="fx-tip">{animSpec.guide}</p>}
              {onDoc && props.frame && (
                <label className="lm-check">
                  <input type="checkbox" checked={useBase} onChange={(e) => setUseBase(e.target.checked)} />{' '}
                  {L('Seçili kareyi temel al (tasarım ve renkler korunur)', 'Start from the selected frame (keeps the design and colors)', '以选中帧为基础（保留设计和颜色）')}
                </label>
              )}
            </div>
          ) : (
            <div className="px-aig-sec">
              <span>{L('Pikselleştirme teknikleri', 'Pixelizing techniques', '像素化处理')}</span>
              <TechniqueFields value={tech} onChange={setTech} />
            </div>
          )}

          {tooBig && (
            <div className="ai-error">
              {L(
                `Yapay zekâ en çok ${AI_MAX_SIDE}×${AI_MAX_SIDE} çizer; görsel modeli yolunu seçin.`,
                `AI draws up to ${AI_MAX_SIDE}×${AI_MAX_SIDE}; pick the image model route.`,
                `AI 最多绘制 ${AI_MAX_SIDE}×${AI_MAX_SIDE}，请选择图像模型方式。`
              )}
            </div>
          )}
          {!cellsOk && !tooBig && (
            <div className="ai-error">
              {L(
                'Bu boyutta bu kadar kare tek seferde çizilemez; kare sayısını azaltın.',
                'This many frames cannot be drawn at once at this size; lower the frame count.',
                '此尺寸下无法一次绘制这么多帧，请减少帧数。'
              )}
            </div>
          )}
          {noRoom && (
            <div className="ai-error">
              {L(`Belgeye en çok ${props.room} kare daha eklenebilir.`, `At most ${props.room} more frames fit in the document.`, `文档中最多还能添加 ${props.room} 帧。`)}
            </div>
          )}
          {error && <div className="ai-error">{error}</div>}
        </div>

        <div className="px-aig-out">
          {busy ? (
            <div className="px-aig-wait">
              <span className="spinner" />
              <b>
                {route === 'claude'
                  ? L(`${w}×${h} · ${frames} kare çiziliyor…`, `Drawing ${w}×${h} · ${frames} frames…`, `正在绘制 ${w}×${h} · ${frames} 帧…`)
                  : L('Görsel üretiliyor…', 'Making the picture…', '正在生成图像…')}
              </b>
              <small>{L('Birkaç dakika sürebilir.', 'This can take a few minutes.', '这可能需要几分钟。')}</small>
            </div>
          ) : res?.frames.length ? (
            <>
              <MiniAnim frames={res.frames} w={res.w} h={res.h} palette={res.palette} fps={ANIM_FPS[anim] ?? 8} size={260} />
              {res.frames.length > 1 && (
                <div className="px-aig-strip">
                  {res.frames.map((f, i) => (
                    <MiniAnim key={i} frames={[f]} w={res.w} h={res.h} palette={res.palette} size={44} playing={false} />
                  ))}
                </div>
              )}
              <div className="px-aig-meta">
                <b>{res.name}</b>
                <span>
                  {res.w}×{res.h} · {L(`${res.frames.length} kare`, `${res.frames.length} ${enPlural(res.frames.length, 'frame')}`, `${res.frames.length} 帧`)} ·{' '}
                  {L(`${res.palette.length} renk`, `${res.palette.length} colors`, `${res.palette.length} 色`)}
                </span>
              </div>
              {src && (
                <div className="px-aig-src">
                  <img src={forgeUrl(src.file)} alt="" />
                  <small>
                    {L(
                      'Kaynak görsel (pixel/refs/). Teknikleri değiştirince sonuç yeniden hesaplanır.',
                      'Source picture (pixel/refs/). Changing the techniques recomputes the result.',
                      '源图像（pixel/refs/）。更改处理方式会重新计算结果。'
                    )}
                  </small>
                </div>
              )}
              {res.note && <p className="ai-note">{res.note}</p>}
            </>
          ) : (
            <div className="px-aig-wait idle">
              <Icon name="pixel" size={34} />
              <b>
                {w}×{h} · {frames > 1 ? L(`${frames} kare`, `${frames} ${enPlural(frames, 'frame')}`, `${frames} 帧`) : L('tek kare', 'one frame', '单帧')}
              </b>
              <small>{L('Sonuç burada oynar; beğenmezseniz yeniden üretin.', 'The result plays here; make it again if you do not like it.', '结果会在这里播放；不喜欢的话可以重新生成。')}</small>
            </div>
          )}
        </div>
      </div>
    </Modal>
  )
}
