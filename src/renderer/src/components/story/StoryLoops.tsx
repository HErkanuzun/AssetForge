// SPDX-License-Identifier: AGPL-3.0-only
// Hikâye döngüleri: adımlar çember üzerinde; doldurulan adımlar renkli yayla birleşir, seçilen adım yanda düzenlenir
import { useEffect, useState } from 'react'
import type { CircleModel, StoryCircle, StoryRoom } from '../../../../shared/types'
import { CIRCLES, CIRCLE_MODELS, newCircle } from '../../../../shared/story'
import { L } from '../../../../shared/i18n'
import { Icon } from '../icons'
import { confirmDialog } from '../overlay'

interface Props {
  room: StoryRoom
  set: (patch: Partial<StoryRoom>) => void
  onAiFill: (circleId: string) => void
  onOutline: (circleId: string) => void
  aiDisabled?: boolean
}

const SIZE = 560
const C = SIZE / 2
const R = 200

/** i. adımın çember üzerindeki yeri (tepe noktasından saat yönünde) */
export function stepPoint(i: number, n: number, r = R): { x: number; y: number; a: number } {
  const a = -Math.PI / 2 + (i / n) * Math.PI * 2
  return { x: C + r * Math.cos(a), y: C + r * Math.sin(a), a }
}

/** Çember üzerinde i'den j'ye yay (SVG yolu) */
export function arcPath(i: number, j: number, n: number, r = R): string {
  const a = stepPoint(i, n, r)
  const b = stepPoint(j, n, r)
  const large = (j - i + n) % n > n / 2 ? 1 : 0
  return `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} A ${r} ${r} 0 ${large} 1 ${b.x.toFixed(1)} ${b.y.toFixed(1)}`
}

export function StoryLoops({ room, set, onAiFill, onOutline, aiDisabled }: Props) {
  const [cur, setCur] = useState<string | null>(room.circles[0]?.id ?? null)
  const [step, setStep] = useState(0)
  const [adding, setAdding] = useState(false)
  const circle = room.circles.find((c) => c.id === cur) ?? room.circles[0]

  useEffect(() => {
    if (circle && step >= circle.steps.length) setStep(0)
  }, [circle, step])

  const setCircle = (id: string, patch: Partial<StoryCircle>) => set({ circles: room.circles.map((c) => (c.id === id ? { ...c, ...patch } : c)) })
  const add = (model: CircleModel) => {
    const c = newCircle(model)
    set({ circles: [...room.circles, c] })
    setCur(c.id)
    setStep(0)
    setAdding(false)
  }
  const remove = async (c: StoryCircle) => {
    if (!(await confirmDialog({ title: L(`"${c.name}" silinsin mi?`, `Delete "${c.name}"?`, `删除“${c.name}”？`), danger: true, ok: L('Sil', 'Delete', '删除') }))) return
    const rest = room.circles.filter((x) => x.id !== c.id)
    set({ circles: rest })
    setCur(rest[0]?.id ?? null)
  }

  if (!circle || adding) {
    return (
      <div className="loops-pick">
        <h3>{room.circles.length ? L('Yeni döngü', 'New loop', '新建循环') : L('Hikâyenizi bir döngüye oturtun', 'Fit your story to a loop', '让故事套入循环结构')}</h3>
        <p className="muted">
          {L(
            'Bir kalıp seçin; adımları kendiniz ya da yapay zekâyla doldurun, sonra bölüm planına çevirin.',
            'Pick a shape; fill the steps yourself or with AI, then turn it into a chapter plan.',
            '选择一个循环结构，自己或借助 AI 填写各步骤，再转为章节计划。'
          )}
        </p>
        <div className="loops-models">
          {CIRCLE_MODELS.map((m) => (
            <button key={m} className="loop-model" onClick={() => add(m)}>
              <MiniRing n={CIRCLES[m].steps.length} />
              <b>{CIRCLES[m].label}</b>
              <span>{CIRCLES[m].blurb}</span>
            </button>
          ))}
        </div>
        {room.circles.length > 0 && (
          <button className="btn ghost" onClick={() => setAdding(false)}>
            {L('Vazgeç', 'Cancel', '取消')}
          </button>
        )}
      </div>
    )
  }

  const n = circle.steps.length
  const def = CIRCLES[circle.model]
  const filled = circle.steps.map((s) => !!s.text.trim())
  const done = filled.filter(Boolean).length
  const s = circle.steps[Math.min(step, n - 1)]

  return (
    <div className="story-loops">
      <div className="loops-bar">
        <div className="seg">
          {room.circles.map((c) => (
            <button key={c.id} className={c.id === circle.id ? 'on' : ''} onClick={() => (setCur(c.id), setStep(0))}>
              {c.name}
            </button>
          ))}
        </div>
        <button className="btn ghost" onClick={() => setAdding(true)}>
          <Icon name="plus" size={14} /> {L('Döngü', 'Loop', '新建循环')}
        </button>
        <span className="grow" />
        <button className="btn ai-fill-btn" disabled={aiDisabled} onClick={() => onAiFill(circle.id)}>
          <Icon name="wand" size={14} /> {L('Yapay zekâ ile doldur', 'Fill with AI', '用 AI 填充')}
        </button>
        <button
          className="btn ghost"
          disabled={aiDisabled || done === 0}
          title={L('Döngüden bölüm planı çıkarır', 'Plans chapters from the loop', '根据循环生成章节计划')}
          onClick={() => onOutline(circle.id)}
        >
          <Icon name="list" size={14} /> {L('Bölüm planına çevir', 'Turn into chapters', '转为章节')}
        </button>
        <button className="btn ghost icon-only" title={L('Döngüyü sil', 'Delete the loop', '删除循环')} onClick={() => remove(circle)}>
          <Icon name="trash" size={14} />
        </button>
      </div>

      <div className="loops-body">
        <svg className="ring" viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={circle.name}>
          <defs>
            <linearGradient id="ring-grad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ffb547" />
              <stop offset="50%" stopColor="#ff6a2b" />
              <stop offset="100%" stopColor="#e2235f" />
            </linearGradient>
            <radialGradient id="ring-glow" cx="50%" cy="50%" r="50%">
              <stop offset="60%" stopColor="rgba(255,106,43,0)" />
              <stop offset="100%" stopColor="rgba(255,106,43,0.10)" />
            </radialGradient>
          </defs>
          {circle.model === 'harmon' && (
            <g className="ring-halves">
              <path d={`M ${C - R - 40} ${C} A ${R + 40} ${R + 40} 0 0 1 ${C + R + 40} ${C} Z`} className="half top" />
              <path d={`M ${C - R - 40} ${C} A ${R + 40} ${R + 40} 0 0 0 ${C + R + 40} ${C} Z`} className="half bottom" />
              <text x={C} y={C - R * 0.5} className="half-label">
                {L('BİLİNEN', 'ORDER', '秩序')}
              </text>
              <text x={C} y={C + R * 0.5 + 8} className="half-label">
                {L('BİLİNMEYEN', 'CHAOS', '混乱')}
              </text>
            </g>
          )}
          <circle cx={C} cy={C} r={R + 40} fill="url(#ring-glow)" />
          <circle cx={C} cy={C} r={R} className="ring-base" />
          {circle.steps.map((_, i) => (filled[i] && filled[(i + 1) % n] ? <path key={`a${i}`} d={arcPath(i, (i + 1) % n, n)} className="ring-arc" /> : null))}
          {circle.steps.map((st, i) => {
            const p = stepPoint(i, n)
            const lp = stepPoint(i, n, R + 58)
            const anchor = Math.abs(Math.cos(lp.a)) < 0.25 ? 'middle' : Math.cos(lp.a) > 0 ? 'start' : 'end'
            return (
              <g key={st.id} className={`ring-node ${i === step ? 'on' : ''} ${filled[i] ? 'filled' : ''}`} style={{ ['--d' as string]: `${i * 40}ms` }} onClick={() => setStep(i)}>
                <circle cx={p.x} cy={p.y} r={24} className="node-bg" />
                <text x={p.x} y={p.y + 5} className="node-n">
                  {i + 1}
                </text>
                <text x={lp.x} y={lp.y + 4} textAnchor={anchor} className="node-label">
                  {st.title}
                </text>
              </g>
            )
          })}
          <text x={C} y={C - 10} className="ring-name">
            {circle.name}
          </text>
          <text x={C} y={C + 16} className="ring-sub">
            {L(`${done} / ${n} adım`, `${done} / ${n} steps`, `${done} / ${n} 步骤`)}
          </text>
        </svg>

        <div className="loop-step">
          <div className="loop-step-head">
            <span className="loop-n">{Math.min(step, n - 1) + 1}</span>
            <input className="input loop-title" value={s.title} onChange={(e) => setCircle(circle.id, { steps: circle.steps.map((x) => (x.id === s.id ? { ...x, title: e.target.value } : x)) })} />
          </div>
          {def.steps[step] && <p className="loop-hint">{def.steps[step].hint}</p>}
          <textarea
            className="input loop-text"
            rows={7}
            value={s.text}
            placeholder={L('Bu adımda hikâyenizde ne oluyor?', 'What happens in your story at this step?', '这一步在你的故事中发生了什么？')}
            onChange={(e) => setCircle(circle.id, { steps: circle.steps.map((x) => (x.id === s.id ? { ...x, text: e.target.value } : x)) })}
          />
          <div className="loop-nav">
            <button className="btn ghost" onClick={() => setStep((step - 1 + n) % n)}>
              ← {L('Önceki', 'Previous', '上一步')}
            </button>
            <button className="btn ghost" onClick={() => setStep((step + 1) % n)}>
              {L('Sonraki', 'Next', '下一步')} →
            </button>
          </div>
          <label className="loop-name-field">
            {L('Döngünün adı', 'Loop name', '循环名称')}
            <input className="input" value={circle.name} onChange={(e) => setCircle(circle.id, { name: e.target.value })} />
          </label>
        </div>
      </div>
    </div>
  )
}

function MiniRing({ n }: { n: number }) {
  return (
    <svg viewBox="0 0 60 60" className="mini-ring">
      <circle cx={30} cy={30} r={22} />
      {Array.from({ length: n }, (_, i) => {
        const a = -Math.PI / 2 + (i / n) * Math.PI * 2
        return <circle key={i} cx={30 + 22 * Math.cos(a)} cy={30 + 22 * Math.sin(a)} r={3.4} className="dot" />
      })}
    </svg>
  )
}
