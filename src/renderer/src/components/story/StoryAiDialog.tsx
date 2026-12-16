// SPDX-License-Identifier: AGPL-3.0-only
// Hikâye Odası yapay zekâ penceresi: isteği al → yaz → önizle → kullanıcı nasıl uygulanacağını seçer
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { AiEngine } from '../../../../shared/aiFill'
import type { StoryAction, StoryAiResponse } from '../../../../shared/story'
import { L } from '../../../../shared/i18n'
import { useStore } from '../../store'
import { Modal } from '../overlay'
import { Icon } from '../icons'
import { readEngine, saveEngine } from '../AiFill'
import { engineOptions } from '../../needs'

export interface StoryAiRequestUi {
  action: StoryAction
  title: string
  sub?: string
  chapterId?: string
  selection?: string
  circleId?: string
  /** Kart / bölüm sayısı sorulsun mu (varsayılan değer) */
  count?: number
  /** İstek zorunlu mu (yeniden yaz) */
  needsInstruction?: boolean
  placeholder?: string
  examples?: string[]
}

export interface StoryAiChoice {
  label: string
  primary?: boolean
  apply: (r: StoryAiResponse) => void
}

type Step = 'prompt' | 'running' | 'preview'

export function StoryAiDialog(props: { req: StoryAiRequestUi | null; onClose: () => void; preview: (r: StoryAiResponse) => ReactNode; choices: (r: StoryAiResponse) => StoryAiChoice[] }) {
  const { project, toast } = useStore()
  const { req, onClose } = props
  const [step, setStep] = useState<Step>('prompt')
  const [instruction, setInstruction] = useState('')
  const [count, setCount] = useState(8)
  const [engine, setEngine] = useState<AiEngine>(readEngine)
  const [res, setRes] = useState<StoryAiResponse | null>(null)
  const [error, setError] = useState('')
  const run = useRef(0)

  useEffect(() => {
    if (!req) return
    setStep('prompt')
    setInstruction('')
    setCount(req.count ?? 8)
    setRes(null)
    setError('')
  }, [req])

  const close = () => {
    run.current++
    onClose()
  }

  const go = async () => {
    if (!req || !project) return
    if (req.needsInstruction && !instruction.trim()) {
      setError(L('Ne istediğinizi yazın', 'Type what you want', '请输入你的需求'))
      return
    }
    const id = ++run.current
    setStep('running')
    setError('')
    try {
      const r = await window.forge.story.ai({
        action: req.action,
        project,
        engine,
        chapterId: req.chapterId,
        selection: req.selection,
        circleId: req.circleId,
        instruction: instruction.trim() || undefined,
        count: req.count !== undefined ? count : undefined
      })
      if (id !== run.current) return
      setRes(r)
      setStep('preview')
    } catch (e) {
      if (id !== run.current) return
      setError((e as Error).message)
      setStep('prompt')
    }
  }

  const apply = (c: StoryAiChoice) => {
    if (!res) return
    c.apply(res)
    toast(res.usd > 0 ? L(`Uygulandı · $${res.usd.toFixed(3)}`, `Applied · $${res.usd.toFixed(3)}`, `已应用 · $${res.usd.toFixed(3)}`) : L('Uygulandı', 'Applied', '已应用'), 'ok')
    close()
  }

  const footer =
    step === 'prompt' ? (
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
        <button className="btn ghost" onClick={close}>
          {L('Vazgeç', 'Cancel', '取消')}
        </button>
        <button className="btn primary" onClick={go}>
          <Icon name="wand" size={15} /> {L('Yaz', 'Write', '撰写')}
        </button>
      </>
    ) : step === 'running' ? (
      <>
        <span className="grow" />
        <button className="btn ghost" onClick={close}>
          {L('Vazgeç', 'Cancel', '取消')}
        </button>
      </>
    ) : (
      <>
        <button className="btn ghost" onClick={() => setStep('prompt')}>
          {L('İsteği değiştir', 'Change the request', '更改请求')}
        </button>
        <button className="btn ghost" onClick={go}>
          <Icon name="refresh" size={14} /> {L('Yeniden', 'Again', '重新生成')}
        </button>
        <span className="grow" />
        {res &&
          props.choices(res).map((c) => (
            <button key={c.label} className={`btn ${c.primary ? 'primary' : ''}`} onClick={() => apply(c)}>
              {c.label}
            </button>
          ))}
      </>
    )

  return (
    <Modal open={!!req} onClose={close} title={req?.title ?? ''} sub={req?.sub} icon={<Icon name="wand" size={18} />} size="lg" footer={footer}>
      {req && step === 'prompt' && (
        <div className="story-ai">
          <textarea
            className="input"
            rows={3}
            autoFocus
            value={instruction}
            placeholder={
              req.placeholder ??
              L('İsteğe bağlı: ton, uzunluk, ne olsun… (boş bırakabilirsiniz)', 'Optional: tone, length, what should happen… (you can leave it empty)', '可选：语气、篇幅、接下来的情节……（可留空）')
            }
            onChange={(e) => setInstruction(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault()
                void go()
              }
            }}
          />
          {req.examples && req.examples.length > 0 && (
            <div className="chip-row">
              {req.examples.map((x) => (
                <button key={x} type="button" className="chip soft ai-example" onClick={() => setInstruction(x)}>
                  {x}
                </button>
              ))}
            </div>
          )}
          {req.count !== undefined && (
            <label className="story-count">
              {L('Kaç tane', 'How many', '数量')}
              <input className="input" type="number" min={1} max={30} value={count} onChange={(e) => setCount(Math.max(1, Math.min(30, Number(e.target.value) || 1)))} />
            </label>
          )}
          {req.selection && (
            <blockquote className="story-sel">
              {req.selection.length > 400 ? `${req.selection.slice(0, 400)}…` : req.selection}
              <span>{L('Yalnızca seçili metin değişir', 'Only the selected text changes', '只修改选中的文本')}</span>
            </blockquote>
          )}
          {error && <div className="ai-error">{error}</div>}
        </div>
      )}
      {step === 'running' && (
        <div className="story-running">
          <span className="spinner big" />
          <p>{L('Yazılıyor… uzun bölümler bir iki dakika sürebilir.', 'Writing… long chapters can take a minute or two.', '正在撰写…较长的章节可能需要一两分钟。')}</p>
        </div>
      )}
      {step === 'preview' && res && (
        <div className="story-preview">
          {props.preview(res)}
          {res.note && <p className="ai-note">{res.note}</p>}
        </div>
      )}
    </Modal>
  )
}
