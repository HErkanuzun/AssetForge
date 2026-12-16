// SPDX-License-Identifier: AGPL-3.0-only
// Doku Laboratuvarı: dikişsiz prosedürel dokular. Hazırdan başla, düğmelerle ayarla, renk rampasını düzenle, 3B
// önizlemede gör; Claude'a tarif et; bankada sakla; renk, normal, ORM ve yükseklik PNG'lerini textures/ altına yaz.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { AiEngine } from '../../../shared/aiFill'
import {
  MAP_LABEL,
  MAX_TEX,
  PATTERN_LABEL,
  TEX_GROUP_LABEL,
  TEX_MAPS,
  TEX_PARAMS,
  TEX_PATTERNS,
  TEX_PRESETS,
  TEX_SIZES,
  fromPreset,
  normalizeRamp,
  normalizeTex,
  normalizeTexBank,
  randomTex,
  rampLut,
  texFields,
  texMap,
  type TexGroup,
  type TexMap
} from '../../../shared/texture'
import { newId } from '../../../shared/design'
import { L } from '../../../shared/i18n'
import type { TexDesign, TexParams, TexPattern, TexStop } from '../../../shared/types'
import { useStore } from '../store'
import { Icon } from '../components/icons'
import { Modal, PageHead, confirmDialog } from '../components/overlay'
import { readEngine, saveEngine } from '../components/AiFill'
import { Knob } from '../components/sound/Controls'
import { OpenWith } from '../components/OpenWith'
import { TexPreview3D, type TexShape } from '../components/texture/TexPreview3D'
import { computeTex, paint, toPng } from '../components/texture/texCompute'
import '../sound.css'
import '../texture.css'
import { engineOptions } from '../needs'

interface Draft {
  name: string
  params: TexParams
  id?: string
}

let lastDraft: Draft | null = null
const newSeed = () => Math.floor(Math.random() * 2 ** 30) + 1
const PREVIEW = 256

/** Küçük resim (eşzamanlı, 64 px) */
const thumbCache = new Map<string, string>()
function thumb(key: string, p: TexParams): string {
  const hit = thumbCache.get(key)
  if (hit) return hit
  const n = 64
  const c = document.createElement('canvas')
  c.width = n
  c.height = n
  c.getContext('2d')!.putImageData(new ImageData(texMap(p, texFields(p, n), 'BaseColor') as Uint8ClampedArray<ArrayBuffer>, n, n), 0, 0)
  const url = c.toDataURL()
  if (thumbCache.size > 300) thumbCache.clear()
  thumbCache.set(key, url)
  return url
}

const PATTERN_ICON: Record<TexPattern, string> = {
  clouds: '☁️',
  rock: '🪨',
  cells: '⬡',
  bricks: '🧱',
  tiles: '▦',
  wood: '🪵',
  marble: '🏛️',
  weave: '🧵'
}

export default function TexturePage() {
  const { project, update, toast } = useStore()
  const bank = normalizeTexBank(project!.textureLab)
  const [d, setD] = useState<Draft>(() => lastDraft ?? { name: TEX_PRESETS[0].name, params: fromPreset(TEX_PRESETS[0], newSeed()) })
  useEffect(() => {
    lastDraft = d
  }, [d])
  const p = d.params
  const setP = (patch: Partial<TexParams>) => setD((x) => ({ ...x, params: normalizeTex({ ...x.params, ...patch }) }))

  const [view, setView] = useState<TexShape | 'tile' | 'maps'>(() => (localStorage.getItem('forge.tex.view') as TexShape | 'tile' | 'maps') || 'sphere')
  const [size, setSize] = useState<number>(() => Number(localStorage.getItem('forge.tex.size')) || 1024)
  const [normalGl, setNormalGl] = useState(() => localStorage.getItem('forge.tex.normal') === 'gl')
  useEffect(() => {
    localStorage.setItem('forge.tex.view', view)
    localStorage.setItem('forge.tex.size', String(size))
    localStorage.setItem('forge.tex.normal', normalGl ? 'gl' : 'dx')
  }, [view, size, normalGl])

  // Önizleme haritaları: tuvaller sabit, işçi sonuçlarıyla güncellenir
  const canvases = useMemo(() => {
    const o = {} as Record<TexMap, HTMLCanvasElement>
    for (const m of TEX_MAPS) {
      const c = document.createElement('canvas')
      c.width = PREVIEW
      c.height = PREVIEW
      o[m] = c
    }
    return o
  }, [])
  const [version, setVersion] = useState(0)
  const [busy, setBusy] = useState(false)
  // Önizleme hesaplanırken küçük bir dönen gösterge
  const pending = useRef<{ p: TexParams; gl: boolean } | null>(null)
  const running = useRef(false)
  useEffect(() => {
    pending.current = { p, gl: normalGl }
    const pump = async () => {
      if (running.current) return
      running.current = true
      const slow = setTimeout(() => setBusy(true), 120)
      while (pending.current) {
        const job = pending.current
        pending.current = null
        const r = await computeTex(job.p, PREVIEW, TEX_MAPS, job.gl)
        for (const m of TEX_MAPS) paint(canvases[m], r.size, r.maps[m]!)
        setVersion((v) => v + 1)
      }
      clearTimeout(slow)
      setBusy(false)
      running.current = false
    }
    void pump()
  }, [p, normalGl, canvases])

  // 2B görünümler
  const tileRef = useRef<HTMLCanvasElement>(null)
  const mapRefs = useRef<Partial<Record<TexMap, HTMLCanvasElement | null>>>({})
  useEffect(() => {
    if (view === 'tile' && tileRef.current) {
      const cv = tileRef.current
      const w = cv.clientWidth
      const dpr = window.devicePixelRatio || 1
      cv.width = Math.round(w * dpr)
      cv.height = Math.round(w * dpr * 0.5)
      const g = cv.getContext('2d')!
      const cell = cv.height / 2
      for (let y = 0; y < 2; y++) for (let x = 0; x * cell < cv.width; x++) g.drawImage(canvases.BaseColor, x * cell, y * cell, cell, cell)
    }
    if (view === 'maps')
      for (const m of TEX_MAPS) {
        const c = mapRefs.current[m]
        if (c) c.getContext('2d')!.drawImage(canvases[m], 0, 0, c.width, c.height)
      }
  }, [view, version, canvases])

  // ---- banka
  const setBank = (fn: (b: TexDesign[]) => TexDesign[]) => update((pr) => ({ ...pr, textureLab: fn(normalizeTexBank(pr.textureLab)) }))
  const save = (asNew: boolean) => {
    const id = !asNew && d.id && bank.some((b) => b.id === d.id) ? d.id : newId('tex')
    if (id !== d.id && bank.length >= MAX_TEX) return toast(L(`Bankada en fazla ${MAX_TEX} doku`, `At most ${MAX_TEX} textures in the bank`, `纹理库最多保存 ${MAX_TEX} 张纹理`), 'info')
    const item: TexDesign = { id, name: d.name.trim() || PATTERN_LABEL(p.pattern), params: p, at: Date.now() }
    setBank((b) => (b.some((x) => x.id === id) ? b.map((x) => (x.id === id ? item : x)) : [item, ...b]))
    setD((x) => ({ ...x, id }))
    toast(L(`"${item.name}" bankaya kaydedildi`, `"${item.name}" saved to the bank`, `“${item.name}”已保存到纹理库`), 'ok')
  }

  const [written, setWritten] = useState<{ folder: string; files: string[] } | null>(null)
  const [exporting, setExporting] = useState(false)
  const exportPng = async () => {
    setExporting(true)
    try {
      const r = await computeTex(p, size, TEX_MAPS, normalGl)
      const files = await Promise.all(TEX_MAPS.map(async (m) => ({ map: m, png: await toPng(r.size, r.maps[m]!) })))
      const res = await window.forge.texture.save(d.name.trim() || PATTERN_LABEL(p.pattern), files)
      setWritten(res)
      toast(
        L(
          `4 harita yazıldı: textures/${res.folder.split(/[\\/]/).pop()}`,
          `4 maps written: textures/${res.folder.split(/[\\/]/).pop()}`,
          `已写入 4 张贴图：textures/${res.folder.split(/[\\/]/).pop()}`
        ),
        'ok'
      )
    } catch (e) {
      toast((e as Error).message, 'error')
    } finally {
      setExporting(false)
    }
  }

  const [aiOpen, setAiOpen] = useState(false)
  const groups: TexGroup[] = ['shape', 'build', 'surface']
  const structured = TEX_PARAMS.some((s) => s.group === 'build' && (!s.only || s.only.includes(p.pattern)))

  return (
    <div className="page texlab">
      <PageHead
        icon={<Icon name="texture" size={22} />}
        title={L('Doku Laboratuvarı', 'Texture Lab', '纹理')}
        lead={L('Dikişsiz PBR dokular: renk, normal, ORM ve yükseklik haritaları', 'Seamless PBR textures: base color, normal, ORM and height maps', '无缝 PBR 纹理：基础色、法线、ORM 和高度贴图')}
        info={L(
          'Dokular uygulamada, ayarlardan üretilir: dosya ya da servis gerekmez ve her doku kenarlarında iz bırakmadan döşenir. PNG’ler proje klasöründe textures/<ad>/ altına yazılır; Unreal için normal haritası varsayılan olarak DirectX biçimindedir.',
          'Textures are made in the app from settings: no files or services needed, and every texture tiles without seams. PNGs are written under textures/<name>/ in the project folder; the normal map is DirectX style by default, for Unreal.',
          '纹理在应用内根据参数生成：无需文件或服务，每张纹理都可无缝平铺。PNG 会写入项目文件夹下的 textures/<name>/；法线贴图默认为 DirectX 格式，适用于 Unreal。'
        )}
      />
      <div className="tx">
        <aside className="fx-side tx-side">
          <h4>{L('Başlangıçlar', 'Starters', '起始预设')}</h4>
          <div className="tx-presets">
            {TEX_PRESETS.map((pr) => (
              <button key={pr.id} className="tx-preset" title={pr.name} onClick={() => setD({ name: pr.name, params: fromPreset(pr, newSeed()) })}>
                <img src={thumb(`preset:${pr.id}`, fromPreset(pr, 7))} alt="" />
                <span>{pr.name}</span>
              </button>
            ))}
          </div>
          <div className="fx-two">
            <button
              className="fx-kind"
              onClick={() => {
                const params = randomTex(newSeed())
                setD({ name: L('Rastgele doku', 'Random texture', '随机纹理'), params })
              }}
            >
              <span>🎲</span>
              {L('Rastgele', 'Random', '随机')}
            </button>
            <button className="fx-kind" title={L('Aynı görünüm, farklı dağılım', 'Same look, different layout', '外观相同，分布不同')} onClick={() => setP({ seed: newSeed() })}>
              <span>🌱</span>
              {L('Yeni tohum', 'New seed', '新种子')}
            </button>
          </div>
          <button className="btn ai-fill-btn fx-ai" onClick={() => setAiOpen(true)}>
            <Icon name="wand" size={14} /> {L('Yapay zekâya tarif et', 'Describe it to AI', '向 AI 描述')}
          </button>
        </aside>

        <section className="fx-main">
          <div className="fx-hero">
            <span className="tx-swatch" style={{ backgroundImage: `url(${thumb(`draft:${JSON.stringify(p)}`, p)})` }} />
            <div className="fx-title">
              <input value={d.name} onChange={(e) => setD((x) => ({ ...x, name: e.target.value }))} />
              <small>
                {PATTERN_ICON[p.pattern]} {PATTERN_LABEL(p.pattern)} · {L('tohum', 'seed', '种子')} {p.seed}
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
                <Icon name="plus" size={14} /> {L('Bankaya kaydet', 'Save to bank', '保存到纹理库')}
              </button>
            )}
          </div>

          <div className="tx-stage">
            <div className="seg tx-views">
              {(
                [
                  ['sphere', L('Küre', 'Sphere', '球体')],
                  ['cube', L('Küp', 'Cube', '立方体')],
                  ['plane', L('Zemin', 'Floor', '地面')],
                  ['tile', L('Döşeme', 'Tiling', '平铺')],
                  ['maps', L('Haritalar', 'Maps', '贴图')]
                ] as const
              ).map(([v, label]) => (
                <button key={v} className={view === v ? 'on' : ''} onClick={() => setView(v)}>
                  {label}
                </button>
              ))}
            </div>
            {busy && <span className="spinner tx-busy" />}
            {view === 'sphere' || view === 'cube' || view === 'plane' ? (
              <TexPreview3D canvases={canvases} version={version} shape={view} normalGl={normalGl} height={360} />
            ) : view === 'tile' ? (
              <canvas ref={tileRef} className="tx-tile" />
            ) : (
              <div className="tx-maps">
                {TEX_MAPS.map((m) => (
                  <figure key={m}>
                    <canvas
                      width={PREVIEW}
                      height={PREVIEW}
                      ref={(el) => {
                        mapRefs.current[m] = el
                      }}
                    />
                    <figcaption>
                      {MAP_LABEL(m)}
                      {m === 'Normal' ? ` · ${normalGl ? 'OpenGL' : 'DirectX'}` : m === 'ORM' ? ` · ${L('AO, pürüz, metal', 'AO, rough, metal', 'AO、粗糙度、金属度')}` : ''}
                    </figcaption>
                  </figure>
                ))}
              </div>
            )}
          </div>

          <div className="tx-patterns">
            {TEX_PATTERNS.map((pt) => (
              <button key={pt} className={`tx-pat ${p.pattern === pt ? 'on' : ''}`} onClick={() => setP({ pattern: pt })}>
                <span>{PATTERN_ICON[pt]}</span>
                {PATTERN_LABEL(pt)}
              </button>
            ))}
          </div>

          <RampEditor ramp={p.ramp} onChange={(ramp) => setP({ ramp })} />

          <div className="fx-params tx-params">
            {groups
              .filter((g) => g !== 'build' || structured)
              .map((g) => (
                <div key={g} className={`fx-group g-${g}`}>
                  <h5>{TEX_GROUP_LABEL(g)}</h5>
                  <div className="fx-knobs">
                    {TEX_PARAMS.filter((s) => s.group === g && (!s.only || s.only.includes(p.pattern))).map((s) => (
                      <div key={s.key} className={`fx-k ${p[s.key] !== s.def ? 'set' : ''}`}>
                        <Knob
                          label={s.label}
                          value={p[s.key]}
                          min={s.min}
                          max={s.max}
                          def={s.def}
                          step={s.step}
                          size={36}
                          fmt={(v) => (s.int ? String(Math.round(v)) : v.toFixed(2))}
                          onChange={(v) => setP({ [s.key]: s.int ? Math.round(v) : v } as Partial<TexParams>)}
                        />
                        <small>{s.int ? Math.round(p[s.key]) : p[s.key].toFixed(2)}</small>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
          </div>

          <div className="fx-foot">
            <label className="lm-inline">
              {L('Boyut', 'Size', '尺寸')}
              <select value={size} onChange={(e) => setSize(Number(e.target.value))}>
                {TEX_SIZES.map((s) => (
                  <option key={s} value={s}>
                    {s} × {s}
                  </option>
                ))}
              </select>
            </label>
            <label
              className="lm-inline"
              title={L(
                'Unreal DirectX, Unity / Godot / Blender OpenGL biçimini kullanır',
                'Unreal uses DirectX; Unity, Godot and Blender use OpenGL',
                'Unreal 使用 DirectX；Unity、Godot 和 Blender 使用 OpenGL'
              )}
            >
              {L('Normal', 'Normal', '法线')}
              <select value={normalGl ? 'gl' : 'dx'} onChange={(e) => setNormalGl(e.target.value === 'gl')}>
                <option value="dx">DirectX (Unreal)</option>
                <option value="gl">OpenGL (Unity, Godot, Blender)</option>
              </select>
            </label>
            <span className="grow" />
            {written && (
              <>
                <button className="btn ghost" onClick={() => void window.forge.texture.show(written.files[0]).catch((e: Error) => toast(e.message, 'error'))}>
                  <Icon name="folder" size={14} /> {L('Klasörde göster', 'Show in folder', '在文件夹中显示')}
                </button>
                <OpenWith file={written.files[0]} compact />
              </>
            )}
            <button className="btn primary" disabled={exporting} onClick={() => void exportPng()}>
              {exporting ? <span className="spinner" /> : <Icon name="download" size={14} />} {L('PNG haritalarını yaz', 'Write PNG maps', '写入 PNG 贴图')}
            </button>
          </div>
        </section>

        <aside className="fx-bank">
          <h4>
            {L('Doku bankası', 'Texture bank', '纹理库')} <span>{bank.length}</span>
          </h4>
          {!bank.length && (
            <p className="fx-tip">
              {L(
                'Beğendiğiniz dokuları "Bankaya kaydet" ile saklayın; ayarlar proje dosyasında kalır, sonra açıp değiştirebilirsiniz.',
                'Keep the textures you like with "Save to bank"; the settings stay in the project file so you can open and change them later.',
                '用“保存到纹理库”留住你喜欢的纹理；设置会保存在项目文件中，之后可以打开修改。'
              )}
            </p>
          )}
          <div className="fx-list">
            {bank.map((b) => (
              <div key={b.id} className={`fx-item ${d.id === b.id ? 'on' : ''}`}>
                <img className="tx-thumb" src={thumb(`bank:${b.id}:${b.at}`, b.params)} alt="" />
                <button className="fx-item-name" onClick={() => setD({ name: b.name, params: b.params, id: b.id })}>
                  <b>{b.name}</b>
                  <small>
                    {PATTERN_ICON[b.params.pattern]} {PATTERN_LABEL(b.params.pattern)}
                  </small>
                </button>
                <button
                  className="lm-x"
                  title={L('Sil', 'Delete', '删除')}
                  onClick={async () => {
                    if (
                      await confirmDialog({
                        title: L(`"${b.name}" silinsin mi?`, `Delete "${b.name}"?`, `删除“${b.name}”？`),
                        message: L('Yazılmış PNG dosyaları kalır.', 'PNG files already written stay.', '已写入的 PNG 文件会保留。'),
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
      </div>
      <TexAiDialog open={aiOpen} onClose={() => setAiOpen(false)} base={p} onResult={(r) => setD({ name: r.name, params: r.params })} />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Renk rampası: yüksekliğe göre renk (soldaki çukur, sağdaki tepe)

function RampEditor(props: { ramp: TexStop[]; onChange: (r: TexStop[]) => void }) {
  const bar = useRef<HTMLDivElement>(null)
  const [sel, setSel] = useState(0)
  const ramp = props.ramp
  const i = Math.min(sel, ramp.length - 1)
  const lut = rampLut(ramp)
  const grad = `linear-gradient(90deg, ${ramp.map((s) => `${s.color} ${(s.at * 100).toFixed(1)}%`).join(', ')})`
  const posOf = (clientX: number) => {
    const r = bar.current!.getBoundingClientRect()
    return Math.min(1, Math.max(0, (clientX - r.left) / r.width))
  }
  const set = (k: number, patch: Partial<TexStop>) => {
    const next = ramp.map((s, j) => (j === k ? { ...s, ...patch } : s))
    const moved = next[k]
    const sorted = normalizeRamp(next)
    setSel(sorted.indexOf(sorted.find((s) => s.at === moved.at && s.color === moved.color) ?? sorted[0]))
    props.onChange(sorted)
  }
  return (
    <div className="tx-ramp">
      <div className="tx-ramp-head">
        <h5>{L('Renk rampası', 'Color ramp', '颜色渐变')}</h5>
        <small>
          {L(
            'Sol: çukurlar ve derzler · Sağ: yüzey. Boş yere tıklayınca durak eklenir.',
            'Left: crevices and mortar · Right: surface. Click an empty spot to add a stop.',
            '左侧：缝隙与灰浆 · 右侧：表面。点击空白处可添加色标。'
          )}
        </small>
        <span className="grow" />
        <label className="tx-color">
          <input type="color" value={ramp[i].color} onChange={(e) => set(i, { color: e.target.value })} />
          <code>{ramp[i].color}</code>
        </label>
        <button
          className="lm-x"
          disabled={ramp.length <= 2}
          title={L('Durağı sil', 'Remove the stop', '删除色标')}
          onClick={() => {
            props.onChange(ramp.filter((_, j) => j !== i))
            setSel(Math.max(0, i - 1))
          }}
        >
          <Icon name="trash" size={12} />
        </button>
      </div>
      <div
        ref={bar}
        className="tx-ramp-bar"
        style={{ backgroundImage: grad }}
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).classList.contains('tx-stop') || ramp.length >= 8) return
          const at = posOf(e.clientX)
          const k = Math.round(at * 255) * 3
          const hex = '#' + [lut[k], lut[k + 1], lut[k + 2]].map((v) => v.toString(16).padStart(2, '0')).join('')
          const next = normalizeRamp([...ramp, { at, color: hex }])
          setSel(next.findIndex((s) => s.at === at))
          props.onChange(next)
        }}
      >
        {ramp.map((s, k) => (
          <span
            key={k}
            className={`tx-stop ${k === i ? 'on' : ''}`}
            style={{ left: `${s.at * 100}%`, background: s.color }}
            onPointerDown={(e) => {
              e.stopPropagation()
              setSel(k)
              const el = e.currentTarget
              el.setPointerCapture(e.pointerId)
              const local = ramp.map((x) => ({ ...x }))
              const moving = local[k]
              const move = (ev: PointerEvent) => {
                moving.at = posOf(ev.clientX)
                local.sort((a, b) => a.at - b.at)
                setSel(local.indexOf(moving))
                props.onChange(local.map((x) => ({ ...x })))
              }
              const up = () => {
                el.removeEventListener('pointermove', move)
                el.removeEventListener('pointerup', up)
              }
              el.addEventListener('pointermove', move)
              el.addEventListener('pointerup', up)
            }}
          />
        ))}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------

const AI_EXAMPLES = [
  L('Yosun tutmuş eski kale duvarı', 'An old castle wall with moss', '长满苔藓的古老城堡石墙'),
  L('Çatlamış kuru çamur', 'Cracked dry mud', '干裂的泥土'),
  L('Karla kaplı kaya yüzü', 'Snow-covered cliff rock', '积雪覆盖的崖壁岩石'),
  L('Cilalı koyu ceviz parke', 'Polished dark walnut floor', '抛光的深色胡桃木地板'),
  L('Bilim kurgu metal zemin, mavi ışıklı', 'Sci-fi metal floor panels with a blue glow', '泛着蓝光的科幻金属地板')
]

function TexAiDialog(props: { open: boolean; onClose: () => void; base: TexParams; onResult: (r: { name: string; params: TexParams }) => void }) {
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
      const r = await window.forge.texture.ai({ project: project!, engine, prompt: text, base: useBase ? props.base : undefined })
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
        'Yüzeyi anlatın; Claude desen, renk ve yüzey ayarlarını seçer, önizleme hemen değişir.',
        'Describe the surface; Claude picks the pattern, colors and surface settings and the preview changes at once.',
        '描述你想要的表面，Claude 会选择图案、颜色和表面设置，并立即更新预览。'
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
          placeholder={L('Nasıl bir yüzey? Malzeme, renk, yıpranma…', 'What surface? Material, color, wear…', '想要什么样的表面？材质、颜色、磨损…')}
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
          {L('Açık olan dokuyu temel al (istenen yönde değiştirilir)', 'Start from the open texture (changed as asked)', '基于当前打开的纹理（按要求修改）')}
        </label>
        {busy && (
          <div className="lm-ai-wait">
            <span className="spinner" /> {L('Doku tasarlanıyor…', 'Designing the texture…', '正在设计纹理…')}
          </div>
        )}
        {error && <div className="ai-error">{error}</div>}
        {note && <p className="ai-note">{note}</p>}
      </div>
    </Modal>
  )
}
