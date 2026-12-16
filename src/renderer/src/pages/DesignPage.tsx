// SPDX-License-Identifier: AGPL-3.0-only
// Oyun Tasarımı: çekirdek fikir, oyun / hikâye döngüleri (akış şeması), hikâye, arayüz ekranları ve Unreal bağlantısı.
import { DesktopNote, isCloudMode } from '../cloud/DesktopNote'
import { CardHead, Empty, PageHead, Tip, confirmDialog } from '../components/overlay'
import { Icon } from '../components/icons'
import {
  addEdge,
  applyEdgeChanges,
  applyNodeChanges,
  Background,
  Controls,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  ReactFlowProvider,
  type Connection,
  type Edge,
  type EdgeChange,
  type Node,
  type NodeChange,
  type NodeProps
} from '@xyflow/react'
import { useMemo, useState } from 'react'
import { circleLayout, newId, NODE_TYPES, normalizeDesign, SCOPES, screenLayout } from '../../../shared/design'
import type { DesignGraph, DesignNodeType, DesignSection, GameDesign, UiScreen, UiWidgetType } from '../../../shared/types'
import { AsyncButton, Field, Select, TextArea, TextInput } from '../components/ui'
import { useStore } from '../store'
import { umgPlan, type UmgAction, type UmgPlan, type UmgResult } from '../../../shared/umg'
import { GENRES, applyGenre, genreById, type GenreId } from '../../../shared/genres'
import { Fold, filled } from '../components/Fold'
import '../design.css'
import { DEVICES, previewMeasures, ScreenPreview, type PreviewDevice } from '../components/ScreenPreview'

import { enPlural, L } from '../../../shared/i18n'
import { engineFor, engineOptions } from '../needs'
/** Tür başlangıç şablonu: boş tasarım alanlarını, başlangıç asset'lerini ve örnek oyun verisini doldurur */
function GenreCard() {
  const { project, update, toast } = useStore()
  const [id, setId] = useState<GenreId>(() => GENRES.find((g) => project?.bible.genre && g.genre === project.bible.genre)?.id ?? 'tps')
  if (!project) return null
  const g = genreById(id)!
  const { added } = applyGenre(project, id)
  const parts = [
    added.pillars && L(`${added.pillars} sütun`, `${added.pillars} pillars`, `${added.pillars} 个设计支柱`),
    added.mechanics && L(`${added.mechanics} mekanik`, `${added.mechanics} mechanics`, `${added.mechanics} 个机制`),
    added.loops && L('çekirdek döngü', 'core loop', '核心循环'),
    added.screens && L(`${added.screens} ekran`, `${added.screens} screens`, `${added.screens} 个界面`),
    added.assets && `${added.assets} asset`,
    added.items && L(`${added.items} eşya`, `${added.items} ${enPlural(added.items, 'item')}`, `${added.items} 件物品`),
    added.enemies && L(`${added.enemies} düşman`, `${added.enemies} enemies`, `${added.enemies} 个敌人`)
  ].filter(Boolean)
  const apply = () => {
    update((pr) => applyGenre(pr, id).project)
    toast(L(`${g.label}: ${parts.join(', ')} eklendi`, `${g.label}: added ${parts.join(', ')}`, `${g.label}：新增 ${parts.join(', ')}`), 'ok')
  }
  return (
    <section className="card">
      <CardHead
        title={L('Tür başlangıç şablonu', 'Genre starter template', '类型起始模板')}
        info={L(
          'Seçilen türün tasarım sütunlarını, mekaniklerini, çekirdek döngüsünü, arayüz ekranlarını (ana menü, HUD, duraklatma, oyun sonu), başlangıç asset listesini ve örnek eşya / düşmanlarını ekler. Yalnız boş olan doldurulur; yazdıklarınız ve aynı adlı asset’ler korunur.',
          'Adds the chosen genre’s design pillars, mechanics, core loop, UI screens (main menu, HUD, pause, game over), a starter asset list and sample items / enemies. Only empty parts are filled; what you wrote and assets with the same name are kept.',
          '添加所选类型的设计支柱、机制、核心循环、界面（主菜单、HUD、暂停、游戏结束）、初始资产列表和示例物品/敌人。只填充空白部分，不会覆盖你已填写的内容和同名资产。'
        )}
        sub={g.hint}
      >
        <div style={{ width: 220 }}>
          <Select value={id} onChange={(v) => setId(v as GenreId)} options={GENRES.map((x) => ({ value: x.id, label: x.label }))} />
        </div>
        <button className="btn primary" disabled={!parts.length} onClick={apply}>
          {L('Uygula', 'Apply', '应用')}
        </button>
      </CardHead>
      <div className="chip-row">
        {parts.length ? (
          parts.map((x) => (
            <span key={String(x)} className="chip soft">
              + {x}
            </span>
          ))
        ) : (
          <span className="muted small">{L('Bu şablondan eklenecek bir şey kalmadı.', 'Nothing left to add from this template.', '本模板中已无可添加的内容。')}</span>
        )}
        <Tip
          wide
          text={
            <>
              {g.ueNote} {L('Önerilen oynanış Blueprint’leri:', 'Suggested gameplay Blueprints:', '建议的玩法蓝图：')} {g.gameplay.join(', ')}.
            </>
          }
        >
          <span className="chip soft hint">
            <Icon name="cube" size={13} /> {L('Unreal notu', 'Unreal note', 'Unreal 说明')}
          </span>
        </Tip>
      </div>
    </section>
  )
}

const ACTION_LABEL = (a: UmgAction, plan: UmgPlan) =>
  a === 'start'
    ? L('oyuna döner', 'returns to the game', '返回游戏')
    : a === 'quit'
      ? L('oyundan çıkar', 'quits the game', '退出游戏')
      : a === 'restart'
        ? L('seviyeyi baştan yükler', 'reloads the level', '重新加载关卡')
        : a.startsWith('open:')
          ? `→ ${plan.screens.find((x) => x.asset === a.slice(5))?.name ?? a.slice(5)}`
          : L('bağlanmadı', 'not wired', '未绑定')

/** Tasarım ekranlarını UMG Widget Blueprint'leri olarak kurar; önce planı (asset adları, düğme eylemleri) gösterir */
function UmgCard({ d, toast }: { d: GameDesign; toast: (m: string, kind?: 'ok' | 'error') => void }) {
  const { project } = useStore()
  const [res, setRes] = useState<UmgResult | null>(null)
  if (!project) return null
  const plan = umgPlan({ ...project, design: d })
  const run = async (rebuild: boolean) => {
    if (
      rebuild &&
      !(await confirmDialog({
        title: L('Arayüz yeniden kurulsun mu?', 'Rebuild the UI?', '重建界面吗？'),
        message: L(
          'Arayüz widget’ları ve BP_AF_HUD silinip yeniden kurulacak; içlerinde yaptığınız değişiklikler kaybolur.',
          'The UI widgets and BP_AF_HUD will be deleted and rebuilt; any changes you made inside them will be lost.',
          '会删除并重建界面控件和 BP_AF_HUD，你在其中所做的更改会丢失。'
        ),
        ok: L('Yeniden kur', 'Rebuild', '重建'),
        danger: true
      }))
    )
      return
    try {
      const r = await window.forge.umg.build({ ...project, design: d }, { rebuild })
      setRes(r)
      const made = r.widgets.filter((w) => w.status === 'created').length
      toast(
        r.errors.length
          ? L(`Kısmen kuruldu: ${r.errors[0]}`, `Partly built: ${r.errors[0]}`, `部分构建：${r.errors[0]}`)
          : made
            ? L(`${made} widget kuruldu ve derlendi`, `${made} widgets built and compiled`, `${made} 个控件已构建并编译`)
            : L('Widget’ların hepsi zaten projede', 'All widgets are already in the project', '所有控件都已在项目中'),
        r.errors.length ? 'error' : 'ok'
      )
    } catch (e) {
      toast((e as Error).message, 'error')
    }
  }
  const status = (asset: string) => res?.widgets.find((w) => w.asset === asset)
  const pauseName = plan.screens.find((x) => x.asset === plan.hud.pause)?.name ?? L('duraklatma', 'pause', '暂停')
  return (
    <section className="card">
      <CardHead
        title={L('Arayüzü Unreal’da kur (UMG)', 'Build the UI in Unreal (UMG)', '在 Unreal 中构建界面（UMG）')}
        sub={L(
          'Her ekran bir Widget Blueprint olur; düğmeler eylemlerine bağlanır.',
          'Each screen becomes a Widget Blueprint; buttons are wired to their actions.',
          '每个界面都会变成一个控件蓝图，按钮会绑定到对应的操作。'
        )}
        info={L(
          `Arayüz sekmesindeki her ekran ${plan.root} altına bir Widget Blueprint olarak kurulur: HUD köşelere, menüler ortaya, düğmeler eylemlerine bağlı. Menüler açılınca oyun duraklar. ${plan.hud.name} oyun başlarken HUD’ları ve ana menüyü açar${plan.hud.pause ? `, oyunda Esc / P ile ${pauseName} ekranını açar` : ''}. BP_AF_GameMode projenizin varsayılan GameMode’undan türer ve bu HUD’u kullanır: seviyenin World Settings → GameMode Override’ında seçin. Var olan widget’lara dokunulmaz.`,
          `Each screen on the UI tab is built as a Widget Blueprint under ${plan.root}: HUDs in the corners, menus in the center, buttons wired to their actions. The game pauses while a menu is open. ${plan.hud.name} opens the HUDs and the main menu when the game starts${plan.hud.pause ? ` and opens the ${pauseName} screen with Esc / P during play` : ''}. BP_AF_GameMode derives from your project’s default GameMode and uses this HUD: pick it in the level’s World Settings → GameMode Override. Existing widgets are left alone.`,
          `“界面”选项卡中的每个界面都会在 ${plan.root} 下构建为控件蓝图：HUD 放在角落，菜单居中，按钮绑定到对应的操作。打开菜单时游戏会暂停。游戏启动时，${plan.hud.name} 会打开各个 HUD 和主菜单${plan.hud.pause ? `，并可在游戏中按 Esc / P 打开${pauseName}界面` : ''}。BP_AF_GameMode 继承项目默认的 GameMode 并使用这个 HUD，你可以在关卡的 World Settings → GameMode Override 中选择它。已有控件不会受影响。`
        )}
      >
        <AsyncButton
          className="ghost"
          title={L('Widget’ları silip baştan kurar', 'Deletes the widgets and builds them again', '删除所有控件并重新构建')}
          onClick={() => run(true)}
          disabled={!plan.screens.length}
        >
          {L('Yeniden kur', 'Rebuild', '重建')}
        </AsyncButton>
        <AsyncButton className="primary" onClick={() => run(false)} disabled={!plan.screens.length}>
          {L('Unreal’da kur', 'Build in Unreal', '在 Unreal 中构建')}
        </AsyncButton>
      </CardHead>
      {plan.screens.length ? (
        <table className="table">
          <tbody>
            {plan.screens.map((sc) => {
              const st = status(sc.asset)
              const buttons = sc.widgets.filter((w) => w.type === 'button')
              return (
                <tr key={sc.id}>
                  <td style={{ width: 210 }}>
                    <b>{sc.name}</b>
                    <div className="muted small">
                      {sc.asset} · {sc.layer === 'hud' ? 'HUD' : sc.layer === 'popup' ? L('açılır', 'popup', '弹窗') : L('menü', 'menu', '菜单')}
                      {plan.hud.menu === sc.asset ? L(' · ana menü', ' · main menu', ' · 主菜单') : ''}
                    </div>
                  </td>
                  <td className="small">
                    {sc.widgets.length} {L('öğe', 'elements', '元素')}
                    {buttons.length > 0 && <div className="muted">{buttons.map((b) => `${b.label || b.name}: ${ACTION_LABEL(b.action, plan)}`).join(' · ')}</div>}
                  </td>
                  <td className="small" style={{ width: 110 }}>
                    {st
                      ? st.status === 'created'
                        ? /UP_TO_DATE/.test(st.compile ?? '')
                          ? L('kuruldu ✓', 'built ✓', '已构建 ✓')
                          : L(
                              `kuruldu (${(st.compile ?? '').replace(/^BS_/, '').toLowerCase()})`,
                              `built (${(st.compile ?? '').replace(/^BS_/, '').toLowerCase()})`,
                              `已构建（${(st.compile ?? '').replace(/^BS_/, '').toLowerCase()}）`
                            )
                        : st.status === 'exists'
                          ? L('zaten var', 'already there', '已存在')
                          : L('hata', 'error', '错误')
                      : ''}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      ) : (
        <p className="muted">
          {L(
            'Henüz ekran yok: Arayüz sekmesinde ekran ekleyin ya da yapay zekâya ürettirin.',
            'No screens yet: add screens on the UI tab or have the AI create them.',
            '还没有界面：请在“界面”选项卡中添加，或让 AI 生成。'
          )}
        </p>
      )}
      {res && (res.errors.length > 0 || res.notes.length > 0) && (
        <ul className="small">
          {res.errors.map((e, i) => (
            <li key={`e${i}`} className="danger">
              {e}
            </li>
          ))}
          {res.notes.map((n, i) => (
            <li key={`n${i}`} className="muted">
              {n}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

type Tab = DesignSection | 'unreal'
type Engine = 'api' | 'claude-code' | 'codex'

const TABS: { id: Tab; label: string }[] = [
  { id: 'core', label: L('Özet', 'Overview', '概览') },
  { id: 'loops', label: L('Döngüler', 'Loops', '循环') },
  { id: 'story', label: L('Hikâye', 'Story', '故事') },
  { id: 'screens', label: L('Arayüz', 'UI') },
  { id: 'unreal', label: 'Unreal' }
]

const WIDGETS: { value: UiWidgetType; label: string }[] = [
  { value: 'text', label: L('Metin', 'Text', '文本') },
  { value: 'button', label: L('Düğme', 'Button', '按钮') },
  { value: 'bar', label: L('Çubuk', 'Bar', '进度条') },
  { value: 'image', label: L('Görsel', 'Image', '图像') },
  { value: 'icon', label: L('İkon', 'Icon', '图标') },
  { value: 'list', label: L('Liste', 'List', '列表') },
  { value: 'input', label: L('Giriş', 'Input', '输入框') },
  { value: 'panel', label: L('Panel', 'Panel', '面板') }
]

const lines = (s: string) =>
  s
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean)

function readPref<T extends string>(key: string, fallback: T): T {
  try {
    return (localStorage.getItem(key) as T) || fallback
  } catch {
    return fallback
  }
}
function writePref(key: string, v: string): void {
  try {
    localStorage.setItem(key, v)
  } catch {
    /* depolama kapalı */
  }
}

export default function DesignPage() {
  const { project, update, toast } = useStore()
  const p = project!
  const d = normalizeDesign(p.design)
  const [tab, setTab] = useState<Tab>(() => readPref<Tab>('forge.design.tab', 'core'))
  const go = (t: Tab) => {
    setTab(t)
    writePref('forge.design.tab', t)
  }
  const set = (patch: Partial<GameDesign>) => update((pr) => ({ ...pr, design: { ...normalizeDesign(pr.design), ...patch, updatedAt: Date.now() } }))

  return (
    <div className="page design doc">
      <PageHead
        icon={<Icon name="spark" size={22} />}
        title={L('Oyun Tasarımı', 'Game Design', '游戏设计')}
        lead={`${p.bible.projectName || p.name} · ${L('döngüler, hikâye ve arayüz', 'loops, story and UI', '循环、故事与界面')}`}
        info={L(
          'Brief yönetmeni ve Unreal’daki yapay zekâ bu tasarımı bilir; asset’ler oyunun ihtiyacına göre önerilir.',
          'The brief director and the AI in Unreal know this design; assets are suggested by what the game needs.',
          '导演与 Unreal 中的 AI 都了解这份设计；资产会按游戏需要推荐。'
        )}
      >
        <div className="seg">
          {TABS.map((t) => (
            <button key={t.id} className={tab === t.id ? 'on' : ''} onClick={() => go(t.id)}>
              {t.label}
              {t.id === 'loops' && d.loops.length > 0 && <span className="n">{d.loops.length}</span>}
              {t.id === 'screens' && d.screens.length > 0 && <span className="n">{d.screens.length}</span>}
            </button>
          ))}
        </div>
      </PageHead>

      {tab !== 'unreal' &&
        (isCloudMode() ? (
          <DesktopNote title={L('Yapay zekâ ile oluşturma masaüstünde', 'Creating with AI is in the desktop app', '使用 AI 创建仅在桌面应用中提供')} />
        ) : (
          <AiBar section={tab} design={d} onResult={(data) => set(data)} />
        ))}
      {tab === 'core' && <GenreCard />}
      {tab === 'core' && <CoreTab d={d} set={set} />}
      {tab === 'loops' && <LoopsTab d={d} set={set} />}
      {tab === 'story' && <StoryTab d={d} set={set} />}
      {tab === 'screens' && <ScreensTab d={d} set={set} />}
      {tab === 'unreal' && <UnrealTab d={d} toast={toast} />}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Yapay zekâ çubuğu

const SECTION_HINT: Record<DesignSection, string> = {
  core: L('Ör. "Sakin, keşif odaklı bir araç oyunu; çatışma yok"', 'E.g. "A calm, exploration-focused driving game; no combat"', '例如“一款平静、注重探索的驾驶游戏，没有战斗”'),
  loops: L(
    'Ör. "Çekirdek döngü sürüş ve teslimat olsun; meta döngüde garaj geliştirme"',
    'E.g. "Core loop is driving and delivery; garage upgrades in the meta loop"',
    '例如“核心循环是驾驶和送货，元循环中升级车库”'
  ),
  story: L('Ör. "Üç perde, sonunda ihanet; ana karakter kurye"', 'E.g. "Three acts, betrayal at the end; the hero is a courier"', '例如“三幕结构，结尾出现背叛；主角是一名信使”'),
  screens: L(
    'Ör. "Garaj ekranında araç parçaları değiştirilebilsin; HUD sade"',
    'E.g. "Vehicle parts can be swapped in the garage screen; minimal HUD"',
    '例如“车辆零件可以在车库界面中更换；HUD 保持简洁”'
  )
}

function hasContent(section: DesignSection, d: GameDesign): boolean {
  if (section === 'core') return !!(d.pitch || d.pillars.length || d.mechanics.length)
  if (section === 'loops') return d.loops.length > 0
  if (section === 'story') return !!(d.story.premise || d.story.acts.length)
  return d.screens.length > 0
}

function AiBar({ section, design, onResult }: { section: DesignSection; design: GameDesign; onResult: (d: Partial<GameDesign>) => void }) {
  const { project, toast } = useStore()
  const [text, setText] = useState('')
  const [engine, setEngine] = useState<Engine>(() => engineFor(readPref<Engine>('forge.design.engine', 'claude-code')))
  const filled = hasContent(section, design)
  const run = async () => {
    if (
      filled &&
      !(await confirmDialog({
        title: L('Bu bölüm yeniden yazılsın mı?', 'Rewrite this section?', '重写这一部分吗？'),
        message: L(
          'Bölüm yapay zekânın yeni sürümüyle değiştirilecek; mevcut içerik ona bağlam olarak verilir.',
          'The section will be replaced by the AI’s new version; the current content is given to it as context.',
          'AI 会用新版本替换这一部分，现有内容会作为上下文提供给它。'
        ),
        ok: L('Yeniden yaz', 'Rewrite', '重写')
      }))
    )
      return
    toast(L('Tasarım yazılıyor… (1-3 dk)', 'Writing the design… (1-3 min)', '正在编写设计…（1–3 分钟）'))
    try {
      const r = await window.forge.design.generate({ ...project!, design }, section, text, engine)
      onResult(r.data)
      toast(L('Hazır', 'Done', '完成') + (r.usd ? ` ($${r.usd.toFixed(3)})` : ''), 'ok')
    } catch (e) {
      toast((e as Error).message, 'error')
    }
  }
  return (
    <section className="card ai-bar">
      <div className="row" style={{ gap: 10, alignItems: 'flex-end' }}>
        <div style={{ flex: 1 }}>
          <Field label={filled ? L('Yapay zekâ ile geliştir', 'Improve with AI', '使用 AI 改进') : L('Yapay zekâ ile oluştur', 'Create with AI', '使用 AI 创建')}>
            <TextInput value={text} onChange={setText} placeholder={SECTION_HINT[section]} />
          </Field>
        </div>
        <div style={{ width: 220 }}>
          <Field label={L('Motor', 'Engine', '引擎')}>
            <Select
              value={engine}
              onChange={(v) => {
                setEngine(v as Engine)
                writePref('forge.design.engine', v)
              }}
              options={engineOptions()}
            />
          </Field>
        </div>
        <AsyncButton className="primary" onClick={run}>
          ✨ {filled ? L('Geliştir', 'Improve', '改进') : L('Oluştur', 'Create', '创建')}
        </AsyncButton>
      </div>
      {/* Açıklama satırın altında: alanın içinde olsaydı düğme onun hizasına inerdi */}
      <p className="field-help ai-help">
        {L(
          'Proje Kitabı, kütüphane ve tasarımın diğer bölümleri bağlam olarak verilir',
          'The Project Bible, the library and the other design sections are given as context',
          '项目设定集、资产库和设计的其他部分会作为上下文提供。'
        )}
      </p>
    </section>
  )
}

// ---------------------------------------------------------------------------
// Özet

type SetFn = (patch: Partial<GameDesign>) => void

function CoreTab({ d, set }: { d: GameDesign; set: SetFn }) {
  const setMech = (i: number, patch: Partial<GameDesign['mechanics'][number]>) => set({ mechanics: d.mechanics.map((m, j) => (j === i ? { ...m, ...patch } : m)) })
  const addMech = () => set({ mechanics: [...d.mechanics, { name: '', description: '' }] })
  return (
    <>
      <Fold
        id="design.core"
        icon="spark"
        title={L('Çekirdek fikir', 'Core idea', '核心创意')}
        desc={L(
          'Oyunun tek cümlelik özeti, oynarken verdiği his ve tasarım sütunları',
          'The game in one sentence, how it feels to play and its design pillars',
          '用一句话概括游戏、游玩时的感受以及设计支柱'
        )}
        progress={filled([d.pitch, d.fantasy, d.audience, d.pillars])}
        preview={d.pitch}
      >
        <div className="grid2 loose">
          <Field label={L('Tek cümlede oyun', 'The game in one sentence', '用一句话描述游戏')} wide>
            <TextInput
              value={d.pitch}
              onChange={(v) => set({ pitch: v })}
              placeholder={L(
                'Kum fırtınalarında yük taşıyan bir kuryenin hayatta kalma yolculuğu',
                'A courier hauling cargo through sandstorms on a journey to survive',
                '一名信使在沙尘暴中运送货物，踏上求生之旅'
              )}
            />
          </Field>
          <Field label={L('Oyuncu fantezisi', 'Player fantasy', '玩家幻想')} help={L('Oynarken ne hissettiriyor?', 'How does it feel to play?', '玩起来感觉如何？')}>
            <TextArea rows={3} value={d.fantasy} onChange={(v) => set({ fantasy: v })} />
          </Field>
          <Field
            label={L('Tasarım sütunları (her satıra bir)', 'Design pillars (one per line)', '设计支柱（每行一项）')}
            help={L('Her özellik bu kurallardan en az birine hizmet etmeli', 'Every feature should serve at least one of these rules', '每个功能都应至少服务于其中一条规则')}
          >
            <TextArea rows={3} value={d.pillars.join('\n')} onChange={(v) => set({ pillars: lines(v) })} />
          </Field>
          <Field label={L('Hedef kitle / platform', 'Audience / platform', '目标受众/平台')} wide>
            <TextInput
              value={d.audience}
              onChange={(v) => set({ audience: v })}
              placeholder={L('ör. PC ve konsol, kısa oturumlar seven keşif oyuncuları', 'e.g. PC and console, explorers who like short sessions', '例如：PC 和主机，喜欢短时游玩的探索型玩家')}
            />
          </Field>
        </div>
      </Fold>
      <Fold
        id="design.mechanics"
        icon="bolt"
        title={L('Mekanikler', 'Mechanics', '机制')}
        desc={L('Oyuncunun yapabildiği şeyler ve nasıl çalıştıkları', 'What the player can do and how it works', '玩家能做哪些事，以及它们如何运作')}
        preview={d.mechanics.length ? d.mechanics.map((m) => m.name || '—').join(' · ') : L('Henüz mekanik yok', 'No mechanics yet', '还没有机制')}
        actions={
          <button className="btn ghost" onClick={addMech}>
            <Icon name="plus" size={14} /> {L('Mekanik', 'Mechanic', '机制')}
          </button>
        }
      >
        {d.mechanics.length === 0 && (
          <div className="fold-empty">
            <p>
              {L(
                'Henüz mekanik yok. Yukarıdan yapay zekâya oluşturtun ya da elle ekleyin.',
                'No mechanics yet. Have the AI create them above, or add one by hand.',
                '还没有机制。请在上方让 AI 创建，或手动添加。'
              )}
            </p>
            <button className="btn" onClick={addMech}>
              <Icon name="plus" size={14} /> {L('İlk mekaniği ekle', 'Add the first mechanic', '添加第一个机制')}
            </button>
          </div>
        )}
        {d.mechanics.map((m, i) => (
          <div key={i} className="design-row mech-row">
            <span className="mech-n">{i + 1}</span>
            <input className="input" style={{ width: 220 }} value={m.name} placeholder={L('Ad', 'Name', '名称')} onChange={(e) => setMech(i, { name: e.target.value })} />
            <input
              className="input"
              style={{ flex: 1 }}
              value={m.description}
              placeholder={L('Nasıl çalışır', 'How it works', '工作原理')}
              onChange={(e) => setMech(i, { description: e.target.value })}
            />
            <button className="lm-x" title={L('Sil', 'Delete', '删除')} onClick={() => set({ mechanics: d.mechanics.filter((_, j) => j !== i) })}>
              <Icon name="x" size={12} />
            </button>
          </div>
        ))}
      </Fold>
    </>
  )
}

// ---------------------------------------------------------------------------
// Döngüler (akış şeması)

type LoopNodeData = { label: string; type: DesignNodeType; note: string }

function LoopNode({ data, selected }: NodeProps<Node<LoopNodeData>>) {
  const t = NODE_TYPES.find((x) => x.value === data.type) ?? NODE_TYPES[0]
  return (
    <div className={`loop-node ${selected ? 'sel' : ''}`} style={{ borderColor: t.color }}>
      <Handle type="target" position={Position.Top} />
      <span className="loop-type" style={{ color: t.color }}>
        {t.label}
      </span>
      <b>{data.label || '—'}</b>
      {data.note && <span className="loop-note">{data.note}</span>}
      <Handle type="source" position={Position.Bottom} />
    </div>
  )
}
const nodeTypes = { loop: LoopNode }

function LoopsTab({ d, set }: { d: GameDesign; set: SetFn }) {
  const [sel, setSel] = useState<string>(d.loops[0]?.id ?? '')
  const loop = d.loops.find((l) => l.id === sel) ?? d.loops[0]
  const setLoop = (patch: Partial<DesignGraph>) => loop && set({ loops: d.loops.map((l) => (l.id === loop.id ? { ...l, ...patch } : l)) })
  const add = (scope: DesignGraph['scope']) => {
    const base = circleLayout(
      [L('Eylem', 'Action', '行动'), L('Zorluk', 'Challenge', '挑战'), L('Ödül', 'Reward', '奖励'), L('İlerleme', 'Progress', '进展')].map((label, i) => ({
        id: newId('n'),
        label,
        type: (['action', 'challenge', 'reward', 'progress'] as const)[i],
        note: '',
        x: 0,
        y: 0
      }))
    )
    const edges = base.map((n, i) => ({ id: newId('e'), from: n.id, to: base[(i + 1) % base.length].id, label: '' }))
    const g: DesignGraph = { id: newId('loop'), name: SCOPES.find((s) => s.value === scope)!.label, scope, description: '', nodes: base, edges }
    set({ loops: [...d.loops, g] })
    setSel(g.id)
  }
  return (
    <div className="loops">
      <aside className="card loop-list">
        <h2>{L('Döngüler', 'Loops', '循环')}</h2>
        {d.loops.map((l) => (
          <button key={l.id} className={`loop-item ${loop?.id === l.id ? 'on' : ''}`} onClick={() => setSel(l.id)}>
            <b>{l.name || L('Adsız', 'Untitled', '无标题')}</b>
            <span className="muted small">{SCOPES.find((s) => s.value === l.scope)?.label}</span>
          </button>
        ))}
        <div style={{ marginTop: 10 }}>
          <Select
            value=""
            onChange={(v) => v && add(v as DesignGraph['scope'])}
            options={[{ value: '', label: L('+ Yeni döngü…', '+ New loop…', '+ 新建循环…') }, ...SCOPES.map((s) => ({ value: s.value, label: `${s.label} (${s.hint})` }))]}
          />
        </div>
      </aside>
      {loop ? (
        <ReactFlowProvider key={loop.id}>
          <LoopEditor loop={loop} setLoop={setLoop} onDelete={() => set({ loops: d.loops.filter((l) => l.id !== loop.id) })} />
        </ReactFlowProvider>
      ) : (
        <section className="card" style={{ flex: 1, display: 'flex' }}>
          <Empty
            icon={<Icon name="refresh" size={24} />}
            title={L('Henüz döngü yok', 'No loops yet', '还没有循环')}
            text={L(
              'Yukarıdan yapay zekâya oluşturtun ya da soldan yeni bir döngü ekleyin.',
              'Have the AI create them above, or add a new loop on the left.',
              '请在上方让 AI 创建，或在左侧添加新循环。'
            )}
          />
        </section>
      )}
    </div>
  )
}

function LoopEditor({ loop, setLoop, onDelete }: { loop: DesignGraph; setLoop: (p: Partial<DesignGraph>) => void; onDelete: () => void }) {
  const [selNode, setSelNode] = useState<string>('')
  const [selEdge, setSelEdge] = useState<string>('')
  const nodes: Node<LoopNodeData>[] = useMemo(
    () => loop.nodes.map((n) => ({ id: n.id, type: 'loop', position: { x: n.x, y: n.y }, data: { label: n.label, type: n.type, note: n.note }, selected: n.id === selNode })),
    [loop.nodes, selNode]
  )
  const edges: Edge[] = useMemo(
    () =>
      loop.edges.map((e) => ({
        id: e.id,
        source: e.from,
        target: e.to,
        label: e.label,
        selected: e.id === selEdge,
        markerEnd: { type: MarkerType.ArrowClosed },
        style: { strokeWidth: 2 }
      })),
    [loop.edges, selEdge]
  )
  const onNodesChange = (ch: NodeChange<Node<LoopNodeData>>[]) => {
    const next = applyNodeChanges(ch, nodes)
    const removed = new Set(ch.filter((c) => c.type === 'remove').map((c) => c.id))
    const moved = ch.some((c) => c.type === 'position' && !c.dragging) || removed.size > 0
    for (const c of ch) if (c.type === 'select' && c.selected) setSelNode(c.id)
    if (!moved) {
      // Sürükleme sırasında yalnızca konumları güncelle (kayıt sürükleme bitince)
      if (ch.some((c) => c.type === 'position')) setLoop({ nodes: loop.nodes.map((n) => ({ ...n, ...pos(next, n.id) })) })
      return
    }
    setLoop({
      nodes: loop.nodes.filter((n) => !removed.has(n.id)).map((n) => ({ ...n, ...pos(next, n.id) })),
      edges: loop.edges.filter((e) => !removed.has(e.from) && !removed.has(e.to))
    })
  }
  const onEdgesChange = (ch: EdgeChange[]) => {
    for (const c of ch) if (c.type === 'select' && c.selected) setSelEdge(c.id)
    const next = applyEdgeChanges(ch, edges)
    if (ch.some((c) => c.type === 'remove')) setLoop({ edges: loop.edges.filter((e) => next.some((n) => n.id === e.id)) })
  }
  const onConnect = (c: Connection) => {
    if (!c.source || !c.target) return
    const added = addEdge({ ...c, id: newId('e') }, edges)
    const e = added[added.length - 1]
    setLoop({ edges: [...loop.edges, { id: e.id, from: c.source, to: c.target, label: '' }] })
  }
  const node = loop.nodes.find((n) => n.id === selNode)
  const edge = loop.edges.find((e) => e.id === selEdge)
  const setNode = (patch: Partial<DesignGraph['nodes'][number]>) => setLoop({ nodes: loop.nodes.map((n) => (n.id === selNode ? { ...n, ...patch } : n)) })
  const addNode = () => {
    const n = { id: newId('n'), label: L('Yeni adım', 'New step', '新步骤'), type: 'action' as DesignNodeType, note: '', x: 40, y: 40 }
    setLoop({ nodes: [...loop.nodes, n] })
    setSelNode(n.id)
  }
  return (
    <div className="loop-editor">
      <section className="card loop-head">
        <div className="grid2">
          <Field label={L('Ad', 'Name', '名称')}>
            <TextInput value={loop.name} onChange={(v) => setLoop({ name: v })} />
          </Field>
          <Field label={L('Kapsam', 'Scope', '范围')}>
            <Select value={loop.scope} onChange={(v) => setLoop({ scope: v as DesignGraph['scope'] })} options={SCOPES.map((s) => ({ value: s.value, label: `${s.label} (${s.hint})` }))} />
          </Field>
          <Field label={L('Neden eğlenceli / neyi besliyor', 'Why it is fun / what it feeds', '为什么好玩，以及它支撑什么')} wide>
            <TextArea rows={2} value={loop.description} onChange={(v) => setLoop({ description: v })} />
          </Field>
        </div>
      </section>
      <div className="loop-canvas">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          onPaneClick={() => (setSelNode(''), setSelEdge(''))}
          fitView
          colorMode="dark"
          deleteKeyCode={['Delete']}
        >
          <Background gap={20} />
          <Controls showInteractive={false} />
        </ReactFlow>
        <div className="loop-tools">
          <button className="btn ghost" onClick={addNode}>
            {L('+ Adım', '+ Step', '+ 步骤')}
          </button>
          <button className="btn ghost" onClick={() => setLoop({ nodes: circleLayout(loop.nodes) })} title={L('Düğümleri çembere diz', 'Arrange nodes in a circle', '把节点排成圆形')}>
            {L('◯ Diz', '◯ Arrange', '◯ 排列')}
          </button>
          <button
            className="btn ghost danger"
            onClick={async () => (await confirmDialog({ title: L(`“${loop.name}” silinsin mi?`, `Delete “${loop.name}”?`, `删除“${loop.name}”吗？`), danger: true })) && onDelete()}
          >
            {L('Döngüyü sil', 'Delete loop', '删除循环')}
          </button>
        </div>
      </div>
      <section className="card loop-inspector">
        {node ? (
          <div className="grid2">
            <Field label={L('Adım', 'Step', '步骤')}>
              <TextInput value={node.label} onChange={(v) => setNode({ label: v })} />
            </Field>
            <Field label={L('Tür', 'Type', '类型')}>
              <Select value={node.type} onChange={(v) => setNode({ type: v as DesignNodeType })} options={NODE_TYPES.map((t) => ({ value: t.value, label: t.label }))} />
            </Field>
            <Field label={L('Ayrıntı (kurallar, sayılar, his)', 'Detail (rules, numbers, feel)', '细节（规则、数值、手感）')} wide>
              <TextArea rows={2} value={node.note} onChange={(v) => setNode({ note: v })} />
            </Field>
          </div>
        ) : edge ? (
          <Field
            label={L('Geçiş koşulu', 'Transition condition', '过渡条件')}
            help={L('Ör. “görev tamamlanınca”, “yakıt bitince”', 'E.g. “when the mission is done”, “when fuel runs out”', '例如“任务完成时”“燃料耗尽时”')}
          >
            <TextInput value={edge.label} onChange={(v) => setLoop({ edges: loop.edges.map((e) => (e.id === edge.id ? { ...e, label: v } : e)) })} />
          </Field>
        ) : (
          <p className="muted small">
            {L(
              'Bir adıma ya da oka tıklayın. Adımları bağlamak için alt noktadan sürükleyin; silmek için Delete.',
              'Click a step or an arrow. Drag from the bottom dot to connect steps; press Delete to remove.',
              '单击步骤或箭头。从底部的圆点拖动即可连接步骤；按 Delete 键删除。'
            )}
          </p>
        )}
      </section>
    </div>
  )
}

function pos(nodes: Node[], id: string): { x: number; y: number } {
  const n = nodes.find((x) => x.id === id)
  return n ? { x: Math.round(n.position.x), y: Math.round(n.position.y) } : { x: 0, y: 0 }
}

// ---------------------------------------------------------------------------
// Hikâye

function StoryTab({ d, set }: { d: GameDesign; set: SetFn }) {
  const st = d.story
  const setStory = (patch: Partial<GameDesign['story']>) => set({ story: { ...st, ...patch } })
  const setAct = (i: number, patch: Partial<GameDesign['story']['acts'][number]>) => setStory({ acts: st.acts.map((a, j) => (j === i ? { ...a, ...patch } : a)) })
  const setChr = (i: number, patch: Partial<GameDesign['story']['characters'][number]>) => setStory({ characters: st.characters.map((c, j) => (j === i ? { ...c, ...patch } : c)) })
  const addAct = () =>
    setStory({ acts: [...st.acts, { id: newId('act'), title: L(`${st.acts.length + 1}. Perde`, `Act ${st.acts.length + 1}`, `第 ${st.acts.length + 1} 幕`), summary: '', beats: [] }] })
  const addChr = () => setStory({ characters: [...st.characters, { id: newId('chr'), name: '', role: '', description: '', arc: '' }] })
  return (
    <>
      <Fold
        id="design.premise"
        icon="quill"
        title={L('Öncül', 'Premise', '故事前提')}
        desc={L('Hikâyenin özü ve temaları', 'The heart of the story and its themes', '故事的核心及其主题')}
        progress={filled([st.premise, st.themes])}
        preview={st.premise || st.themes.join(', ')}
      >
        <div className="grid2 loose">
          <Field label={L('Hikâyenin özü', 'The heart of the story', '故事核心')} wide>
            <TextArea rows={3} value={st.premise} onChange={(v) => setStory({ premise: v })} />
          </Field>
          <Field label={L('Temalar (virgülle)', 'Themes (comma separated)', '主题（用逗号分隔）')} wide>
            <TextInput
              value={st.themes.join(', ')}
              onChange={(v) =>
                setStory({
                  themes: v
                    .split(',')
                    .map((x) => x.trim())
                    .filter(Boolean)
                })
              }
            />
          </Field>
        </div>
      </Fold>
      <Fold
        id="design.acts"
        icon="list"
        title={L('Perdeler ve olay örgüsü', 'Acts and plot', '幕与情节')}
        desc={L('Her perdenin özeti ve sıradaki olaylar', 'Each act’s summary and its events in order', '每一幕的梗概和按顺序排列的事件')}
        preview={st.acts.length ? st.acts.map((a) => a.title).join(' · ') : L('Henüz perde yok', 'No acts yet', '还没有幕')}
        actions={
          <button className="btn ghost" onClick={addAct}>
            <Icon name="plus" size={14} /> {L('Perde', 'Act', '幕')}
          </button>
        }
      >
        {st.acts.length === 0 && (
          <div className="fold-empty">
            <p>
              {L(
                'Henüz perde yok. Yukarıdan yapay zekâya yazdırın ya da elle ekleyin.',
                'No acts yet. Have the AI write them above, or add one by hand.',
                '还没有幕。请在上方让 AI 编写，或手动添加。'
              )}
            </p>
            <button className="btn" onClick={addAct}>
              <Icon name="plus" size={14} /> {L('İlk perdeyi ekle', 'Add the first act', '添加第一幕')}
            </button>
          </div>
        )}
        {st.acts.map((a, i) => (
          <div key={a.id} className="design-block">
            <div className="design-row">
              <input className="input" style={{ width: 220, fontWeight: 600 }} value={a.title} onChange={(e) => setAct(i, { title: e.target.value })} />
              <input className="input" style={{ flex: 1 }} value={a.summary} placeholder={L('Özet', 'Summary', '摘要')} onChange={(e) => setAct(i, { summary: e.target.value })} />
              <button className="btn ghost" title={L('Sil', 'Delete', '删除')} onClick={() => setStory({ acts: st.acts.filter((_, j) => j !== i) })}>
                ✕
              </button>
            </div>
            <TextArea
              rows={Math.max(3, a.beats.length + 1)}
              value={a.beats.join('\n')}
              onChange={(v) => setAct(i, { beats: lines(v) })}
              placeholder={L('Olaylar, sırayla (her satıra bir)', 'Events in order (one per line)', '按顺序排列的事件（每行一项）')}
            />
          </div>
        ))}
      </Fold>
      <Fold
        id="design.characters"
        icon="user"
        title={L('Karakterler', 'Characters', '角色')}
        desc={L('Kim, hangi rolde, baştan sona nasıl değişiyor', 'Who, in which role, and how they change from start to end', '是谁、担任什么角色，以及从开头到结尾如何变化')}
        preview={st.characters.length ? st.characters.map((c) => c.name || '—').join(' · ') : L('Henüz karakter yok', 'No characters yet', '暂无角色')}
        actions={
          <button className="btn ghost" onClick={addChr}>
            <Icon name="plus" size={14} /> {L('Karakter', 'Character', '角色')}
          </button>
        }
      >
        {st.characters.length === 0 && (
          <div className="fold-empty">
            <p>{L('Henüz karakter yok.', 'No characters yet.', '还没有角色。')}</p>
            <button className="btn" onClick={addChr}>
              <Icon name="plus" size={14} /> {L('İlk karakteri ekle', 'Add the first character', '添加第一个角色')}
            </button>
          </div>
        )}
        {st.characters.map((c, i) => (
          <div key={c.id} className="design-block">
            <div className="design-row">
              <input className="input" style={{ width: 180, fontWeight: 600 }} value={c.name} placeholder={L('Ad', 'Name', '名称')} onChange={(e) => setChr(i, { name: e.target.value })} />
              <input className="input" style={{ width: 180 }} value={c.role} placeholder={L('Rol', 'Role', '角色')} onChange={(e) => setChr(i, { role: e.target.value })} />
              <input className="input" style={{ flex: 1 }} value={c.description} placeholder={L('Tanım', 'Description', '描述')} onChange={(e) => setChr(i, { description: e.target.value })} />
              <button className="btn ghost" title={L('Sil', 'Delete', '删除')} onClick={() => setStory({ characters: st.characters.filter((_, j) => j !== i) })}>
                ✕
              </button>
            </div>
            <input className="input" value={c.arc} placeholder={L('Gelişim (başta → sonda)', 'Arc (start → end)', '角色弧线（开头 → 结尾）')} onChange={(e) => setChr(i, { arc: e.target.value })} />
          </div>
        ))}
      </Fold>
    </>
  )
}

// ---------------------------------------------------------------------------
// Arayüz ekranları

function ScreensTab({ d, set }: { d: GameDesign; set: SetFn }) {
  const [sel, setSel] = useState(d.screens[0]?.id ?? '')
  const { project } = useStore()
  const plan = useMemo(() => (project ? umgPlan({ ...project, design: d }) : null), [project, d])
  const [device, setDevice] = useState<PreviewDevice | null>(null)
  const dev: PreviewDevice = device ?? (plan?.mobile ? 'phone' : 'pc')
  const s = d.screens.find((x) => x.id === sel)
  const setScreen = (patch: Partial<UiScreen>) => set({ screens: d.screens.map((x) => (x.id === sel ? { ...x, ...patch } : x)) })
  const layout = screenLayout(d.screens)
  const nodes: Node[] = d.screens.map((x) => ({
    id: x.id,
    position: layout[x.id],
    data: { label: `${x.layer === 'hud' ? '▣ ' : x.layer === 'popup' ? '◫ ' : '☰ '}${x.name}` },
    selected: x.id === sel,
    className: 'screen-node'
  }))
  const edges: Edge[] = d.screens.flatMap((x) => x.next.map((n) => ({ id: `${x.id}-${n}`, source: x.id, target: n, markerEnd: { type: MarkerType.ArrowClosed } })))
  const add = () => {
    const n: UiScreen = { id: newId('scr'), name: L('Yeni ekran', 'New screen', '新界面'), purpose: '', when: '', layer: 'menu', widgets: [], next: [] }
    set({ screens: [...d.screens, n] })
    setSel(n.id)
  }
  return (
    <div className="screens">
      <section className="card screen-flow">
        <div className="row between">
          <h2>{L('Ekran akışı', 'Screen flow', '界面流程')}</h2>
          <button className="btn ghost" onClick={add}>
            {L('+ Ekran', '+ Screen', '+ 界面')}
          </button>
        </div>
        <div className="screen-canvas">
          <ReactFlowProvider>
            <ReactFlow nodes={nodes} edges={edges} onNodeClick={(_, n) => setSel(n.id)} fitView colorMode="dark" nodesDraggable={false} nodesConnectable={false}>
              <Background gap={20} />
            </ReactFlow>
          </ReactFlowProvider>
        </div>
      </section>
      {s ? (
        <section className="card">
          <div className="row between">
            <h2>{s.name}</h2>
            <button
              className="btn ghost danger"
              onClick={async () =>
                (await confirmDialog({
                  title: L(`“${s.name}” silinsin mi?`, `Delete “${s.name}”?`, `删除“${s.name}”吗？`),
                  message: L('Bu ekrana giden bağlantılar da kaldırılır.', 'Links leading to this screen are removed too.', '通往这个界面的链接也会一并移除。'),
                  danger: true
                })) && set({ screens: d.screens.filter((x) => x.id !== s.id).map((x) => ({ ...x, next: x.next.filter((n) => n !== s.id) })) })
              }
            >
              {L('Sil', 'Delete', '删除')}
            </button>
          </div>
          <div className="grid2">
            <Field label={L('Ad', 'Name', '名称')}>
              <TextInput value={s.name} onChange={(v) => setScreen({ name: v })} />
            </Field>
            <Field label={L('Katman', 'Layer', '层级')}>
              <Select
                value={s.layer}
                onChange={(v) => setScreen({ layer: v as UiScreen['layer'] })}
                options={[
                  { value: 'hud', label: L('HUD (oyunun üstünde)', 'HUD (over the game)', 'HUD（叠加在游戏画面上）') },
                  { value: 'menu', label: L('Menü (tam ekran)', 'Menu (full screen)', '菜单（全屏）') },
                  { value: 'popup', label: L('Açılır pencere', 'Popup', '弹窗') }
                ]}
              />
            </Field>
            <Field label={L('Amaç', 'Purpose', '用途')} wide>
              <TextInput value={s.purpose} onChange={(v) => setScreen({ purpose: v })} />
            </Field>
            <Field label={L('Ne zaman görünür', 'When it shows', '何时显示')} wide>
              <TextInput
                value={s.when}
                onChange={(v) => setScreen({ when: v })}
                placeholder={L('Ör. Esc ile, sürüş sırasında, görev bitince', 'E.g. on Esc, while driving, when a mission ends', '例如：按 Esc 时、驾驶途中、任务结束时')}
              />
            </Field>
          </div>
          <div className="row between" style={{ marginTop: 10 }}>
            <h3 style={{ margin: 0 }}>{L('Öğeler', 'Elements', '元素')}</h3>
            <button className="btn ghost" onClick={() => setScreen({ widgets: [...s.widgets, { type: 'text', label: '', binding: '' }] })}>
              {L('+ Öğe', '+ Element', '+ 元素')}
            </button>
          </div>
          {s.widgets.map((w, i) => (
            <div key={i} className="design-row">
              <div style={{ width: 120 }}>
                <Select value={w.type} onChange={(v) => setScreen({ widgets: s.widgets.map((x, j) => (j === i ? { ...x, type: v as UiWidgetType } : x)) })} options={WIDGETS} />
              </div>
              <input
                className="input"
                style={{ flex: 1 }}
                value={w.label}
                placeholder={L('Etiket', 'Label', '标签')}
                onChange={(e) => setScreen({ widgets: s.widgets.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })}
              />
              <input
                className="input"
                style={{ width: 220 }}
                value={w.binding}
                placeholder={L('Veri (ör. Player.Health)', 'Data (e.g. Player.Health)', '数据（例如 Player.Health）')}
                onChange={(e) => setScreen({ widgets: s.widgets.map((x, j) => (j === i ? { ...x, binding: e.target.value } : x)) })}
              />
              <button className="btn ghost" title={L('Sil', 'Delete', '删除')} onClick={() => setScreen({ widgets: s.widgets.filter((_, j) => j !== i) })}>
                ✕
              </button>
            </div>
          ))}
          <h3>{L('Geçişler', 'Transitions', '跳转')}</h3>
          <div className="row wrap" style={{ gap: 6 }}>
            {d.screens
              .filter((x) => x.id !== s.id)
              .map((x) => {
                const on = s.next.includes(x.id)
                return (
                  <button key={x.id} className={`chip ${on ? 'accent' : ''}`} onClick={() => setScreen({ next: on ? s.next.filter((n) => n !== x.id) : [...s.next, x.id] })}>
                    {on ? '→ ' : '+ '}
                    {x.name}
                  </button>
                )
              })}
          </div>
          {plan && plan.screens.some((x) => x.id === s.id) && (
            <>
              <h3>{L('Önizleme', 'Preview', '预览')}</h3>
              <div className="sp-tools">
                {(Object.keys(DEVICES) as PreviewDevice[]).map((k) => (
                  <button key={k} className={`chip ${dev === k ? 'accent' : ''}`} onClick={() => setDevice(k)}>
                    {DEVICES[k].label}
                  </button>
                ))}
                <Tip
                  text={L(
                    'Unreal’ın kuracağı yerleşim: HUD öğeleri köşelerde, menüler ortada. Unreal arayüzü kısa kenarı 1080 birim sayar; yatay telefonda bu ~6,5 cm’dir. Kesikli çizgi güvenli alan (çentik, yuvarlak köşe, alt çubuk).',
                    'The layout Unreal will build: HUD items in the corners, menus in the center. Unreal counts the short side of the screen as 1080 units; on a phone held sideways that is ~6.5 cm. The dashed line is the safe area (notch, rounded corners, home bar).',
                    'Unreal 构建后的布局：HUD 元素位于四角，菜单居中。Unreal 把屏幕短边按 1080 个单位计算，横持手机时约为 6.5 厘米。虚线为安全区域（刘海、圆角、底部横条）。'
                  )}
                />
              </div>
              <ScreenPreview plan={plan} screen={plan.screens.find((x) => x.id === s.id)!} device={dev} />
              {(() => {
                const m = previewMeasures(
                  plan,
                  plan.screens.find((x) => x.id === s.id)!,
                  dev
                )
                const small = dev !== 'pc' && (m.textMm < 1.6 || (m.buttonMm !== null && m.buttonMm < 7))
                return (
                  <p className={`sp-note ${small ? 'warn' : 'muted'}`}>
                    {L(`Bu cihazda en küçük yazı ≈ ${m.textMm.toFixed(1)} mm`, `On this device the smallest text is ≈ ${m.textMm.toFixed(1)} mm`, `在此设备上，最小文字约 ${m.textMm.toFixed(1)} mm`)}
                    {m.buttonMm !== null && L(`, düğme yüksekliği ≈ ${m.buttonMm.toFixed(1)} mm`, `, buttons are ≈ ${m.buttonMm.toFixed(1)} mm tall`, `，按钮高度约 ${m.buttonMm.toFixed(1)} mm`)}
                    {small &&
                      (plan.mobile
                        ? L(' (parmakla basmak için küçük)', ' (small for a finger)', '（用手指点按偏小）')
                        : L(
                            '. Ekranlar PC ölçeğinde kurulur: telefonda okumak ve basmak zor. Proje Kitabı → Teknik → Hedef platform: Mobil.',
                            '. Screens are built at PC scale: hard to read and tap on a phone. Project Bible → Technical → Target platform: Mobile.',
                            '。界面按 PC 尺寸构建，在手机上阅读和点按会比较困难。项目设定集 → 技术规范 → 目标平台：移动端。'
                          ))}
                  </p>
                )
              })()}
            </>
          )}
        </section>
      ) : (
        <section className="card">
          <p className="muted">{L('Bir ekran seçin ya da yapay zekâya arayüzü oluşturtun.', 'Select a screen or have the AI create the UI.', '请选择一个界面，或让 AI 生成界面。')}</p>
        </section>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Unreal

function UnrealTab({ d, toast }: { d: GameDesign; toast: (m: string, kind?: 'ok' | 'error') => void }) {
  const { project } = useStore()
  const [status, setStatus] = useState<{ remote: { projectName: string; engineVersion: string }[]; mcp: boolean; python: string } | null>(null)
  const check = async () => {
    try {
      setStatus(await window.forge.ueStatus())
    } catch (e) {
      toast((e as Error).message, 'error')
    }
  }
  const counts = L(
    `${d.loops.length} döngü · ${d.story.acts.length} perde · ${d.story.characters.length} karakter · ${d.screens.length} ekran`,
    `${d.loops.length} loops · ${d.story.acts.length} acts · ${d.story.characters.length} characters · ${d.screens.length} screens`,
    `${d.loops.length} 个循环 · ${d.story.acts.length} 幕 · ${d.story.characters.length} 个角色 · ${d.screens.length} 个界面`
  )
  return (
    <>
      <section className="card">
        <h2>{L('Bağlantı', 'Connection', '连接')}</h2>
        <div className="row" style={{ gap: 10 }}>
          <AsyncButton className="primary" onClick={check}>
            {L('Unreal’ı kontrol et', 'Check Unreal', '检查 Unreal')}
          </AsyncButton>
          {status && (
            <span className="muted">
              {status.remote.length ? `Remote Execution: ${status.remote.map((n) => `${n.projectName} (UE ${n.engineVersion})`).join(', ')} · ` : ''}
              {status.mcp ? L('MCP bağlı', 'MCP connected', 'MCP 已连接') + (status.python ? ` · Python: ${status.python}` : '') : L('MCP yok', 'no MCP', '无 MCP')}
              {!status.remote.length && !status.mcp && L(' — Unreal Editor açık değil', ' — Unreal Editor is not open', ' — Unreal Editor 未打开')}
            </span>
          )}
        </div>
      </section>
      <section className="card">
        <CardHead
          title={L('Unreal’daki yapay zekâya öğret', 'Teach the AI in Unreal', '把设计教给 Unreal 中的 AI')}
          sub={L(
            'Tasarım ve asset kuralları Unreal’a Agent Skill olarak yazılır.',
            'The design and asset rules are written into Unreal as an Agent Skill.',
            '设计和资产规则会以智能体技能的形式写入 Unreal。'
          )}
          info={L(
            'Oyunun tasarımı ve AssetForge’un asset kuralları (klasörler, adlandırma, araç kurulumu, ezilme hedefleri, optimizasyon) Unreal’a Agent Skill olarak yazılır. Unreal MCP’ye bağlanan her yapay zekâ oyuna bir şey eklerken, UI kurarken ya da içe aktarılan asset’leri optimize ederken bunları kullanır. Tasarım değişince yeniden gönderin.',
            'The game design and AssetForge’s asset rules (folders, naming, vehicle setup, crush targets, optimization) are written into Unreal as an Agent Skill. Any AI connected to Unreal MCP uses them when it adds something to the game, builds UI or optimizes imported assets. Send again when the design changes.',
            '游戏设计与造物工坊的资产规则（文件夹、命名、车辆设置、碰撞变形部件、优化）会以智能体技能的形式写入 Unreal。任何连接到 Unreal MCP 的 AI 在向游戏添加内容、构建界面或优化导入资产时都会用到这些规则。设计有变更后请重新发送。'
          )}
        >
          <AsyncButton
            className="primary"
            onClick={async () => {
              try {
                const done = await window.forge.design.teachUe(project!)
                toast(L(`Unreal’a öğretildi: ${done.join(' · ')}`, `Taught to Unreal: ${done.join(' · ')}`, `已教给 Unreal：${done.join(' · ')}`), 'ok')
              } catch (e) {
                toast((e as Error).message, 'error')
              }
            }}
          >
            {L('Unreal’a gönder', 'Send to Unreal', '发送到 Unreal')}
          </AsyncButton>
        </CardHead>
      </section>
      <UmgCard d={d} toast={toast} />
      <section className="card">
        <CardHead
          title={L('Tasarım dokümanı', 'Design document', '设计文档')}
          sub={counts}
          info={L(
            'Tüm tasarım tek bir Markdown GDD’ye yazılır (döngüler mermaid akış şeması olarak).',
            'The whole design is written to one Markdown GDD (loops as mermaid flowcharts).',
            '整份设计会写入一个 Markdown GDD（循环以 mermaid 流程图呈现）。'
          )}
        >
          <AsyncButton
            onClick={async () => {
              const f = await window.forge.design.exportMd(project!)
              toast(L(`GDD yazıldı: ${f}`, `GDD written: ${f}`, `GDD 已写入：${f}`), 'ok')
              await window.forge.openPath(f)
            }}
          >
            {L('GDD’yi dışa aktar ve aç', 'Export and open the GDD', '导出并打开 GDD')}
          </AsyncButton>
        </CardHead>
      </section>
    </>
  )
}
