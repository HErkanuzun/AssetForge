// SPDX-License-Identifier: AGPL-3.0-only
// Diyalog haritası: satırlar kart, "sonra" ve seçenekler ok. Tutamaktan başka bir karta sürükleyince bağlar, boş yere
// bırakınca yeni satır açar; okları ve kartları Delete ile siler. Sağdaki panel seçili satırı düzenler; "Dene" konuşmayı
// oyuncu gibi oynatır.
import {
  Background,
  Controls,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Connection,
  type Edge,
  type EdgeChange,
  type FinalConnectionState,
  type Node,
  type NodeChange,
  type NodeProps
} from '@xyflow/react'
import { useMemo, useState } from 'react'
import {
  addAfter,
  autoLayout,
  connect,
  dialogueEdges,
  dialogueStarts,
  disconnect,
  freeId,
  playStep,
  positions,
  removeLine,
  renameLine,
  speakerHue,
  unreachable,
  ROW_H,
  cardHeight,
  type DialogueHandle
} from '../../../../shared/dialogueGraph'
import { DIALOGUE_EVENTS, slugId } from '../../../../shared/gamedata'
import { L } from '../../../../shared/i18n'
import type { DialogueLine, GameQuest } from '../../../../shared/types'
import { Icon } from '../icons'
import { Modal } from '../overlay'
import '../../dialogue.css'

type Lines = DialogueLine[]
interface Props {
  lines: Lines
  quests: GameQuest[]
  /** Satırları değiştirir (en güncel satırlarla çağrılır) */
  onChange: (fn: (lines: Lines) => Lines) => void
  /** Bir satırın kimliği değişti: görevlerin ilk satırı da güncellensin */
  onRenamed: (from: string, to: string) => void
}

interface LineData extends Record<string, unknown> {
  line: DialogueLine
  start: boolean
  orphan: boolean
  quest: string
}

function LineNode({ data, selected }: NodeProps<Node<LineData>>) {
  const l = data.line
  const hue = speakerHue(l.speaker || '?')
  return (
    <div className={`dlg-node ${selected ? 'on' : ''} ${data.orphan ? 'orphan' : ''}`} style={{ ['--hue' as string]: String(hue) }}>
      <Handle type="target" position={Position.Left} className="dlg-in" />
      <div className="dlg-head">
        <span className="dlg-dot" />
        <b>{l.speaker || L('Konuşmacı yok', 'No speaker', '无说话人')}</b>
        {data.start && <span className="dlg-tag start">{L('Başlangıç', 'Start', '起点')}</span>}
        {data.orphan && <span className="dlg-tag warn">{L('Ulaşılamaz', 'Unreachable', '不可达')}</span>}
      </div>
      <p className="dlg-text">{l.text || <i>{L('Boş satır', 'Empty line', '空台词')}</i>}</p>
      {(l.event || data.quest || l.voice) && (
        <div className="dlg-badges">
          {data.quest && <span title={L('Görev', 'Quest', '任务')}>📜 {data.quest}</span>}
          {l.event && <span title={L('Olay', 'Event', '事件')}>⚡ {l.event}</span>}
          {l.voice && <span title={L('Seslendirme', 'Voice', '配音')}>🔊</span>}
        </div>
      )}
      {l.choices.length ? (
        <ul className="dlg-choices">
          {l.choices.map((c, i) => (
            <li key={i} className={c.next ? 'linked' : ''}>
              <span>{c.text || <i>{L('boş seçenek', 'empty choice', '空选项')}</i>}</span>
              <Handle type="source" position={Position.Right} id={`c${i}`} className="dlg-out" />
            </li>
          ))}
        </ul>
      ) : (
        <div className={`dlg-next ${l.next ? 'linked' : ''}`}>
          <span>{l.next ? L('Sonra', 'Next', '下一句') : L('Biter · sürükle: devam', 'Ends · drag to continue', '结束 · 拖动可继续')}</span>
          <Handle type="source" position={Position.Right} id="next" className="dlg-out" />
        </div>
      )}
      <code className="dlg-id">{l.id}</code>
    </div>
  )
}

const nodeTypes = { line: LineNode }

export function DialogueMap(props: Props) {
  return (
    <ReactFlowProvider>
      <MapInner {...props} />
    </ReactFlowProvider>
  )
}

function MapInner({ lines, quests, onChange, onRenamed }: Props) {
  const rf = useReactFlow()
  const [sel, setSel] = useState('')
  const [drag, setDrag] = useState<Record<string, { x: number; y: number }>>({})
  const [play, setPlay] = useState<string | null>(null)

  const pos = useMemo(() => positions(lines, quests), [lines, quests])
  const starts = useMemo(() => new Set(dialogueStarts(lines, quests)), [lines, quests])
  const orphans = useMemo(() => new Set(unreachable(lines, quests)), [lines, quests])
  const questOf = useMemo(() => new Map(quests.map((q) => [q.id, q.title])), [quests])

  const nodes: Node<LineData>[] = useMemo(
    () =>
      lines.map((l) => ({
        id: l.id,
        type: 'line',
        position: drag[l.id] ?? pos.get(l.id)!,
        selected: l.id === sel,
        data: { line: l, start: starts.has(l.id), orphan: orphans.has(l.id), quest: l.quest ? (questOf.get(l.quest) ?? l.quest) : '' }
      })),
    [lines, pos, drag, sel, starts, orphans, questOf]
  )
  const edges: Edge[] = useMemo(
    () =>
      dialogueEdges(lines).map((e) => ({
        id: e.id,
        source: e.from,
        target: e.to,
        sourceHandle: e.handle,
        type: 'smoothstep',
        className: e.handle === 'next' ? 'dlg-edge next' : 'dlg-edge choice',
        markerEnd: { type: MarkerType.ArrowClosed },
        style: { strokeWidth: 2 }
      })),
    [lines]
  )

  const onNodesChange = (ch: NodeChange<Node<LineData>>[]) => {
    for (const c of ch) {
      if (c.type === 'select' && c.selected) setSel(c.id)
      if (c.type === 'position' && c.position) {
        const p = c.position
        if (c.dragging) setDrag((d) => ({ ...d, [c.id]: p }))
        else {
          onChange((ls) => ls.map((l) => (l.id === c.id ? { ...l, x: Math.round(p.x), y: Math.round(p.y) } : l)))
          setDrag((d) => {
            const { [c.id]: _, ...rest } = d
            return rest
          })
        }
      }
      if (c.type === 'position' && !c.position && c.dragging === false && drag[c.id]) {
        const p = drag[c.id]
        onChange((ls) => ls.map((l) => (l.id === c.id ? { ...l, x: Math.round(p.x), y: Math.round(p.y) } : l)))
        setDrag((d) => {
          const { [c.id]: _, ...rest } = d
          return rest
        })
      }
      if (c.type === 'remove') {
        onChange((ls) => removeLine(ls, c.id))
        if (sel === c.id) setSel('')
      }
    }
  }
  const onEdgesChange = (ch: EdgeChange[]) => {
    for (const c of ch) if (c.type === 'remove') onChange((ls) => disconnect(ls, c.id))
  }
  const onConnect = (c: Connection) => {
    if (c.source && c.target) onChange((ls) => connect(ls, c.source, (c.sourceHandle || 'next') as DialogueHandle, c.target))
  }
  // Boş yere bırakılan ok yeni bir satır açar
  const onConnectEnd = (e: MouseEvent | TouchEvent, st: FinalConnectionState) => {
    if (st.isValid || !st.fromNode || !st.fromHandle || st.fromHandle.type !== 'source') return
    const pt = 'changedTouches' in e ? e.changedTouches[0] : e
    const at = rf.screenToFlowPosition({ x: pt.clientX, y: pt.clientY })
    const from = st.fromNode.id
    const handle = (st.fromHandle.id || 'next') as DialogueHandle
    let made = ''
    onChange((ls) => {
      const r = addAfter(ls, from, handle, { x: Math.round(at.x), y: Math.round(at.y - 40) })
      made = r.id
      return r.lines
    })
    setTimeout(() => made && setSel(made), 0)
  }

  const addLine = () => {
    const maxY = Math.max(-ROW_H, ...lines.map((l) => (pos.get(l.id)?.y ?? 0) + cardHeight(l) - ROW_H + 40))
    let made = ''
    onChange((ls) => {
      const id = freeId(ls, 'line')
      made = id
      return [...ls, { id, speaker: '', text: '', next: '', choices: [], quest: '', event: '', x: 0, y: maxY + ROW_H }]
    })
    setTimeout(() => {
      if (made) setSel(made)
      rf.setCenter(0 + 130, maxY + ROW_H + 60, { duration: 300, zoom: rf.getZoom() })
    }, 0)
  }
  const tidy = () => {
    const auto = autoLayout(lines, quests)
    onChange((ls) => ls.map((l) => ({ ...l, ...auto.get(l.id) })))
    setTimeout(() => rf.fitView({ duration: 300 }), 50)
  }

  const line = lines.find((l) => l.id === sel)
  const firstStart = [...starts][0] ?? lines[0]?.id

  return (
    <div className="dlg-map">
      <div className="dlg-canvas">
        <div className="dlg-tools">
          <button className="btn small" onClick={addLine}>
            <Icon name="plus" size={13} /> {L('Satır', 'Line', '新建台词')}
          </button>
          <button
            className="btn small ghost"
            onClick={tidy}
            title={L('Konuşmaları soldan sağa, birbirinin altına dizer', 'Lays conversations out left to right, one under another', '将对话从左到右排列，逐行向下展开')}
          >
            <Icon name="grid" size={13} /> {L('Otomatik düzen', 'Tidy up', '整理')}
          </button>
          <button className="btn small primary" disabled={!lines.length} onClick={() => setPlay(sel || firstStart || null)}>
            <Icon name="play" size={13} /> {sel ? L('Buradan dene', 'Play from here', '从这句开始试演') : L('Dene', 'Play', '试演')}
          </button>
          <span className="dlg-count">
            {L(`${starts.size} başlangıç · ${lines.length} satır`, `${starts.size} starts · ${lines.length} lines`, `${starts.size} 个起点 · ${lines.length} 句台词`)}
            {orphans.size > 0 && <b> · {L(`${orphans.size} ulaşılamaz`, `${orphans.size} unreachable`, `${orphans.size} 句不可达`)}</b>}
          </span>
        </div>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          onConnectEnd={onConnectEnd}
          onPaneClick={() => setSel('')}
          fitView
          fitViewOptions={{ maxZoom: 1 }}
          minZoom={0.15}
          colorMode="dark"
          deleteKeyCode={['Delete']}
        >
          <Background gap={22} />
          <Controls showInteractive={false} />
        </ReactFlow>
        {!lines.length && (
          <div className="dlg-empty">
            {L(
              'Henüz satır yok. “+ Satır” ile başlayın; bir kartın sağındaki noktadan sürükleyip boş yere bırakınca sonraki satır açılır.',
              'No lines yet. Start with “+ Line”; drag from the dot on the right of a card and drop it on an empty spot to open the next line.',
              '还没有台词。点击“+ 新建台词”开始；从卡片右侧的圆点拖动，在空白处松开即可新建下一句。'
            )}
          </div>
        )}
      </div>
      {line ? (
        <Inspector
          key={line.id}
          line={line}
          lines={lines}
          quests={quests}
          onPatch={(patch) => onChange((ls) => ls.map((l) => (l.id === line.id ? { ...l, ...patch } : l)))}
          onRename={(to) => {
            const id = slugId(to)
            if (!id || id === line.id || lines.some((l) => l.id === id)) return
            onChange((ls) => renameLine(ls, line.id, id))
            onRenamed(line.id, id)
            setSel(id)
          }}
          onDelete={() => {
            onChange((ls) => removeLine(ls, line.id))
            setSel('')
          }}
          onPlay={() => setPlay(line.id)}
        />
      ) : (
        <aside className="dlg-side dlg-help">
          <h4>{L('Diyalog haritası', 'Dialogue map', '对话地图')}</h4>
          <p>{L('Bir kartı seçince burada düzenlenir.', 'Select a card to edit it here.', '选择一张卡片即可在此编辑。')}</p>
          <ul>
            <li>
              {L(
                'Kartın sağındaki noktadan başka bir karta sürükleyin: bağlanır.',
                'Drag from the dot on the right of a card onto another card to link them.',
                '从卡片右侧的圆点拖到另一张卡片上，即可建立连接。'
              )}
            </li>
            <li>{L('Boş bir yere bırakın: yeni satır açılır.', 'Drop it on an empty spot to open a new line.', '在空白处松开，即可新建一句台词。')}</li>
            <li>{L('Bir oku ya da kartı seçip Delete ile silin.', 'Select an arrow or a card and press Delete to remove it.', '选择箭头或卡片，按 Delete 键即可删除。')}</li>
            <li>{L('“Dene” konuşmayı oyuncu gibi oynatır.', '“Play” runs the conversation as the player sees it.', '“试演”会以玩家视角播放整段对话。')}</li>
          </ul>
        </aside>
      )}
      <PlayDialog lines={lines} starts={[...starts]} start={play} onClose={() => setPlay(null)} />
    </div>
  )
}

function TargetSelect({ value, onPick, targets }: { value: string; onPick: (v: string) => void; targets: { value: string; label: string }[] }) {
  return (
    <select className="gd-in" value={value} onChange={(e) => onPick(e.target.value)}>
      {targets.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  )
}

function Inspector(props: {
  line: DialogueLine
  lines: Lines
  quests: GameQuest[]
  onPatch: (p: Partial<DialogueLine>) => void
  onRename: (id: string) => void
  onDelete: () => void
  onPlay: () => void
}) {
  const { line: l, lines, onPatch } = props
  const [idText, setIdText] = useState(l.id)
  const speakers = useMemo(() => [...new Set(lines.map((x) => x.speaker.trim()).filter(Boolean))].sort(), [lines])
  const targets = [
    { value: '', label: L('— (biter)', '— (ends)', '—（结束）') },
    ...lines.filter((x) => x.id !== l.id).map((x) => ({ value: x.id, label: `${x.id}${x.speaker ? ` · ${x.speaker}` : ''}` }))
  ]
  return (
    <aside className="dlg-side">
      <div className="dlg-side-head">
        <span className="dlg-dot" style={{ ['--hue' as string]: String(speakerHue(l.speaker || '?')) }} />
        <h4>{L('Satır', 'Line', '台词')}</h4>
        <span className="grow" />
        <button className="lm-x" title={L('Buradan dene', 'Play from here', '从这句开始试演')} onClick={props.onPlay}>
          <Icon name="play" size={12} />
        </button>
        <button className="lm-x" title={L('Satırı sil', 'Delete the line', '删除这句台词')} onClick={props.onDelete}>
          <Icon name="trash" size={12} />
        </button>
      </div>
      <label>
        {L('Kimlik', 'ID', 'ID')}
        <input className="gd-in" value={idText} onChange={(e) => setIdText(e.target.value)} onBlur={() => props.onRename(idText)} onKeyDown={(e) => e.key === 'Enter' && props.onRename(idText)} />
      </label>
      <label>
        {L('Konuşmacı', 'Speaker', '说话人')}
        <input className="gd-in" list="dlg-speakers" value={l.speaker} onChange={(e) => onPatch({ speaker: e.target.value })} />
        <datalist id="dlg-speakers">
          {speakers.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      </label>
      <label>
        {L('Metin', 'Text', '文本')}
        <textarea className="gd-in" rows={4} value={l.text} onChange={(e) => onPatch({ text: e.target.value })} />
      </label>
      {l.choices.length ? (
        <div className="dlg-side-choices">
          <span className="dlg-label">{L('Seçenekler', 'Choices', '选项')}</span>
          {l.choices.map((c, i) => (
            <div key={i} className="dlg-choice-row">
              <input
                className="gd-in"
                placeholder={L('Oyuncunun cevabı', 'The player’s reply', '玩家的回复')}
                value={c.text}
                onChange={(e) => onPatch({ choices: l.choices.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)) })}
              />
              <div className="row" style={{ gap: 6 }}>
                <span className="small muted">→</span>
                <TargetSelect targets={targets} value={c.next} onPick={(v) => onPatch({ choices: l.choices.map((x, j) => (j === i ? { ...x, next: v } : x)) })} />
                <button className="lm-x" title={L('Seçeneği sil', 'Remove the choice', '删除选项')} onClick={() => onPatch({ choices: l.choices.filter((_, j) => j !== i) })}>
                  <Icon name="x" size={11} />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <label>
          {L('Sonra', 'Next', '下一句')}
          <TargetSelect targets={targets} value={l.next} onPick={(v) => onPatch({ next: v })} />
        </label>
      )}
      <button className="btn ghost small" onClick={() => onPatch(l.choices.length ? { choices: [...l.choices, { text: '', next: '' }] } : { choices: [{ text: '', next: l.next }], next: '' })}>
        {L('+ Seçenek', '+ Choice', '+ 选项')}
      </button>
      <div className="grid2 dlg-side-meta">
        <label>
          {L('Görev', 'Quest', '任务')}
          <select className="gd-in" value={l.quest} onChange={(e) => onPatch({ quest: e.target.value })}>
            <option value="">—</option>
            {props.quests.map((q) => (
              <option key={q.id} value={q.id}>
                {q.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          {L('Olay', 'Event', '事件')}
          <select className="gd-in" value={l.event} onChange={(e) => onPatch({ event: e.target.value })}>
            <option value="">—</option>
            {DIALOGUE_EVENTS.map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </select>
        </label>
      </div>
    </aside>
  )
}

// ---------------------------------------------------------------------------
// Dene: konuşma oyuncunun göreceği gibi

interface Said {
  id: string
  speaker: string
  text: string
  event: string
  reply?: string
}

function PlayDialog(props: { lines: Lines; starts: string[]; start: string | null; onClose: () => void }) {
  const [log, setLog] = useState<Said[]>([])
  const [cur, setCur] = useState<string>('')
  const [opened, setOpened] = useState<string | null>(null)
  if (props.start !== opened) {
    setOpened(props.start)
    setLog([])
    setCur(props.start ?? '')
  }
  const step = cur ? playStep(props.lines, cur) : null
  const choose = (i: number) => {
    if (!step) return
    const o = step.options[i]
    setLog((x) => [...x, { id: step.line.id, speaker: step.line.speaker, text: step.line.text, event: step.line.event, reply: step.line.choices.length ? o.text : undefined }])
    setCur(o.next)
  }
  const restart = (id: string) => {
    setLog([])
    setCur(id)
  }
  return (
    <Modal
      open={props.start !== null}
      onClose={props.onClose}
      title={L('Konuşmayı dene', 'Play the conversation', '试演对话')}
      sub={L('Oyuncunun göreceği gibi: seçeneklere tıklayın.', 'As the player sees it: click the choices.', '以玩家视角呈现；点击选项继续。')}
      icon={<Icon name="chat" size={18} />}
      size="md"
      footer={
        <>
          <select className="gd-in" value={log[0]?.id ?? cur} onChange={(e) => restart(e.target.value)} title={L('Başlangıç', 'Start', '起点')}>
            {[...new Set([...(props.start ? [props.start] : []), ...props.starts])].map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <span className="grow" />
          <button className="btn ghost" onClick={() => restart(log[0]?.id ?? props.start ?? '')}>
            <Icon name="refresh" size={13} /> {L('Baştan', 'Restart', '重新开始')}
          </button>
          <button className="btn" onClick={props.onClose}>
            {L('Kapat', 'Close', '关闭')}
          </button>
        </>
      }
    >
      <div className="dlg-play">
        {log.map((s, i) => (
          <div key={i} className="dlg-said">
            <Bubble speaker={s.speaker} text={s.text} event={s.event} />
            {s.reply && <div className="dlg-reply">{s.reply}</div>}
          </div>
        ))}
        {step ? (
          <>
            <Bubble speaker={step.line.speaker} text={step.line.text} event={step.line.event} />
            <div className="dlg-options">
              {step.options.map((o, i) => (
                <button key={i} className={`dlg-option ${o.next ? '' : 'end'}`} onClick={() => choose(i)}>
                  {o.text}
                  {!o.next && step.line.choices.length > 0 && <small>{L(' · biter', ' · ends', ' · 结束')}</small>}
                </button>
              ))}
            </div>
          </>
        ) : (
          <div className="dlg-end">{L('Konuşma bitti.', 'The conversation ended.', '对话结束。')}</div>
        )}
      </div>
    </Modal>
  )
}

function Bubble({ speaker, text, event }: { speaker: string; text: string; event: string }) {
  return (
    <div className="dlg-bubble" style={{ ['--hue' as string]: String(speakerHue(speaker || '?')) }}>
      <b>{speaker || L('Konuşmacı yok', 'No speaker', '无说话人')}</b>
      <p>{text || <i>{L('Boş satır', 'Empty line', '空台词')}</i>}</p>
      {event && <span className="dlg-event">⚡ {event}</span>}
    </div>
  )
}
