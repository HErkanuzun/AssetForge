// SPDX-License-Identifier: AGPL-3.0-only
// Oyun Verisi: eşyalar, düşmanlar, görevler ve diyalog. Asset listesinden / Evren'den başlangıç verisi, yapay zekâ ile
// yazma ve dengeleme, tutarlılık uyarıları, CSV / JSON ve Unreal'a (Data Asset + StringTable) aktarım.
import { DesktopNote, isCloudMode } from '../cloud/DesktopNote'
import { CardHead, PageHead, Tip, confirmDialog } from '../components/overlay'
import { Icon } from '../components/icons'
import { useMemo, useState } from 'react'
import {
  BEHAVIOR_LABEL,
  DIALOGUE_EVENTS,
  GAMEPLAY_BLUEPRINTS,
  gameDataSummary,
  ITEM_TYPE_LABEL,
  mergeGameData,
  normalizeGameData,
  seedGameData,
  slugId,
  TABLE_LABEL,
  validateGameData
} from '../../../shared/gamedata'
import type { DialogueLine, EnemyBehavior, GameData, GameDataTable, GameEnemy, GameItem, GameQuest, ItemType, ObjectiveType, Rarity } from '../../../shared/types'
import { AsyncButton, Field, Select, TextInput } from '../components/ui'
import { useStore } from '../store'

import { L } from '../../../shared/i18n'
import { sliceMapPath, type SliceResult } from '../../../shared/slice'
import { DialogueMap } from '../components/gamedata/DialogueMap'
import { engineFor, engineOptions } from '../needs'
type Engine = 'api' | 'claude-code' | 'codex'
const TABLES: GameDataTable[] = ['items', 'enemies', 'quests', 'dialogue']
const opts = <T extends string>(m: Record<T, string>) => (Object.keys(m) as T[]).map((k) => ({ value: k, label: m[k] }))
const RARITY: Record<Rarity, string> = {
  common: L('Sıradan', 'Common', '常见'),
  uncommon: L('Nadir olmayan', 'Uncommon', '不常见'),
  rare: L('Nadir', 'Rare', '稀有'),
  epic: L('Destansı', 'Epic', '史诗'),
  legendary: L('Efsanevi', 'Legendary', '传奇')
}
const OBJECTIVE: Record<ObjectiveType, string> = {
  kill: L('Yen', 'Defeat', '击败'),
  collect: L('Topla', 'Collect', '收集'),
  talk: L('Konuş', 'Talk', '对话'),
  reach: L('Ulaş', 'Reach', '到达'),
  use: L('Kullan', 'Use', '使用')
}

/** Kayıtlı motor; bu bilgisayarda hazır değilse hazır olan ilki */
function pref(): Engine {
  try {
    return engineFor((localStorage.getItem('forge.gamedata.engine') as Engine) || 'claude-code')
  } catch {
    return engineFor('claude-code')
  }
}

const num = (v: string) => (Number.isFinite(Number(v)) ? Number(v) : 0)
const list = (v: string) =>
  v
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)

/** Küçük satır içi girişler (tabloda yer kaplamasın) */
function Cell({ value, onChange, w, type }: { value: string | number; onChange: (v: string) => void; w?: number; type?: string }) {
  return <input className="gd-in" style={w ? { width: w } : undefined} type={type ?? 'text'} value={value} onChange={(e) => onChange(e.target.value)} />
}
function Pick({ value, onChange, options, w }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; w?: number }) {
  return (
    <select className="gd-in" style={w ? { width: w } : undefined} value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  )
}

export default function GameDataPage() {
  const { project, update, toast, saveNow } = useStore()
  const [tab, setTab] = useState<GameDataTable>('items')
  const [dlgView, setDlgView] = useState<'list' | 'map'>(() => (localStorage.getItem('forge.gamedata.dialogue') === 'list' ? 'list' : 'map'))
  const [engine, setEngine] = useState<Engine>(pref)
  const [text, setText] = useState('')
  const [aiTables, setAiTables] = useState<Set<GameDataTable>>(new Set(TABLES))
  const [sliceStart, setSliceStart] = useState(false)
  const [slice, setSlice] = useState<SliceResult | null>(null)
  const data = useMemo(() => normalizeGameData(project?.gameData), [project?.gameData])
  const issues = useMemo(() => (project ? validateGameData(data, project.assets) : []), [project, data])
  if (!project) return null

  const set = (fn: (d: GameData) => GameData) => update((p) => ({ ...p, gameData: { ...fn(normalizeGameData(p.gameData)), updatedAt: Date.now() } }))
  const row =
    <K extends GameDataTable>(k: K) =>
    (id: string, patch: Partial<GameData[K][number]>) =>
      set((d) => ({ ...d, [k]: (d[k] as { id: string }[]).map((x) => (x.id === id ? { ...x, ...patch } : x)) }))
  const remove = (k: GameDataTable, id: string) => set((d) => ({ ...d, [k]: (d[k] as { id: string }[]).filter((x) => x.id !== id) }))
  const rename = (k: GameDataTable, id: string, v: string) => {
    const nid = slugId(v)
    if (nid === id || (data[k] as { id: string }[]).some((x) => x.id === nid)) return
    row(k)(id, { id: nid } as never)
  }

  const assetOpts = (kinds: string[]) => [{ value: '', label: '—' }, ...project.assets.filter((a) => kinds.includes(a.kind) && !a.parentId).map((a) => ({ value: a.id, label: a.name }))]
  const regionOpts = [{ value: '', label: L('Her yer', 'Anywhere', '任意地点') }, ...(project.world?.regions ?? []).map((r) => ({ value: r.id, label: r.name }))]
  const itemOpts = data.items.map((i) => ({ value: i.id, label: i.name }))
  const lineOpts = [{ value: '', label: L('— (biter)', '— (ends)', '—（结束）') }, ...data.dialogue.map((l) => ({ value: l.id, label: `${l.id}` }))]
  const questOpts = [{ value: '', label: '—' }, ...data.quests.map((q) => ({ value: q.id, label: q.title }))]

  const seed = () => {
    const add = seedGameData(project)
    const n = TABLES.reduce((s, t) => s + add[t].length, 0)
    if (!n) return toast(L('Asset listesinden eklenecek yeni satır yok', 'No new rows to add from the asset list', '资产列表中没有可添加的新行'), 'ok')
    set((d) => mergeGameData(d, add))
    toast(L(`${gameDataSummary(add)} eklendi`, `Added ${gameDataSummary(add)}`, `已添加 ${gameDataSummary(add)}`), 'ok')
  }

  const generate = async () => {
    toast(L('Oyun verisi yazılıyor… (1-4 dk)', 'Writing game data… (1-4 min)', '正在编写游戏数据…（1–4 分钟）'))
    try {
      const r = await window.forge.gameData.generate(project, [...aiTables], text, engine)
      update((p) => ({ ...p, gameData: r.data }))
      toast(L(`Hazır: ${gameDataSummary(r.data)}`, `Done: ${gameDataSummary(r.data)}`, `完成：${gameDataSummary(r.data)}`) + (r.usd ? ` ($${r.usd.toFixed(3)})` : ''), 'ok')
    } catch (e) {
      toast((e as Error).message, 'error')
    }
  }

  const newRow = () => {
    const used = new Set((data[tab] as { id: string }[]).map((x) => x.id))
    let id = `new_${tab}`
    for (let n = 2; used.has(id); n++) id = `new_${tab}_${n}`
    const blank: Record<GameDataTable, GameItem | GameEnemy | GameQuest | DialogueLine> = {
      items: { id, name: L('Yeni eşya', 'New item', '新物品'), type: 'misc', rarity: 'common', description: '', value: 1, weight: 0.5, maxStack: 1, damage: 0, armor: 0, heal: 0 },
      enemies: { id, name: L('Yeni düşman', 'New enemy', '新敌人'), description: '', region: '', level: 1, health: 50, damage: 8, speed: 350, xp: 20, behavior: 'melee', drops: [] },
      quests: { id, title: L('Yeni görev', 'New quest', '新任务'), summary: '', region: '', giver: '', objectives: [], rewardXp: 50, rewardGold: 25, rewardItems: [], requires: '', dialogue: '' },
      dialogue: { id, speaker: '', text: '', next: '', choices: [], quest: '', event: '' }
    }
    set((d) => ({ ...d, [tab]: [...(d[tab] as unknown[]), blank[tab]] }))
  }

  const tabIssues = issues.filter((x) => x.table === tab)

  return (
    <div className="page">
      <PageHead
        icon={<Icon name="list" size={22} />}
        title={L('Oyun Verisi', 'Game Data', '游戏数据')}
        lead={L('Eşyalar, düşmanlar, görevler ve diyalog', 'Items, enemies, quests and dialogue', '物品、敌人、任务与对话')}
        info={L(
          'Unreal’a her tablo için bir veri sınıfı (PrimaryDataAsset) ve satır başına bir Data Asset olarak kurulur; diyalog metinleri yerelleştirilebilir bir StringTable’a yazılır. Mesh, ikon ve ses alanları içe aktarılmış asset’lere bağlanır.',
          'In Unreal, each table becomes a data class (PrimaryDataAsset) with one Data Asset per row; dialogue text goes into a localizable StringTable. Mesh, icon and sound fields link to imported assets.',
          '在 Unreal 中，每个表格会变成一个数据类（PrimaryDataAsset），每行对应一个 Data Asset；对话文本会写入可本地化的 StringTable。网格体、图标和声音字段会链接到已导入的资产。'
        )}
      >
        <button
          className="btn ghost"
          onClick={seed}
          title={L(
            'Silahlar ve eşya modelleri → eşyalar, yaratıklar → düşmanlar, her bölgeye bir görev ve konuşması',
            'Weapons and item models → items, creatures → enemies, one quest with dialogue per region',
            '武器和物品模型 → 物品，生物 → 敌人，每个区域生成一个带对话的任务'
          )}
        >
          {L('Asset’lerden doldur', 'Fill from assets', '从资产中填充')}
        </button>
        <AsyncButton
          className="ghost"
          onClick={async () => {
            const dir = await window.forge.gameData.exportFiles(project)
            toast(L(`CSV ve JSON yazıldı: ${dir}`, `CSV and JSON written: ${dir}`, `已写入 CSV 和 JSON：${dir}`), 'ok')
          }}
        >
          CSV / JSON
        </AsyncButton>
        <AsyncButton
          className="primary"
          disabled={!TABLES.some((t) => data[t].length)}
          title={L(
            'Açık Unreal projesine veri sınıfları, Data Asset’ler ve StringTable kurar',
            'Builds data classes, Data Assets and a StringTable in the open Unreal project',
            '在打开的 Unreal 项目中构建数据类、Data Asset 和 StringTable'
          )}
          onClick={async () => {
            await saveNow()
            const r = await window.forge.gameData.exportUe(project)
            const made = r.tables.map((t) => `${TABLE_LABEL[t.key as GameDataTable]} ${t.created + t.updated}`).join(', ')
            const missing = r.tables.flatMap((t) => t.missing_refs)
            toast(
              L(
                `Unreal’a aktarıldı (${r.root}): ${made}${missing.length ? ` · bulunamayan asset: ${missing.slice(0, 4).join(', ')}${missing.length > 4 ? '…' : ''} (önce asset’i Unreal’a aktarın)` : ''}${r.errors.length ? ` · hata: ${r.errors[0]}` : ''}`,
                `Exported to Unreal (${r.root}): ${made}${missing.length ? ` · assets not found: ${missing.slice(0, 4).join(', ')}${missing.length > 4 ? '…' : ''} (import the asset into Unreal first)` : ''}${r.errors.length ? ` · error: ${r.errors[0]}` : ''}`,
                `已导出到 Unreal（${r.root}）：${made}${missing.length ? ` · 未找到资产：${missing.slice(0, 4).join(', ')}${missing.length > 4 ? '…' : ''}（请先将资产导入 Unreal）` : ''}${r.errors.length ? ` · 错误：${r.errors[0]}` : ''}`
              ),
              r.errors.length ? 'error' : 'ok'
            )
          }}
        >
          {L('Unreal’a aktar', 'Export to Unreal', '导出到 Unreal')}
        </AsyncButton>
      </PageHead>

      {isCloudMode() && <DesktopNote title={L('Yapay zekâ ile yazma ve dengeleme masaüstünde', 'Writing and balancing with AI is in the desktop app', '用 AI 编写和平衡数据仅在桌面应用中提供')} />}
      <section className="card" hidden={isCloudMode()}>
        <div className="row" style={{ gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 260 }}>
            <Field label={L('Yapay zekâ ile yaz / dengele', 'Write / balance with AI', '用 AI 编写 / 平衡')}>
              <TextInput
                value={text}
                onChange={setText}
                placeholder={L(
                  'ör. ikinci bölgeye bir boss ve onu yenmek için anahtar arayan bir yan görev ekle',
                  'e.g. add a boss to the second region and a side quest to find the key that beats it',
                  '例如：在第二个区域添加一个 Boss，再加一个支线任务，寻找击败它所需的钥匙'
                )}
              />
            </Field>
          </div>
          <div className="row" style={{ gap: 6 }}>
            {TABLES.map((t) => (
              <label key={t} className="chip">
                <input
                  type="checkbox"
                  checked={aiTables.has(t)}
                  onChange={(e) =>
                    setAiTables((s) => {
                      const n = new Set(s)
                      if (e.target.checked) n.add(t)
                      else n.delete(t)
                      return n
                    })
                  }
                />{' '}
                {TABLE_LABEL[t]}
              </label>
            ))}
          </div>
          <div style={{ width: 220 }}>
            <Field label={L('Motor', 'Engine', '引擎')}>
              <Select
                value={engine}
                onChange={(v) => {
                  setEngine(v as Engine)
                  try {
                    localStorage.setItem('forge.gamedata.engine', v)
                  } catch {
                    /* tercih saklanamadı */
                  }
                }}
                options={engineOptions()}
              />
            </Field>
          </div>
          <AsyncButton className="primary" disabled={!aiTables.size} onClick={generate}>
            ✨ {L('Yaz', 'Write', '编写')}
          </AsyncButton>
        </div>
        <p className="field-help ai-help">
          {L(
            'Proje Kitabı, tasarım, hikâye, Evren ve asset listesi bağlam olarak verilir; mevcut satırlar korunur, aynı kimlik güncellenir',
            'The Project Bible, design, story, World and asset list are given as context; existing rows are kept and the same ID is updated',
            '项目设定集、设计、故事、世界和资产列表会作为上下文提供；现有行会保留，相同 ID 的行会更新'
          )}
        </p>
      </section>

      <div className="seg" style={{ marginTop: 12 }}>
        {TABLES.map((t) => (
          <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
            {TABLE_LABEL[t]} ({data[t].length}){issues.some((x) => x.table === t) ? ' ⚠' : ''}
          </button>
        ))}
      </div>
      {tab === 'dialogue' && (
        <div className="seg gd-view" style={{ marginTop: 12, marginLeft: 10 }}>
          {(
            [
              ['map', L('Harita', 'Map', '地图')],
              ['list', L('Liste', 'List', '列表')]
            ] as const
          ).map(([v, label]) => (
            <button
              key={v}
              className={dlgView === v ? 'on' : ''}
              onClick={() => {
                setDlgView(v)
                localStorage.setItem('forge.gamedata.dialogue', v)
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {tabIssues.length > 0 && (
        <section className="card gd-issues">
          {tabIssues.slice(0, 12).map((x, i) => (
            <div key={i} className="small">
              ⚠ <b>{x.id}</b>: {x.message}
            </div>
          ))}
          {tabIssues.length > 12 && (
            <div className="small muted">{L(`… ve ${tabIssues.length - 12} uyarı daha`, `… and ${tabIssues.length - 12} more warnings`, `…另有 ${tabIssues.length - 12} 条警告`)}</div>
          )}
        </section>
      )}

      {tab === 'dialogue' && dlgView === 'map' ? (
        <div style={{ marginTop: 12 }}>
          <DialogueMap
            lines={data.dialogue}
            quests={data.quests}
            onChange={(fn) => set((d) => ({ ...d, dialogue: fn(d.dialogue) }))}
            onRenamed={(from, to) => set((d) => ({ ...d, quests: d.quests.map((q) => (q.dialogue === from ? { ...q, dialogue: to } : q)) }))}
          />
        </div>
      ) : (
        <section className="card gd-wrap">
          {tab === 'items' && (
            <table className="table gd-table">
              <thead>
                <tr>
                  <th>{L('Kimlik', 'ID')}</th>
                  <th>{L('Ad', 'Name', '名称')}</th>
                  <th>{L('Tür', 'Type', '类型')}</th>
                  <th>{L('Nadirlik', 'Rarity', '稀有度')}</th>
                  <th>{L('Değer', 'Value', '价值')}</th>
                  <th>{L('Hasar', 'Damage', '伤害')}</th>
                  <th>{L('Zırh', 'Armor', '护甲')}</th>
                  <th>{L('Şifa', 'Heal', '治疗')}</th>
                  <th>{L('Yığın', 'Stack', '堆叠')}</th>
                  <th>{L('Model', 'Model', '模型')}</th>
                  <th>{L('İkon', 'Icon', '图标')}</th>
                  <th>{L('Açıklama', 'Description', '描述')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {data.items.map((i) => {
                  const u = row('items')
                  return (
                    <tr key={i.id}>
                      <td>
                        <Cell value={i.id} w={120} onChange={(v) => rename('items', i.id, v)} />
                      </td>
                      <td>
                        <Cell value={i.name} w={140} onChange={(v) => u(i.id, { name: v })} />
                      </td>
                      <td>
                        <Pick value={i.type} options={opts(ITEM_TYPE_LABEL)} onChange={(v) => u(i.id, { type: v as ItemType })} />
                      </td>
                      <td>
                        <Pick value={i.rarity} options={opts(RARITY)} onChange={(v) => u(i.id, { rarity: v as Rarity })} />
                      </td>
                      {(['value', 'damage', 'armor', 'heal', 'maxStack'] as const).map((k) => (
                        <td key={k}>
                          <Cell type="number" w={60} value={i[k]} onChange={(v) => u(i.id, { [k]: num(v) })} />
                        </td>
                      ))}
                      <td>
                        <Pick value={i.asset ?? ''} w={130} options={assetOpts(['weapon', 'model'])} onChange={(v) => u(i.id, { asset: v || undefined })} />
                      </td>
                      <td>
                        <Pick value={i.icon ?? ''} w={130} options={assetOpts(['icon', 'ui'])} onChange={(v) => u(i.id, { icon: v || undefined })} />
                      </td>
                      <td>
                        <Cell value={i.description} w={220} onChange={(v) => u(i.id, { description: v })} />
                      </td>
                      <td>
                        <button className="icon-btn" title={L('Sil', 'Delete', '删除')} onClick={() => remove('items', i.id)}>
                          ✕
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}

          {tab === 'enemies' && (
            <table className="table gd-table">
              <thead>
                <tr>
                  <th>{L('Kimlik', 'ID')}</th>
                  <th>{L('Ad', 'Name', '名称')}</th>
                  <th>{L('Bölge', 'Region', '区域')}</th>
                  <th>{L('Davranış', 'Behavior', '行为')}</th>
                  <th>{L('Sv', 'Lv', '等级')}</th>
                  <th>{L('Can', 'Health', '生命值')}</th>
                  <th>{L('Hasar', 'Damage', '伤害')}</th>
                  <th>{L('Hız', 'Speed', '速度')}</th>
                  <th>XP</th>
                  <th>{L('Düşürür', 'Drops', '掉落')}</th>
                  <th>{L('Model', 'Model', '模型')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {data.enemies.map((e) => {
                  const u = row('enemies')
                  return (
                    <tr key={e.id}>
                      <td>
                        <Cell value={e.id} w={120} onChange={(v) => rename('enemies', e.id, v)} />
                      </td>
                      <td>
                        <Cell value={e.name} w={140} onChange={(v) => u(e.id, { name: v })} />
                      </td>
                      <td>
                        <Pick value={e.region} options={regionOpts} onChange={(v) => u(e.id, { region: v })} />
                      </td>
                      <td>
                        <Pick value={e.behavior} options={opts(BEHAVIOR_LABEL)} onChange={(v) => u(e.id, { behavior: v as EnemyBehavior })} />
                      </td>
                      {(['level', 'health', 'damage', 'speed', 'xp'] as const).map((k) => (
                        <td key={k}>
                          <Cell type="number" w={k === 'level' ? 44 : 60} value={e[k]} onChange={(v) => u(e.id, { [k]: num(v) })} />
                        </td>
                      ))}
                      <td>
                        <Cell value={e.drops.join(', ')} w={140} onChange={(v) => u(e.id, { drops: list(v) })} />
                      </td>
                      <td>
                        <Pick value={e.asset ?? ''} w={130} options={assetOpts(['creature', 'character'])} onChange={(v) => u(e.id, { asset: v || undefined })} />
                      </td>
                      <td>
                        <button className="icon-btn" title={L('Sil', 'Delete', '删除')} onClick={() => remove('enemies', e.id)}>
                          ✕
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}

          {tab === 'quests' &&
            data.quests.map((q) => {
              const u = row('quests')
              const setObj = (i: number, patch: Partial<GameQuest['objectives'][number]>) => u(q.id, { objectives: q.objectives.map((o, j) => (j === i ? { ...o, ...patch } : o)) })
              return (
                <div key={q.id} className="gd-block">
                  <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                    <Cell value={q.title} w={200} onChange={(v) => u(q.id, { title: v })} />
                    <Cell value={q.id} w={140} onChange={(v) => rename('quests', q.id, v)} />
                    <Pick value={q.region} options={regionOpts} onChange={(v) => u(q.id, { region: v })} />
                    <span className="small muted">{L('Veren', 'Giver', '发布人')}</span>
                    <Cell value={q.giver} w={140} onChange={(v) => u(q.id, { giver: v })} />
                    <span className="small muted">{L('Ön koşul', 'Requires', '前置任务')}</span>
                    <Pick value={q.requires} options={questOpts.filter((o) => o.value !== q.id)} onChange={(v) => u(q.id, { requires: v })} />
                    <span className="small muted">{L('Konuşma', 'Dialogue', '对话')}</span>
                    <Pick value={q.dialogue} w={160} options={lineOpts} onChange={(v) => u(q.id, { dialogue: v })} />
                    <button className="icon-btn" title={L('Sil', 'Delete', '删除')} onClick={() => remove('quests', q.id)}>
                      ✕
                    </button>
                  </div>
                  <textarea className="gd-in gd-text" rows={2} value={q.summary} onChange={(e) => u(q.id, { summary: e.target.value })} />
                  {q.objectives.map((o, i) => (
                    <div key={i} className="row gd-sub" style={{ gap: 6 }}>
                      <Pick value={o.type} options={opts(OBJECTIVE)} onChange={(v) => setObj(i, { type: v as ObjectiveType })} />
                      {o.type === 'kill' ? (
                        <Pick value={o.target} w={160} options={[{ value: '', label: '—' }, ...data.enemies.map((e) => ({ value: e.id, label: e.name }))]} onChange={(v) => setObj(i, { target: v })} />
                      ) : o.type === 'collect' || o.type === 'use' ? (
                        <Pick value={o.target} w={160} options={[{ value: '', label: '—' }, ...itemOpts]} onChange={(v) => setObj(i, { target: v })} />
                      ) : (
                        <Cell value={o.target} w={160} onChange={(v) => setObj(i, { target: v })} />
                      )}
                      <Cell type="number" w={50} value={o.count} onChange={(v) => setObj(i, { count: num(v) })} />
                      <Cell value={o.text} w={260} onChange={(v) => setObj(i, { text: v })} />
                      <button
                        className="icon-btn"
                        title={L('Hedefi sil', 'Delete the objective', '删除目标')}
                        aria-label={L('Hedefi sil', 'Delete the objective', '删除目标')}
                        onClick={() => u(q.id, { objectives: q.objectives.filter((_, j) => j !== i) })}
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                  <div className="row gd-sub" style={{ gap: 8 }}>
                    <button className="btn ghost small" onClick={() => u(q.id, { objectives: [...q.objectives, { type: 'kill', target: '', count: 1, text: '' }] })}>
                      {L('+ Hedef', '+ Goal', '+ 目标')}
                    </button>
                    <span className="small muted">{L('Ödül XP', 'Reward XP', '奖励 XP')}</span>
                    <Cell type="number" w={60} value={q.rewardXp} onChange={(v) => u(q.id, { rewardXp: num(v) })} />
                    <span className="small muted">{L('Altın', 'Gold', '金币')}</span>
                    <Cell type="number" w={60} value={q.rewardGold} onChange={(v) => u(q.id, { rewardGold: num(v) })} />
                    <span className="small muted">{L('Eşyalar', 'Items', '物品')}</span>
                    <Cell value={q.rewardItems.join(', ')} w={180} onChange={(v) => u(q.id, { rewardItems: list(v) })} />
                  </div>
                </div>
              )
            })}

          {tab === 'dialogue' &&
            data.dialogue.map((l) => {
              const u = row('dialogue')
              return (
                <div key={l.id} className="gd-block">
                  <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                    <Cell value={l.id} w={170} onChange={(v) => rename('dialogue', l.id, v)} />
                    <Cell value={l.speaker} w={140} onChange={(v) => u(l.id, { speaker: v })} />
                    <span className="small muted">{L('Görev', 'Quest', '任务')}</span>
                    <Pick value={l.quest} options={questOpts} onChange={(v) => u(l.id, { quest: v })} />
                    <span className="small muted">{L('Olay', 'Event', '事件')}</span>
                    <Pick value={l.event} options={[{ value: '', label: '—' }, ...DIALOGUE_EVENTS.map((x) => ({ value: x, label: x }))]} onChange={(v) => u(l.id, { event: v })} />
                    <span className="small muted">{L('Ses', 'Sound', '声音')}</span>
                    <Pick value={l.voice ?? ''} w={140} options={assetOpts(['sfx'])} onChange={(v) => u(l.id, { voice: v || undefined })} />
                    {!l.choices.length && (
                      <>
                        <span className="small muted">{L('Sonra', 'Next', '下一句')}</span>
                        <Pick value={l.next} w={160} options={lineOpts.filter((o) => o.value !== l.id)} onChange={(v) => u(l.id, { next: v })} />
                      </>
                    )}
                    <button className="icon-btn" title={L('Sil', 'Delete', '删除')} onClick={() => remove('dialogue', l.id)}>
                      ✕
                    </button>
                  </div>
                  <textarea className="gd-in gd-text" rows={2} value={l.text} onChange={(e) => u(l.id, { text: e.target.value })} />
                  {l.choices.map((ch, i) => (
                    <div key={i} className="row gd-sub" style={{ gap: 6 }}>
                      <span className="small muted">↳</span>
                      <Cell value={ch.text} w={260} onChange={(v) => u(l.id, { choices: l.choices.map((x, j) => (j === i ? { ...x, text: v } : x)) })} />
                      <Pick
                        value={ch.next}
                        w={170}
                        options={lineOpts.filter((o) => o.value !== l.id)}
                        onChange={(v) => u(l.id, { choices: l.choices.map((x, j) => (j === i ? { ...x, next: v } : x)) })}
                      />
                      <button
                        className="icon-btn"
                        title={L('Seçeneği sil', 'Delete the choice', '删除该选项')}
                        aria-label={L('Seçeneği sil', 'Delete the choice', '删除该选项')}
                        onClick={() => u(l.id, { choices: l.choices.filter((_, j) => j !== i) })}
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                  <button className="btn ghost small gd-sub" onClick={() => u(l.id, { choices: [...l.choices, { text: '', next: '' }], next: '' })}>
                    {L('+ Seçenek', '+ Choice', '+ 选项')}
                  </button>
                </div>
              )
            })}

          {!data[tab].length && (
            <p className="muted">
              {L(
                'Henüz satır yok. “Asset’lerden doldur” ya da “✨ Yaz” ile başlayın veya elle ekleyin.',
                'No rows yet. Start with “Fill from assets” or “✨ Write”, or add rows by hand.',
                '还没有任何行。使用“从资产中填充”或“✨ 编写”，也可以手动添加。'
              )}
            </p>
          )}
          <button className="btn ghost small" style={{ marginTop: 8 }} onClick={newRow}>
            {L('+ Satır', '+ Row', '+ 行')}
          </button>
        </section>
      )}

      <section className="card">
        <CardHead
          title={L('Oynanış şablonları (Unreal)', 'Gameplay templates (Unreal)', '玩法模板（Unreal）')}
          sub={L(
            'Hazır Blueprint’ler: toplanabilir eşya, kapı, kırılabilir obje, hasar alanı, düşman.',
            'Ready-made Blueprints: pickup, door, breakable, damage zone, enemy.',
            '现成的蓝图：可拾取物、门、可破坏物、伤害区域、敌人。'
          )}
          info={L(
            `Hazır Blueprint’ler ${project.bible.technical.ueContentRoot.replace(/\/$/, '')}/Gameplay altına kurulur ve derlenir. Var olanlara dokunulmaz; sizin değişiklikleriniz korunur. Veri sınıfları önce kurulduysa (Unreal’a aktar) ItemData / EnemyData alanları onlara bağlanır.`,
            `Ready-made Blueprints are built and compiled under ${project.bible.technical.ueContentRoot.replace(/\/$/, '')}/Gameplay. Existing ones are left alone, so your changes are kept. If the data classes were built first (Export to Unreal), the ItemData / EnemyData fields link to them.`,
            `现成的蓝图会创建并编译到 ${project.bible.technical.ueContentRoot.replace(/\/$/, '')}/Gameplay 下。已有蓝图不受影响，你的修改会保留。如果先创建了数据类（导出到 Unreal），ItemData / EnemyData 字段会链接到它们。`
          )}
        >
          <AsyncButton
            className="ghost"
            title={L(
              'Şablonları silip baştan kurar (Blueprint’lerde yaptığınız değişiklikler kaybolur)',
              'Deletes the templates and builds them again (changes you made in the Blueprints are lost)',
              '删除模板并重新构建（你在蓝图中所做的修改会丢失）'
            )}
            onClick={async () => {
              if (
                !(await confirmDialog({
                  title: L('Oynanış şablonları yeniden kurulsun mu?', 'Rebuild the gameplay templates?', '重新构建玩法模板？'),
                  message: L(
                    'Oynanış Blueprint’leri silinip yeniden kurulacak; içlerinde yaptığınız değişiklikler kaybolur.',
                    'The gameplay Blueprints will be deleted and rebuilt; changes you made inside them will be lost.',
                    '会删除并重新构建玩法蓝图，你在其中所做的修改会丢失。'
                  ),
                  ok: L('Yeniden kur', 'Rebuild', '重新构建'),
                  danger: true
                }))
              )
                return
              const r = await window.forge.gameplay.build(project, { rebuild: true })
              toast(
                r.errors.length
                  ? L(`Kısmen kuruldu: ${r.errors[0]}`, `Partly built: ${r.errors[0]}`, `部分构建完成：${r.errors[0]}`)
                  : L(`${r.blueprints.length} Blueprint yeniden kuruldu`, `${r.blueprints.length} Blueprints rebuilt`, `已重新构建 ${r.blueprints.length} 个蓝图`),
                r.errors.length ? 'error' : 'ok'
              )
            }}
          >
            {L('Yeniden kur', 'Rebuild', '重新构建')}
          </AsyncButton>
          <AsyncButton
            className="primary"
            onClick={async () => {
              const r = await window.forge.gameplay.build(project)
              const made = r.blueprints.filter((b) => b.status === 'created').length
              toast(
                r.errors.length
                  ? L(`Kısmen kuruldu: ${r.errors[0]}`, `Partly built: ${r.errors[0]}`, `部分构建完成：${r.errors[0]}`)
                  : made
                    ? L(`${made} Blueprint kuruldu ve derlendi`, `${made} Blueprints built and compiled`, `已构建并编译 ${made} 个蓝图`)
                    : L('Şablonların hepsi zaten projede', 'All templates are already in the project', '所有模板都已在项目中'),
                r.errors.length ? 'error' : 'ok'
              )
            }}
          >
            {L('Unreal’da kur', 'Build in Unreal', '在 Unreal 中构建')}
          </AsyncButton>
        </CardHead>
        <div className="bp-grid">
          {GAMEPLAY_BLUEPRINTS.map((b) => (
            <Tip
              key={b.name}
              wide
              text={
                <>
                  {b.description}
                  <br />
                  <span className="muted">
                    {L('Ayarlar', 'Settings', '设置')}: {b.vars.join(', ')}
                  </span>
                </>
              }
            >
              <div className="bp-tile">
                <b>{b.label}</b>
                <span className="mono dim">{b.name}</span>
                <p>{b.description}</p>
              </div>
            </Tip>
          ))}
        </div>
      </section>

      <section className="card">
        <CardHead
          title={L('Deneme haritası (Unreal)', 'Test level (Unreal)', '测试关卡（Unreal）')}
          sub={L(
            'Oynanabilir bir dikey dilim kurar; sonra Unreal’da Play’e basın.',
            'Builds a playable vertical slice; then press Play in Unreal.',
            '构建一个可玩的垂直切片，然后在 Unreal 中点击 Play。'
          )}
          info={L(
            `Oynanabilir bir dikey dilim: ${sliceMapPath(project)} haritasına zemin, duvarlar, kapılı geçit, ışık ve gökyüzü, oyuncu başlangıcı, gezinme ağı ve yukarıdaki şablonlar yerleşir; GameMode olarak BP_AF_GameMode (HUD ve menüler) seçilir. Projeye import edilmiş mesh’ler sergilenir, sandık / fıçı adlısı kırılabilir obje olur. Yeniden kurunca yalnız AF_Slice etiketli aktörler yenilenir. Açık seviyede kaydedilmemiş değişiklik varsa hiçbir şey yapılmaz. Kurduktan sonra Unreal’da Play’e basın.`,
            `A playable vertical slice: ${sliceMapPath(project)} gets a floor, walls, a gate with a door, light and sky, a player start, a navigation mesh and the templates above; BP_AF_GameMode (HUD and menus) becomes its GameMode. Meshes imported into the project are put on show, and one named crate / barrel becomes the breakable object. Building again only renews the actors tagged AF_Slice. Nothing happens if the open level has unsaved changes. After building, press Play in Unreal.`,
            `可玩的垂直切片：${sliceMapPath(project)} 会放置地板、墙壁、带门的通道、光照与天空、玩家出生点、导航网格和上面的模板；BP_AF_GameMode（HUD 和菜单）会成为它的 GameMode。项目中已导入的网格体会摆放出来，名称含 crate 或 barrel 的对象会变成可破坏物。重新构建时只会更新带 AF_Slice 标签的 Actor。如果当前打开的关卡有未保存的更改，则不会执行任何操作。构建完成后，在 Unreal 中点击 Play。`
          )}
        />
        <div className="row between" style={{ gap: 12 }}>
          <div>
            <label
              className="small"
              title={L(
                'Project Settings → Maps & Modes → Game Default Map / Editor Startup Map (Config/DefaultEngine.ini)',
                'Project Settings → Maps & Modes → Game Default Map / Editor Startup Map (Config/DefaultEngine.ini)',
                'Project Settings → Maps & Modes → Game Default Map / Editor Startup Map（Config/DefaultEngine.ini）'
              )}
            >
              <input type="checkbox" checked={sliceStart} onChange={(e) => setSliceStart(e.target.checked)} />{' '}
              {L(
                'Oyunun ve editörün açılış haritası yap (paketli oyun bununla açılır)',
                'Make it the game and editor start map (the packaged game opens with it)',
                '设为游戏和编辑器的启动地图（打包后的游戏会以此地图启动）'
              )}
            </label>
          </div>
          <AsyncButton
            className="primary"
            onClick={async () => {
              const r = await window.forge.slice.build(project, { defaultMap: sliceStart })
              setSlice(r)
              const placed = Object.values(r.actors).reduce((a, b) => a + b, 0)
              toast(
                r.errors.length
                  ? L(`Deneme haritası kurulamadı: ${r.errors[0]}`, `Could not build the test level: ${r.errors[0]}`, `无法构建测试关卡：${r.errors[0]}`)
                  : L(
                      `${r.map} hazır: ${placed} oynanış aktörü, ${r.props.length} mesh`,
                      `${r.map} is ready: ${placed} gameplay actors, ${r.props.length} meshes`,
                      `${r.map} 已就绪：${placed} 个玩法 Actor，${r.props.length} 个网格体`
                    ),
                r.errors.length ? 'error' : 'ok'
              )
            }}
          >
            {L('Haritayı kur', 'Build the level', '构建关卡')}
          </AsyncButton>
        </div>
        {slice && (
          <ul className="small" style={{ margin: '8px 0 0' }}>
            {slice.status && (
              <li>
                {slice.status === 'created' ? L('Oluşturuldu', 'Created', '已创建') : L('Güncellendi', 'Updated', '已更新')}: {slice.map} ·{' '}
                {Object.entries(slice.actors)
                  .map(([k, v]) => `${k} ×${v}`)
                  .join(', ') || L('oynanış şablonu yok', 'no gameplay templates', '没有玩法模板')}
                {' · '}
                {slice.nav ? L('NavMesh hazır', 'NavMesh ready', 'NavMesh 就绪') : L('NavMesh yok', 'no NavMesh', '无 NavMesh')}
                {slice.game_mode && ` · GameMode: ${slice.game_mode.split('.').pop()}`}
              </li>
            )}
            {slice.notes.map((n) => (
              <li key={n} className="muted">
                {n}
              </li>
            ))}
            {slice.errors.map((e) => (
              <li key={e} style={{ color: 'var(--err)' }}>
                {e}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
