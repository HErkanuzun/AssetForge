// SPDX-License-Identifier: AGPL-3.0-only
// "✨ Yapay zekâ ile doldur" düğmesi ve penceresi. Akış:
//   1. İstek: ne istediğinizi yazın (boş bırakılırsa proje bilgilerinden en iyisini kendisi seçer)
//   2. Sorular: yapay zekâ gerekirse 1-4 çoktan seçmeli soru sorar (önerilen seçenek işaretli gelir)
//   3. Önizleme: önerilen değerler eskisiyle yan yana; seçtikleriniz uygulanır, hiçbir şey kendiliğinden kaydedilmez
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { changedFields, showValue, type AiAnswer, type AiEngine, type AiFillResult, type AiFormSpec, type AiQuestion, type AiValue } from '../../../shared/aiFill'
import { L } from '../../../shared/i18n'
import { isCloudMode } from '../cloud/DesktopNote'
import { useStore } from '../store'
import { Icon } from './icons'
import { Modal } from './overlay'
import { engineFor, engineOptions } from '../needs'

/** Metin üreten motor seçimi (Oyun Tasarımı, Oyun Verisi, Yapay zekâyla doldur). Adlar kısa: dar seçicide kesilmesin */
export const AI_ENGINES: { value: AiEngine; label: string }[] = [
  { value: 'claude-code', label: L('Claude Code (abonelik)', 'Claude Code (subscription)', 'Claude Code（订阅）') },
  { value: 'codex', label: L('Codex (abonelik)', 'Codex (subscription)', 'Codex（订阅）') },
  { value: 'api', label: L('API (Ayarlar’daki model)', 'API (model in Settings)', 'API（设置中的模型）') }
]

const ENGINE_KEY = 'forge.ai.engine'
const ASK_KEY = 'forge.ai.ask'

/** Kayıtlı motor; bu bilgisayarda hazır değilse (ör. Claude Code kurulu değil) hazır olan ilki seçili gelir */
export function readEngine(): AiEngine {
  let saved: AiEngine = 'claude-code'
  try {
    const v = localStorage.getItem(ENGINE_KEY) ?? localStorage.getItem('forge.design.engine')
    if (AI_ENGINES.some((e) => e.value === v)) saved = v as AiEngine
  } catch {
    /* depolama kapalı */
  }
  return engineFor(saved)
}
function readAsk(): boolean {
  try {
    return localStorage.getItem(ASK_KEY) !== '0'
  } catch {
    return true
  }
}
export const saveEngine = (v: AiEngine): void => save(ENGINE_KEY, v)

function save(key: string, v: string): void {
  try {
    localStorage.setItem(key, v)
  } catch {
    /* tercih saklanamadı */
  }
}

export interface AiApply {
  values?: Record<string, AiValue>
  items?: Record<string, AiValue>[]
}

type Step = 'prompt' | 'asking' | 'questions' | 'filling' | 'preview'

interface Props {
  /** Pencere açılırken çağrılır: formun o anki değerleriyle tarifi */
  spec: () => AiFormSpec
  onApply: (r: AiApply) => void
  label?: ReactNode
  title?: string
  className?: string
  /** Yalnızca ikon (dar yerler için) */
  iconOnly?: boolean
}

/** Bulut (tarayıcı) sürümünde yapay zekâ masaüstündedir: düğme gösterilmez */
export function AiFillButton(p: Props) {
  const [open, setOpen] = useState(false)
  const [spec, setSpec] = useState<AiFormSpec | null>(null)
  if (isCloudMode()) return null
  const show = () => {
    setSpec(p.spec())
    setOpen(true)
  }
  return (
    <>
      <button
        type="button"
        className={`btn ai-fill-btn ${p.className ?? ''}`}
        onClick={show}
        title={
          p.title ??
          L(
            'Ne istediğinizi yazın; yapay zekâ gerekirse soru sorar ve formu sizin için doldurur',
            'Say what you want; the AI asks if it needs to and fills the form for you',
            '说明你的需求；AI 会在需要时提问，并帮你填好表单'
          )
        }
      >
        <Icon name="spark" size={14} />
        {!p.iconOnly && (p.label ?? L('Yapay zekâ ile doldur', 'Fill with AI', '用 AI 填充'))}
      </button>
      {spec && <AiFillDialog open={open} spec={spec} onClose={() => setOpen(false)} onApply={p.onApply} />}
    </>
  )
}

export function AiFillDialog({ open, spec, onClose, onApply }: { open: boolean; spec: AiFormSpec; onClose: () => void; onApply: (r: AiApply) => void }) {
  const { project, toast } = useStore()
  const [step, setStep] = useState<Step>('prompt')
  const [prompt, setPrompt] = useState('')
  const [ask, setAsk] = useState(readAsk)
  const [engine, setEngine] = useState<AiEngine>(readEngine)
  const [questions, setQuestions] = useState<AiQuestion[]>([])
  const [answers, setAnswers] = useState<string[]>([])
  const [custom, setCustom] = useState<string[]>([])
  const [result, setResult] = useState<AiFillResult | null>(null)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [error, setError] = useState('')
  const [usd, setUsd] = useState(0)
  // Pencere kapandıktan sonra gelen yanıt yok sayılır
  const run = useRef(0)
  const area = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (!open) return
    run.current++
    setStep('prompt')
    setError('')
    setResult(null)
    setQuestions([])
    setUsd(0)
    window.setTimeout(() => area.current?.focus(), 60)
  }, [open, spec])

  const close = () => {
    run.current++
    onClose()
  }

  const input = (withAnswers: AiAnswer[]) => ({ spec, prompt, answers: withAnswers, engine, project: project ?? undefined })

  const startAsk = async () => {
    const id = ++run.current
    setError('')
    setStep('asking')
    try {
      const r = await window.forge.ai.ask(input([]))
      if (id !== run.current) return
      setUsd((u) => u + r.usd)
      if (!r.questions.length) return void (await fill([], id))
      setQuestions(r.questions)
      setAnswers(r.questions.map((q) => q.options[q.recommended] ?? q.options[0] ?? ''))
      setCustom(r.questions.map(() => ''))
      setStep('questions')
    } catch (e) {
      if (id !== run.current) return
      setError((e as Error).message)
      setStep('prompt')
    }
  }

  const collected = (): AiAnswer[] => questions.map((q, i) => ({ question: q.question, answer: custom[i]?.trim() || answers[i] || '' }))

  const fill = async (withAnswers: AiAnswer[], id = ++run.current) => {
    setError('')
    setStep('filling')
    try {
      const r = await window.forge.ai.fill(input(withAnswers))
      if (id !== run.current) return
      setUsd((u) => u + r.usd)
      setResult(r)
      if (spec.mode === 'list') setPicked(new Set((r.items ?? []).map((_, i) => String(i))))
      else setPicked(new Set(changedFields(spec, r.values ?? {}).map((f) => f.key)))
      setStep('preview')
    } catch (e) {
      if (id !== run.current) return
      setError((e as Error).message)
      setStep(questions.length ? 'questions' : 'prompt')
    }
  }

  const go = () => {
    save(ASK_KEY, ask ? '1' : '0')
    if (ask) void startAsk()
    else void fill([])
  }

  const apply = () => {
    if (!result) return
    if (spec.mode === 'list') {
      const items = (result.items ?? []).filter((_, i) => picked.has(String(i)))
      if (!items.length) return
      onApply({ items })
      toast(L(`${items.length} satır eklendi`, `Added ${items.length} rows`, `已添加 ${items.length} 行`) + (usd ? ` ($${usd.toFixed(3)})` : ''), 'ok')
    } else {
      const values = Object.fromEntries(Object.entries(result.values ?? {}).filter(([k]) => picked.has(k)))
      if (!Object.keys(values).length) return
      onApply({ values })
      toast(
        L(`${Object.keys(values).length} alan dolduruldu`, `Filled ${Object.keys(values).length} fields`, `已填充 ${Object.keys(values).length} 个字段`) + (usd ? ` ($${usd.toFixed(3)})` : ''),
        'ok'
      )
    }
    close()
  }

  const togglePick = (k: string) => setPicked((s) => (s.has(k) ? new Set([...s].filter((x) => x !== k)) : new Set([...s, k])))
  const busy = step === 'asking' || step === 'filling'

  const engineSelect = (
    <label className="ai-engine" title={L('Yapay zekâ motoru', 'AI engine', 'AI 引擎')}>
      <Icon name="bolt" size={13} />
      <select
        value={engine}
        disabled={busy}
        onChange={(e) => {
          setEngine(e.target.value as AiEngine)
          save(ENGINE_KEY, e.target.value)
        }}
      >
        {engineOptions().map((e) => (
          <option key={e.value} value={e.value}>
            {e.label}
          </option>
        ))}
      </select>
    </label>
  )

  let body: ReactNode
  let footer: ReactNode
  if (step === 'prompt') {
    body = (
      <div className="ai-fill">
        <label className="field">
          <span className="field-label">{spec.mode === 'list' ? L('Ne eklensin?', 'What should be added?', '要添加哪些内容？') : L('Ne istiyorsunuz?', 'What do you want?', '你想要什么？')}</span>
          <textarea
            ref={area}
            className="input"
            rows={4}
            value={prompt}
            placeholder={
              spec.mode === 'list'
                ? L('ör. çöl bölgesi için 8 dekor objesi, düşük poligon', 'e.g. 8 props for the desert region, low poly', '例如：沙漠区域的 8 个道具，低多边形')
                : L('ör. karanlık, yağmurlu bir siberpunk şehri; gerçekçi ama abartısız', 'e.g. a dark, rainy cyberpunk city; realistic but restrained', '例如：阴暗多雨的赛博朋克城市，写实但不夸张')
            }
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) go()
            }}
          />
          <span className="field-help">
            {L(
              'Boş bırakırsanız Proje Kitabı, tasarım ve listelerinize bakıp en uygun seçenekleri kendisi seçer.',
              'Leave it empty and it picks the best options itself from your Project Bible, design and lists.',
              '留空即可，它会根据你的项目设定集、设计和清单自动选出最合适的选项。'
            )}
          </span>
        </label>
        {!!spec.examples?.length && (
          <div className="chip-row">
            {spec.examples.map((x) => (
              <button key={x} type="button" className="chip soft ai-example" onClick={() => setPrompt(x)}>
                {x}
              </button>
            ))}
          </div>
        )}
        <label className="ai-check">
          <input type="checkbox" checked={ask} onChange={(e) => setAsk(e.target.checked)} />
          <span>
            {L('Gerekirse önce bana sorular sorsun', 'Ask me questions first if needed', '需要时先向我提问')}
            <small>{L('Netleşmesi gereken kararları 1-4 kısa soruyla sorar', 'Asks 1-4 short questions about decisions that need settling', '会就待定事项提出 1–4 个简短问题')}</small>
          </span>
        </label>
        {error && <p className="ai-error">{error}</p>}
      </div>
    )
    footer = (
      <>
        {engineSelect}
        <span className="grow" />
        <button className="btn ghost" onClick={close}>
          {L('Vazgeç', 'Cancel', '取消')}
        </button>
        <button className="btn primary" onClick={go}>
          <Icon name="spark" size={14} /> {ask ? L('Devam', 'Continue', '继续') : L('Doldur', 'Fill', '填充')}
        </button>
      </>
    )
  } else if (busy) {
    body = (
      <div className="ai-wait">
        <span className="spinner big" />
        <b>
          {step === 'asking'
            ? L('İsteğiniz inceleniyor…', 'Reading your request…', '正在理解你的需求…')
            : spec.mode === 'list'
              ? L('Satırlar yazılıyor…', 'Writing the rows…', '正在生成各行…')
              : L('Form dolduruluyor…', 'Filling the form…', '正在填写表单…')}
        </b>
        <span className="muted small">
          {engine === 'api'
            ? L('Genellikle 10-40 saniye sürer', 'Usually takes 10-40 seconds', '通常需要 10–40 秒')
            : L('Bu bilgisayardaki CLI ile 20-90 saniye sürebilir', 'May take 20-90 seconds with the CLI on this computer', '使用本机 CLI 可能需要 20–90 秒')}
        </span>
      </div>
    )
    footer = (
      <>
        <span className="grow" />
        <button className="btn ghost" onClick={close}>
          {L('Vazgeç', 'Cancel', '取消')}
        </button>
      </>
    )
  } else if (step === 'questions') {
    body = (
      <div className="ai-fill">
        <p className="muted small">
          {L(
            'Birkaç kararı size bırakıyor. Önerilen seçenek işaretli; isterseniz kendi yanıtınızı yazın.',
            'It leaves a few decisions to you. The recommended option is selected; you can type your own answer.',
            '有几个决定需要你来做。已默认选中推荐选项；你也可以填写自己的答案。'
          )}
        </p>
        {questions.map((q, i) => (
          <div key={i} className="ai-q">
            <div className="ai-q-title">
              <span className="ai-q-n">{i + 1}</span>
              {q.question}
            </div>
            <div className="chip-row">
              {q.options.map((o, j) => (
                <button
                  key={j}
                  type="button"
                  className={`chip ai-opt ${!custom[i]?.trim() && answers[i] === o ? 'on' : ''}`}
                  onClick={() => {
                    setAnswers((a) => a.map((x, k) => (k === i ? o : x)))
                    setCustom((c) => c.map((x, k) => (k === i ? '' : x)))
                  }}
                >
                  {o}
                  {j === q.recommended && <span className="ai-rec">{L('önerilen', 'recommended', '推荐')}</span>}
                </button>
              ))}
              <input
                className="input ai-own"
                value={custom[i] ?? ''}
                placeholder={L('Başka…', 'Other…', '其他…')}
                onChange={(e) => setCustom((c) => c.map((x, k) => (k === i ? e.target.value : x)))}
              />
            </div>
          </div>
        ))}
        {error && <p className="ai-error">{error}</p>}
      </div>
    )
    footer = (
      <>
        {engineSelect}
        <span className="grow" />
        <button className="btn ghost" onClick={() => setStep('prompt')}>
          {L('Geri', 'Back', '返回')}
        </button>
        <button className="btn" onClick={() => void fill([])} title={L('Sorulara yanıt vermeden kendisi karar versin', 'Let it decide without your answers', '跳过问题，让它自行决定')}>
          {L('Sen karar ver', 'You decide', '你来决定')}
        </button>
        <button className="btn primary" onClick={() => void fill(collected())}>
          <Icon name="spark" size={14} /> {L('Doldur', 'Fill', '填充')}
        </button>
      </>
    )
  } else {
    body = <Preview spec={spec} result={result!} picked={picked} toggle={togglePick} setPicked={setPicked} />
    const n = picked.size
    footer = (
      <>
        {usd > 0 && <span className="muted small">${usd.toFixed(3)}</span>}
        <span className="grow" />
        <button className="btn ghost" onClick={() => setStep('prompt')}>
          {L('İsteği değiştir', 'Change request', '修改需求')}
        </button>
        <button className="btn" onClick={() => void fill(collected())}>
          <Icon name="refresh" size={14} /> {L('Yeniden üret', 'Regenerate', '重新生成')}
        </button>
        <button className="btn primary" disabled={!n} onClick={apply}>
          <Icon name="check" size={14} /> {spec.mode === 'list' ? L(`${n} satırı ekle`, `Add ${n} rows`, `添加 ${n} 行`) : L(`${n} alanı uygula`, `Apply ${n} fields`, `应用 ${n} 个字段`)}
        </button>
      </>
    )
  }

  return (
    <Modal
      open={open}
      onClose={close}
      size="lg"
      icon={<Icon name="spark" size={18} />}
      title={spec.title}
      sub={
        step === 'preview'
          ? L('Önerilenleri gözden geçirin; yalnızca işaretledikleriniz uygulanır', 'Review the suggestions; only the ones you tick are applied', '查看建议；只会应用你勾选的项')
          : step === 'questions'
            ? L('Birkaç kısa soru', 'A few short questions', '几个简短的问题')
            : L('Yapay zekâ ile doldur', 'Fill with AI', '用 AI 填充')
      }
      footer={footer}
    >
      {body}
    </Modal>
  )
}

function Preview({ spec, result, picked, toggle, setPicked }: { spec: AiFormSpec; result: AiFillResult; picked: Set<string>; toggle: (k: string) => void; setPicked: (s: Set<string>) => void }) {
  if (spec.mode === 'list') {
    const items = result.items ?? []
    const [main, ...rest] = spec.fields
    return (
      <div className="ai-fill">
        {result.note && <p className="ai-note">{result.note}</p>}
        {items.length === 0 ? (
          <p className="muted">
            {L('Eklenecek yeni satır önerilmedi (hepsi listede olabilir).', 'No new rows were suggested (they may all be in the list).', '没有建议新增的行（它们可能都已经在列表中了）。')}
          </p>
        ) : (
          <>
            <div className="row between ai-all">
              <span className="muted small">{L(`${items.length} öneri`, `${items.length} suggestions`, `${items.length} 条建议`)}</span>
              <button className="btn ghost small" onClick={() => setPicked(picked.size === items.length ? new Set() : new Set(items.map((_, i) => String(i))))}>
                {picked.size === items.length ? L('Hiçbirini seçme', 'Select none', '全不选') : L('Hepsini seç', 'Select all', '全选')}
              </button>
            </div>
            <ul className="ai-items">
              {items.map((it, i) => (
                <li key={i} className={picked.has(String(i)) ? 'on' : ''} onClick={() => toggle(String(i))}>
                  <input type="checkbox" readOnly checked={picked.has(String(i))} />
                  <div>
                    <b>{showValue(main, it[main.key])}</b>
                    <div className="ai-kv">
                      {rest
                        .filter((f) => showValue(f, it[f.key]))
                        .map((f) => (
                          <span key={f.key}>
                            <i>{f.label}:</i> {f.type === 'color' && <span className="ai-swatch" style={{ background: String(it[f.key]) }} />}
                            {showValue(f, it[f.key])}
                          </span>
                        ))}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    )
  }
  const values = result.values ?? {}
  const fields = changedFields(spec, values)
  return (
    <div className="ai-fill">
      {result.note && <p className="ai-note">{result.note}</p>}
      {fields.length === 0 ? (
        <p className="muted">{L('Önerilen değerler şimdikilerle aynı; değiştirilecek bir şey yok.', 'The suggestions match the current values; nothing to change.', '建议与当前值相同，无需更改。')}</p>
      ) : (
        <table className="ai-diff">
          <tbody>
            {fields.map((f) => {
              const old = showValue(f, spec.current?.[f.key])
              return (
                <tr key={f.key} className={picked.has(f.key) ? 'on' : ''} onClick={() => toggle(f.key)}>
                  <td className="ai-cb">
                    <input type="checkbox" readOnly checked={picked.has(f.key)} />
                  </td>
                  <th>{f.label}</th>
                  <td>
                    {old && <div className="ai-old">{old}</div>}
                    <div className="ai-new">
                      {f.type === 'color' && <span className="ai-swatch" style={{ background: String(values[f.key]) }} />}
                      {showValue(f, values[f.key])}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </div>
  )
}
