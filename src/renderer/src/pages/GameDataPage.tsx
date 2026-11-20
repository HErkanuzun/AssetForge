// SPDX-License-Identifier: AGPL-3.0-only
// Oyun Verisi: eşyalar, düşmanlar, görevler ve diyalog. Asset listesinden / Evren'den başlangıç verisi, yapay zekâ ile
// yazma ve dengeleme, tutarlılık uyarıları, CSV / JSON ve Unreal'a (Data Asset + StringTable) aktarım.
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

type Engine = 'api' | 'claude-code' | 'codex'
const ENGINES: { value: Engine; label: string }[] = [
  { value: 'claude-code', label: 'Claude Code (aboneliğinle)' },
  { value: 'codex', label: 'Codex CLI (aboneliğinle)' },
  { value: 'api', label: 'API (Ayarlar’daki LLM)' }
]
const TABLES: GameDataTable[] = ['items', 'enemies', 'quests', 'dialogue']
const opts = <T extends string>(m: Record<T, string>) => (Object.keys(m) as T[]).map((k) => ({ value: k, label: m[k] }))
const RARITY: Record<Rarity, string> = { common: 'Sıradan', uncommon: 'Nadir olmayan', rare: 'Nadir', epic: 'Destansı', legendary: 'Efsanevi' }
const OBJECTIVE: Record<ObjectiveType, string> = { kill: 'Yen', collect: 'Topla', talk: 'Konuş', reach: 'Ulaş', use: 'Kullan' }

function pref(): Engine {
  try {
    return (localStorage.getItem('forge.gamedata.engine') as Engine) || 'claude-code'
  } catch {
    return 'claude-code'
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
  const [engine, setEngine] = useState<Engine>(pref)
  const [text, setText] = useState('')
  const [aiTables, setAiTables] = useState<Set<GameDataTable>>(new Set(TABLES))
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
  const regionOpts = [{ value: '', label: 'Her yer' }, ...(project.world?.regions ?? []).map((r) => ({ value: r.id, label: r.name }))]
  const itemOpts = data.items.map((i) => ({ value: i.id, label: i.name }))
  const lineOpts = [{ value: '', label: '— (biter)' }, ...data.dialogue.map((l) => ({ value: l.id, label: `${l.id}` }))]
  const questOpts = [{ value: '', label: '—' }, ...data.quests.map((q) => ({ value: q.id, label: q.title }))]

  const seed = () => {
    const add = seedGameData(project)
    const n = TABLES.reduce((s, t) => s + add[t].length, 0)
    if (!n) return toast('Asset listesinden eklenecek yeni satır yok', 'ok')
    set((d) => mergeGameData(d, add))
    toast(`${gameDataSummary(add)} eklendi`, 'ok')
  }

  const generate = async () => {
    toast('Oyun verisi yazılıyor… (1-4 dk)')
    try {
      const r = await window.forge.gameData.generate(project, [...aiTables], text, engine)
      update((p) => ({ ...p, gameData: r.data }))
      toast(`Hazır: ${gameDataSummary(r.data)}${r.usd ? ` ($${r.usd.toFixed(3)})` : ''}`, 'ok')
    } catch (e) {
      toast((e as Error).message, 'error')
    }
  }

  const newRow = () => {
    const used = new Set((data[tab] as { id: string }[]).map((x) => x.id))
    let id = `new_${tab}`
    for (let n = 2; used.has(id); n++) id = `new_${tab}_${n}`
    const blank: Record<GameDataTable, GameItem | GameEnemy | GameQuest | DialogueLine> = {
      items: { id, name: 'Yeni eşya', type: 'misc', rarity: 'common', description: '', value: 1, weight: 0.5, maxStack: 1, damage: 0, armor: 0, heal: 0 },
      enemies: { id, name: 'Yeni düşman', description: '', region: '', level: 1, health: 50, damage: 8, speed: 350, xp: 20, behavior: 'melee', drops: [] },
      quests: { id, title: 'Yeni görev', summary: '', region: '', giver: '', objectives: [], rewardXp: 50, rewardGold: 25, rewardItems: [], requires: '', dialogue: '' },
      dialogue: { id, speaker: '', text: '', next: '', choices: [], quest: '', event: '' }
    }
    set((d) => ({ ...d, [tab]: [...(d[tab] as unknown[]), blank[tab]] }))
  }

  const tabIssues = issues.filter((x) => x.table === tab)

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Oyun Verisi</h1>
          <p className="muted">
            Eşyalar, düşmanlar, görevler ve diyalog. Unreal’a her tablo için bir veri sınıfı (PrimaryDataAsset) ve satır başına bir Data Asset olarak kurulur; diyalog metinleri yerelleştirilebilir bir
            StringTable’a yazılır. Mesh, ikon ve ses alanları içe aktarılmış asset’lere bağlanır.
          </p>
          <p className="small">{gameDataSummary(data)}</p>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <button className="btn ghost" onClick={seed} title="Silahlar ve eşya modelleri → eşyalar, yaratıklar → düşmanlar, her bölgeye bir görev ve konuşması">
            Asset’lerden doldur
          </button>
          <AsyncButton
            className="ghost"
            onClick={async () => {
              const dir = await window.forge.gameData.exportFiles(project)
              toast(`CSV ve JSON yazıldı: ${dir}`, 'ok')
            }}
          >
            CSV / JSON
          </AsyncButton>
          <AsyncButton
            className="primary"
            disabled={!TABLES.some((t) => data[t].length)}
            title="Açık Unreal projesine veri sınıfları, Data Asset’ler ve StringTable kurar"
            onClick={async () => {
              await saveNow()
              const r = await window.forge.gameData.exportUe(project)
              const made = r.tables.map((t) => `${TABLE_LABEL[t.key as GameDataTable]} ${t.created + t.updated}`).join(', ')
              const missing = r.tables.flatMap((t) => t.missing_refs)
              toast(
                `Unreal’a aktarıldı (${r.root}): ${made}${missing.length ? ` · bulunamayan asset: ${missing.slice(0, 4).join(', ')}${missing.length > 4 ? '…' : ''} (önce asset’i Unreal’a aktarın)` : ''}${r.errors.length ? ` · hata: ${r.errors[0]}` : ''}`,
                r.errors.length ? 'error' : 'ok'
              )
            }}
          >
            Unreal’a aktar
          </AsyncButton>
        </div>
      </header>

      <section className="card">
        <div className="row" style={{ gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 260 }}>
            <Field label="Yapay zekâ ile yaz / dengele" help="Proje Kitabı, tasarım, hikâye, Evren ve asset listesi bağlam olarak verilir; mevcut satırlar korunur, aynı kimlik güncellenir">
              <TextInput value={text} onChange={setText} placeholder="ör. ikinci bölgeye bir boss ve onu yenmek için anahtar arayan bir yan görev ekle" />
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
            <Field label="Motor">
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
                options={ENGINES}
              />
            </Field>
          </div>
          <AsyncButton className="primary" disabled={!aiTables.size} onClick={generate}>
            ✨ Yaz
          </AsyncButton>
        </div>
      </section>

      <div className="seg" style={{ marginTop: 12 }}>
        {TABLES.map((t) => (
          <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
            {TABLE_LABEL[t]} ({data[t].length}){issues.some((x) => x.table === t) ? ' ⚠' : ''}
          </button>
        ))}
      </div>

      {tabIssues.length > 0 && (
        <section className="card gd-issues">
          {tabIssues.slice(0, 12).map((x, i) => (
            <div key={i} className="small">
              ⚠ <b>{x.id}</b>: {x.message}
            </div>
          ))}
          {tabIssues.length > 12 && <div className="small muted">… ve {tabIssues.length - 12} uyarı daha</div>}
        </section>
      )}

      <section className="card gd-wrap">
        {tab === 'items' && (
          <table className="table gd-table">
            <thead>
              <tr>
                <th>Kimlik</th>
                <th>Ad</th>
                <th>Tür</th>
                <th>Nadirlik</th>
                <th>Değer</th>
                <th>Hasar</th>
                <th>Zırh</th>
                <th>Şifa</th>
                <th>Yığın</th>
                <th>Model</th>
                <th>İkon</th>
                <th>Açıklama</th>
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
                      <button className="icon-btn" title="Sil" onClick={() => remove('items', i.id)}>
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
                <th>Kimlik</th>
                <th>Ad</th>
                <th>Bölge</th>
                <th>Davranış</th>
                <th>Sv</th>
                <th>Can</th>
                <th>Hasar</th>
                <th>Hız</th>
                <th>XP</th>
                <th>Düşürür</th>
                <th>Model</th>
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
                      <button className="icon-btn" title="Sil" onClick={() => remove('enemies', e.id)}>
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
                  <span className="small muted">Veren</span>
                  <Cell value={q.giver} w={140} onChange={(v) => u(q.id, { giver: v })} />
                  <span className="small muted">Ön koşul</span>
                  <Pick value={q.requires} options={questOpts.filter((o) => o.value !== q.id)} onChange={(v) => u(q.id, { requires: v })} />
                  <span className="small muted">Konuşma</span>
                  <Pick value={q.dialogue} w={160} options={lineOpts} onChange={(v) => u(q.id, { dialogue: v })} />
                  <button className="icon-btn" title="Sil" onClick={() => remove('quests', q.id)}>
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
                    <button className="icon-btn" onClick={() => u(q.id, { objectives: q.objectives.filter((_, j) => j !== i) })}>
                      ✕
                    </button>
                  </div>
                ))}
                <div className="row gd-sub" style={{ gap: 8 }}>
                  <button className="btn ghost small" onClick={() => u(q.id, { objectives: [...q.objectives, { type: 'kill', target: '', count: 1, text: '' }] })}>
                    + Hedef
                  </button>
                  <span className="small muted">Ödül XP</span>
                  <Cell type="number" w={60} value={q.rewardXp} onChange={(v) => u(q.id, { rewardXp: num(v) })} />
                  <span className="small muted">Altın</span>
                  <Cell type="number" w={60} value={q.rewardGold} onChange={(v) => u(q.id, { rewardGold: num(v) })} />
                  <span className="small muted">Eşyalar</span>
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
                  <span className="small muted">Görev</span>
                  <Pick value={l.quest} options={questOpts} onChange={(v) => u(l.id, { quest: v })} />
                  <span className="small muted">Olay</span>
                  <Pick value={l.event} options={[{ value: '', label: '—' }, ...DIALOGUE_EVENTS.map((x) => ({ value: x, label: x }))]} onChange={(v) => u(l.id, { event: v })} />
                  <span className="small muted">Ses</span>
                  <Pick value={l.voice ?? ''} w={140} options={assetOpts(['sfx'])} onChange={(v) => u(l.id, { voice: v || undefined })} />
                  {!l.choices.length && (
                    <>
                      <span className="small muted">Sonra</span>
                      <Pick value={l.next} w={160} options={lineOpts.filter((o) => o.value !== l.id)} onChange={(v) => u(l.id, { next: v })} />
                    </>
                  )}
                  <button className="icon-btn" title="Sil" onClick={() => remove('dialogue', l.id)}>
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
                    <button className="icon-btn" onClick={() => u(l.id, { choices: l.choices.filter((_, j) => j !== i) })}>
                      ✕
                    </button>
                  </div>
                ))}
                <button className="btn ghost small gd-sub" onClick={() => u(l.id, { choices: [...l.choices, { text: '', next: '' }], next: '' })}>
                  + Seçenek
                </button>
              </div>
            )
          })}

        {!data[tab].length && <p className="muted">Henüz satır yok. “Asset’lerden doldur” ya da “✨ Yaz” ile başlayın veya elle ekleyin.</p>}
        <button className="btn ghost small" style={{ marginTop: 8 }} onClick={newRow}>
          + Satır
        </button>
      </section>

      <section className="card">
        <div className="row between">
          <div>
            <h3>Oynanış şablonları (Unreal)</h3>
            <p className="muted small">
              Hazır Blueprint’ler {project.bible.technical.ueContentRoot.replace(/\/$/, '')}/Gameplay altına kurulur ve derlenir. Var olanlara dokunulmaz; sizin değişiklikleriniz korunur. Veri
              sınıfları önce kurulduysa (Unreal’a aktar) ItemData / EnemyData alanları onlara bağlanır.
            </p>
          </div>
          <div className="row" style={{ gap: 8 }}>
            <AsyncButton
              className="ghost"
              title="Şablonları silip baştan kurar (Blueprint’lerde yaptığınız değişiklikler kaybolur)"
              onClick={async () => {
                if (!window.confirm('Oynanış Blueprint’leri silinip yeniden kurulacak; içlerinde yaptığınız değişiklikler kaybolur. Devam edilsin mi?')) return
                const r = await window.forge.gameplay.build(project, { rebuild: true })
                toast(r.errors.length ? `Kısmen kuruldu: ${r.errors[0]}` : `${r.blueprints.length} Blueprint yeniden kuruldu`, r.errors.length ? 'error' : 'ok')
              }}
            >
              Yeniden kur
            </AsyncButton>
            <AsyncButton
              className="primary"
              onClick={async () => {
                const r = await window.forge.gameplay.build(project)
                const made = r.blueprints.filter((b) => b.status === 'created').length
                toast(r.errors.length ? `Kısmen kuruldu: ${r.errors[0]}` : made ? `${made} Blueprint kuruldu ve derlendi` : 'Şablonların hepsi zaten projede', r.errors.length ? 'error' : 'ok')
              }}
            >
              Unreal’da kur
            </AsyncButton>
          </div>
        </div>
        <table className="table">
          <tbody>
            {GAMEPLAY_BLUEPRINTS.map((b) => (
              <tr key={b.name}>
                <td style={{ width: 170 }}>
                  <b>{b.label}</b>
                  <div className="muted small">{b.name}</div>
                </td>
                <td className="small">
                  {b.description}
                  <div className="muted">Ayarlar: {b.vars.join(', ')}</div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  )
}
