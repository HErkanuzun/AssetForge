// SPDX-License-Identifier: AGPL-3.0-only
// Ayarlar → Kalite: üretim türüne göre eşik / deneme / art arda hatada dur, denetçinin neye önem vereceği,
// yapay zekâyla ayarlama ve model karnesi (hangi model hangi işte ne puan alıyor, en çok neyde zorlanıyor).
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { CardHead, Empty } from './overlay'
import { Icon, type IconName } from './icons'
import { useStore } from '../store'
import { L } from '../../../shared/i18n'
import {
  defaultQuality,
  PRODUCTION_KINDS,
  QUALITY_CRITERIA,
  type Emphasis,
  type ProductionKind,
  type QualityCriterion,
  type QualityRule,
  type QualitySettings,
  type Strictness
} from '../../../shared/quality'
import {
  CAPABILITIES,
  generatorLabel,
  PRODUCES_LABEL,
  scorecards,
  STYLE_BUCKETS,
  STYLE_LABEL,
  suggestFor,
  TAG_LABEL,
  verdict,
  type QualityEntry,
  type ModelCard,
  type Produces,
  type Verdict
} from '../../../shared/modelScore'

const KIND: () => Record<ProductionKind, { label: string; icon: IconName }> = () => ({
  model3d: { label: L('3D model', '3D model', '3D 模型'), icon: 'cube' },
  image: { label: L('2D görsel', '2D image', '2D 图像'), icon: 'image' },
  texture: { label: L('Doku', 'Texture', '纹理'), icon: 'texture' },
  sound: { label: L('Ses efekti ve ses', 'Sound effects and voice', '音效与语音'), icon: 'sound' },
  music: { label: L('Müzik', 'Music', '音乐'), icon: 'music' },
  animation: { label: L('Animasyon', 'Animation', '动画'), icon: 'anim' },
  vfx: { label: L('VFX', 'VFX', '特效'), icon: 'fire' },
  other: { label: L('Diğer', 'Other', '其他'), icon: 'flow' }
})

const CRITERION: () => Record<QualityCriterion, { label: string; help: string }> = () => ({
  brief: { label: L('Brief’e uyum', 'Fit to the brief', '符合简报'), help: L('Doğru nesne, istenen parçaların hepsi', 'Right object, every requested part', '对象正确，包含所有要求的部件') },
  palette: { label: L('Palet ve renk', 'Palette and color', '调色板与颜色'), help: L('Proje Kitabı paletine yakınlık', 'Closeness to the Project Bible palette', '接近项目设定集调色板') },
  proportions: { label: L('Oran ve boyut', 'Proportions and size', '比例与尺寸'), help: L('Gerçek ölçülere uygunluk', 'Matches the real-world size', '符合真实尺寸') },
  style: { label: L('Stil ve gerçekçilik', 'Style and realism', '风格与写实度'), help: L('Sanat yönüne uyum', 'Fits the art direction', '符合艺术方向') },
  technical: {
    label: L('Teknik hazırlık', 'Technical readiness', '技术规范'),
    help: L('Üçgen, UV, topoloji, döngü noktası', 'Triangles, UVs, topology, loop points', '三角面、UV、拓扑、循环点')
  },
  cleanliness: {
    label: L('Temizlik', 'Cleanliness', '整洁度'),
    help: L('Kopuk parça, delik, arka plan kalıntısı yok', 'No floating parts, holes, background leftovers', '没有漂浮部件、破洞或背景残留')
  }
})

const EXAMPLES = (): string[] => [
  L('3D modellerde 2 hatada dur, sesler daha esnek olsun', 'Stop 3D models after 2 failures, be more lenient with sounds', '3D 模型连续失败 2 次后停止，对声音宽松一些'),
  L('Kredi harcamayı azalt: yeniden deneme 1, art arda 2 hatada dur', 'Spend fewer credits: 1 retry, stop after 2 failures in a row', '少花额度：重试 1 次，连续失败 2 次后停止'),
  L('Palet renklerine birebir uyum arama, biçim ve temizlik önemli', 'Do not demand exact palette colors; shape and cleanliness matter', '不要求调色板颜色完全一致，形状和整洁度更重要'),
  L('Eşik tutmazsa durma, en iyi denemeyle devam et', 'If the threshold is not met, keep the best try instead of stopping', '达不到阈值时不要停止，保留最佳的一次尝试')
]

const VERDICT: () => Record<Verdict, { label: string; cls: string }> = () => ({
  reliable: { label: L('Güvenilir', 'Reliable', '可靠'), cls: 'ok' },
  mixed: { label: L('Karışık', 'Mixed', '时好时坏'), cls: 'accent' },
  struggling: { label: L('Zorlanıyor', 'Struggling', '较吃力'), cls: 'pink' },
  unproven: { label: L('Az veri', 'Little data', '数据不足'), cls: '' }
})

function Seg<T extends string>(props: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; small?: boolean }) {
  return (
    <div className={`seg ${props.small ? 'small' : ''}`} role="radiogroup">
      {props.options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={props.value === o.value} className={props.value === o.value ? 'on' : ''} onClick={() => props.onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

function Card({ title, desc, children, right }: { title: string; desc?: ReactNode; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="card">
      <CardHead title={title} desc={desc}>
        {right}
      </CardHead>
      {children}
    </section>
  )
}

/** Kural değişikliklerinin okunur listesi (yapay zekâ önerisinin önizlemesi için) */
function diffQuality(a: QualitySettings, b: QualitySettings): string[] {
  const out: string[] = []
  const k = KIND()
  const show = (r: QualityRule, f: keyof QualityRule): string => {
    const v = r[f]
    if (v === undefined) return L('hattaki', 'pipeline', '管线')
    if (f === 'onFail') return v === 'best' ? L('en iyiyle devam', 'keep best', '保留最佳') : L('durdur', 'stop', '停止')
    return String(v)
  }
  const names: Record<keyof QualityRule, string> = {
    stopAfter: L('art arda hata limiti', 'failures-in-a-row limit', '连续失败上限'),
    minScore: L('eşik', 'threshold', '阈值'),
    retries: L('yeniden deneme', 'retries', '重试次数'),
    onFail: L('tutmazsa', 'if not met', '未达标时')
  }
  for (const kind of PRODUCTION_KINDS)
    for (const f of Object.keys(names) as (keyof QualityRule)[])
      if (a.rules[kind][f] !== b.rules[kind][f]) out.push(`${k[kind].label}: ${names[f]} ${show(a.rules[kind], f)} → ${show(b.rules[kind], f)}`)
  const st = { lenient: L('esnek', 'lenient', '宽松'), balanced: L('dengeli', 'balanced', '均衡'), strict: L('katı', 'strict', '严格') }
  if (a.strictness !== b.strictness) out.push(`${L('Katılık', 'Strictness', '严格程度')}: ${st[a.strictness]} → ${st[b.strictness]}`)
  const em = { ignore: L('önemsiz', 'ignore', '忽略'), normal: 'normal', important: L('önemli', 'important', '重要') }
  for (const c of QUALITY_CRITERIA) if (a.criteria[c] !== b.criteria[c]) out.push(`${CRITERION()[c].label}: ${em[a.criteria[c]]} → ${em[b.criteria[c]]}`)
  if (a.notes.trim() !== b.notes.trim()) out.push(`${L('Denetçi notu', 'Reviewer note', '审核备注')}: “${b.notes.trim() || '—'}”`)
  return out
}

export default function QualitySettingsPanel() {
  const { settings, setSettings, toast } = useStore()
  const q = settings?.quality ?? defaultQuality()
  const save = async (next: QualitySettings): Promise<void> => {
    setSettings(await window.forge.settings.set({ quality: next }))
  }
  const setRule = (kind: ProductionKind, patch: Partial<QualityRule>): void => {
    const rule: QualityRule = { ...q.rules[kind], ...patch }
    for (const f of ['minScore', 'retries', 'onFail'] as const) if (rule[f] === undefined) delete rule[f]
    void save({ ...q, rules: { ...q.rules, [kind]: rule } })
  }

  // Yapay zekâ ile ayarlama
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [proposal, setProposal] = useState<{ settings: QualitySettings; note: string } | null>(null)
  const ask = async (): Promise<void> => {
    setBusy(true)
    setError('')
    setProposal(null)
    try {
      const r = await window.forge.quality.ai({ prompt: text, current: q })
      setProposal({ settings: r.settings, note: r.note })
      if (r.usd) toast(`$${r.usd.toFixed(3)}`, 'info')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const changes = proposal ? diffQuality(q, proposal.settings) : []

  // Model karnesi
  const [ledger, setLedger] = useState<QualityEntry[] | null>(null)
  const [kindFilter, setKindFilter] = useState<ProductionKind | 'all'>('all')
  const [confirmClear, setConfirmClear] = useState(false)
  useEffect(() => {
    void window.forge.quality.ledger().then(setLedger)
  }, [])
  const cards = useMemo(() => scorecards((ledger ?? []).filter((e) => kindFilter === 'all' || e.kind === kindFilter)), [ledger, kindFilter])
  const allCards = useMemo(() => scorecards(ledger ?? []), [ledger])
  const kindsSeen = useMemo(() => [...new Set((ledger ?? []).map((e) => e.kind))], [ledger])

  const k = KIND()
  const scoreOpts = [{ value: '', label: L('Hattaki', 'Pipeline', '管线') }, ...[5, 6, 6.5, 7, 7.5, 8, 8.5, 9].map((n) => ({ value: String(n), label: String(n) }))]
  const retryOpts = [{ value: '', label: L('Hattaki', 'Pipeline', '管线') }, ...[0, 1, 2, 3, 4].map((n) => ({ value: String(n), label: String(n) }))]
  const failOpts = [
    { value: '', label: L('Hattaki', 'Pipeline', '管线') },
    { value: 'stop', label: L('Durdur', 'Stop', '停止') },
    { value: 'best', label: L('En iyiyle devam', 'Keep the best', '保留最佳') }
  ]

  return (
    <>
      <Card
        title={L('Yapay zekâ ile ayarla', 'Set it up with AI', '用 AI 调整')}
        desc={L(
          'Ne istediğinizi anlatın; yapay zekâ aşağıdaki ayarları değiştirmeyi önerir. Uygulamadan önce neyin değişeceğini görürsünüz.',
          'Describe what you want; the AI suggests changes to the settings below. You see what will change before applying.',
          '描述你的需求，AI 会建议如何修改下方设置；应用前可先查看具体改动。'
        )}
      >
        <div className="gen">
          <textarea
            className="input"
            rows={2}
            value={text}
            placeholder={L(
              'Ör. “Sesler esnek olsun, 3D modelde 2 hatada dur, palet uyumunu önemseme”',
              'E.g. “Be lenient with sounds, stop 3D after 2 failures, do not weigh palette fit”',
              '例如：“对声音宽松一些，3D 连续失败 2 次后停止，不看重调色板匹配”'
            )}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && text.trim() && !busy) void ask()
            }}
          />
          <div className="chip-row">
            {EXAMPLES().map((x) => (
              <button key={x} type="button" className="chip soft ai-example" onClick={() => setText(x)}>
                {x}
              </button>
            ))}
          </div>
          <div className="row" style={{ gap: 8, justifyContent: 'flex-end' }}>
            <button className="btn primary" disabled={busy || !text.trim()} onClick={() => void ask()}>
              {busy ? <span className="spinner" /> : <Icon name="wand" size={14} />} {L('Öner', 'Suggest', '建议')}
            </button>
          </div>
          {error && <div className="ai-error">{error}</div>}
          {proposal && (
            <div className="qa-proposal">
              {proposal.note && <p className="ai-note">{proposal.note}</p>}
              {changes.length ? (
                <ul className="qa-changes">
                  {changes.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              ) : (
                <p className="muted small">{L('Değişecek bir şey yok.', 'Nothing would change.', '不会有任何改动。')}</p>
              )}
              <div className="row" style={{ gap: 8, justifyContent: 'flex-end' }}>
                <button className="btn ghost" onClick={() => setProposal(null)}>
                  {L('Vazgeç', 'Discard', '放弃')}
                </button>
                <button
                  className="btn primary"
                  disabled={!changes.length}
                  onClick={async () => {
                    await save(proposal.settings)
                    setProposal(null)
                    toast(L('Kalite ayarları güncellendi', 'Quality settings updated', '质量设置已更新'), 'ok')
                  }}
                >
                  <Icon name="check" size={14} /> {L('Uygula', 'Apply', '应用')}
                </button>
              </div>
            </div>
          )}
        </div>
      </Card>

      <Card
        title={L('Üretim türüne göre kurallar', 'Rules per production kind', '按生成类型设置规则')}
        desc={L(
          'Aynı anda başlatılan işlerde bir tür üst üste bu kadar kez kalite kontrolünü geçemezse o türün kalan işleri başlatılmaz; kredi boşa gitmez. Geçen bir iş sayacı sıfırlar. “Hattaki” = hattaki kalite kontrol adımının değeri.',
          'In jobs started together, when one kind fails the quality check this many times in a row, the rest of that kind is not started, so no credits are wasted. A passing job resets the count. “Pipeline” = the value in the pipeline’s quality check step.',
          '同一批启动的任务中，如果某一类型连续未通过质量检查达到设定次数，该类型剩余的任务就不再启动，避免浪费额度。有任务通过后计数清零。“管线”表示使用管线中质量检查步骤的设置。'
        )}
      >
        <div className="qa-rules" role="table">
          <div className="qa-row qa-headrow" role="row">
            <span role="columnheader">{L('Tür', 'Kind', '类型')}</span>
            <span role="columnheader" title={L('0 = hiç durma', '0 = never stop', '0 表示从不停止')}>
              {L('Art arda hata', 'Failures in a row', '连续失败')}
            </span>
            <span role="columnheader">{L('Eşik', 'Threshold', '阈值')}</span>
            <span role="columnheader">{L('Yeniden deneme', 'Retries', '重试次数')}</span>
            <span role="columnheader">{L('Tutmazsa', 'If not met', '未达标时')}</span>
          </div>
          {PRODUCTION_KINDS.map((kind) => {
            const r = q.rules[kind]
            return (
              <div key={kind} className="qa-row" role="row">
                <span className="qa-kind" role="cell">
                  <Icon name={k[kind].icon} size={15} /> {k[kind].label}
                </span>
                <span role="cell" className="qa-stop" data-label={L('Art arda hata', 'Failures in a row', '连续失败')}>
                  <button
                    type="button"
                    className="btn ghost icon-only"
                    aria-label={L('Azalt', 'Decrease', '减少')}
                    disabled={r.stopAfter <= 0}
                    onClick={() => setRule(kind, { stopAfter: r.stopAfter - 1 })}
                  >
                    −
                  </button>
                  <b>{r.stopAfter === 0 ? L('kapalı', 'off', '关闭') : r.stopAfter}</b>
                  <button
                    type="button"
                    className="btn ghost icon-only"
                    aria-label={L('Artır', 'Increase', '增加')}
                    disabled={r.stopAfter >= 50}
                    onClick={() => setRule(kind, { stopAfter: r.stopAfter + 1 })}
                  >
                    +
                  </button>
                </span>
                <span role="cell" data-label={L('Eşik', 'Threshold', '阈值')}>
                  <select
                    className="input"
                    value={r.minScore === undefined ? '' : String(r.minScore)}
                    onChange={(e) => setRule(kind, { minScore: e.target.value ? Number(e.target.value) : undefined })}
                  >
                    {scoreOpts.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </span>
                <span role="cell" data-label={L('Yeniden deneme', 'Retries', '重试次数')}>
                  <select className="input" value={r.retries === undefined ? '' : String(r.retries)} onChange={(e) => setRule(kind, { retries: e.target.value ? Number(e.target.value) : undefined })}>
                    {retryOpts.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </span>
                <span role="cell" data-label={L('Tutmazsa', 'If not met', '未达标时')}>
                  <select className="input" value={r.onFail ?? ''} onChange={(e) => setRule(kind, { onFail: (e.target.value || undefined) as QualityRule['onFail'] })}>
                    {failOpts.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </span>
              </div>
            )
          })}
        </div>
        <p className="muted small" style={{ marginTop: 10 }}>
          {L(
            'Denetçi bir sorunun prompt’la düzelmeyeceğini söylerse (ör. tek görselden 3D’de arka yüz) ya da teknik bir hata varsa (üçgen bütçesi, UV) yeniden deneme yapılmaz.',
            'When the reviewer says an issue cannot be fixed by the prompt (e.g. hidden back sides in single-image 3D) or there is a technical failure (triangle budget, UVs), no retry is made.',
            '如果审核员指出某个问题无法通过提示词解决（例如单张图像生成 3D 时看不到背面），或者出现技术问题（三角面预算、UV），则不会重试。'
          )}
        </p>
      </Card>

      <Card
        title={L('Denetçi neye baksın', 'What the reviewer weighs', '审核员关注什么')}
        desc={L('Tüm kalite kontrol adımlarına eklenir.', 'Added to every quality check step.', '会添加到每个质量检查步骤中。')}
      >
        <div className="qa-crit">
          <div className="qa-crit-row">
            <span>
              <b>{L('Katılık', 'Strictness', '严格程度')}</b>
              <span className="muted small">
                {L(
                  'Esnek: küçük düzeltmeyle kullanılabilen geçer. Katı: düzeltmesiz kullanılabilen geçer.',
                  'Lenient: usable after small fixes passes. Strict: only ship-ready passes.',
                  '宽松：稍作修改后可用即算通过。严格：只有可直接发布才通过。'
                )}
              </span>
            </span>
            <Seg<Strictness>
              value={q.strictness}
              onChange={(v) => void save({ ...q, strictness: v })}
              options={[
                { value: 'lenient', label: L('Esnek', 'Lenient', '宽松') },
                { value: 'balanced', label: L('Dengeli', 'Balanced', '均衡') },
                { value: 'strict', label: L('Katı', 'Strict', '严格') }
              ]}
            />
          </div>
          {QUALITY_CRITERIA.map((c) => (
            <div key={c} className="qa-crit-row">
              <span>
                <b>{CRITERION()[c].label}</b>
                <span className="muted small">{CRITERION()[c].help}</span>
              </span>
              <Seg<Emphasis>
                small
                value={q.criteria[c]}
                onChange={(v) => void save({ ...q, criteria: { ...q.criteria, [c]: v } })}
                options={[
                  { value: 'ignore', label: L('Önemsiz', 'Ignore', '忽略') },
                  { value: 'normal', label: L('Normal', 'Normal', '普通') },
                  { value: 'important', label: L('Önemli', 'Important', '重要') }
                ]}
              />
            </div>
          ))}
          <label className="qa-notes">
            <b>{L('Denetçiye not', 'Note for the reviewer', '给审核员的备注')}</b>
            <NotesInput value={q.notes} onSave={(notes) => void save({ ...q, notes })} />
          </label>
        </div>
      </Card>

      <Card
        title={L('Model karnesi', 'Model scorecard', '模型评分卡')}
        desc={L(
          'Her kalite kontrolü buraya yazılır: hangi model hangi işte ne puan aldı, en çok neyde zorlandı. Bu bilgisayardaki tüm projelerden toplanır.',
          'Every quality check is recorded here: which model scored what on which job and where it struggled most. Collected from all projects on this computer.',
          '每次质量检查都会记录在这里：哪个模型在哪个任务上得了多少分、最常卡在哪里。数据来自这台电脑上的所有项目。'
        )}
        right={
          ledger && ledger.length > 0 ? (
            confirmClear ? (
              <span className="row" style={{ gap: 6 }}>
                <button className="btn ghost" onClick={() => setConfirmClear(false)}>
                  {L('Vazgeç', 'Cancel', '取消')}
                </button>
                <button
                  className="btn danger"
                  onClick={async () => {
                    await window.forge.quality.clear()
                    setLedger([])
                    setConfirmClear(false)
                  }}
                >
                  {L('Karneyi sıfırla', 'Reset the scorecard', '重置评分卡')}
                </button>
              </span>
            ) : (
              <button className="btn ghost" onClick={() => setConfirmClear(true)}>
                <Icon name="trash" size={14} /> {L('Sıfırla', 'Reset', '重置')}
              </button>
            )
          ) : undefined
        }
      >
        {ledger === null ? (
          <div className="muted small">
            <span className="spinner" /> {L('Yükleniyor…', 'Loading…', '正在加载…')}
          </div>
        ) : ledger.length === 0 ? (
          <Empty
            icon={<Icon name="gauge" size={22} />}
            title={L('Henüz puanlanmış üretim yok', 'No scored production yet', '还没有评分记录')}
            text={L(
              'Kalite kontrol adımı olan bir hat çalıştırınca modeller burada puanlanır.',
              'Run a pipeline with a quality check step and the models are scored here.',
              '运行带质量检查步骤的管线后，模型的评分会显示在这里。'
            )}
          />
        ) : (
          <>
            {kindsSeen.length > 1 && (
              <div className="jq-filters" style={{ marginBottom: 10 }}>
                {(['all', ...kindsSeen] as (ProductionKind | 'all')[]).map((x) => (
                  <button key={x} className={`jq-f ${kindFilter === x ? 'on' : ''}`} onClick={() => setKindFilter(x)}>
                    {x === 'all' ? L('Tümü', 'All', '全部') : k[x].label}
                  </button>
                ))}
              </div>
            )}
            <div className="qa-cards">
              {cards.map((c, i) => (
                <ScoreCard key={c.key} card={c} rank={i + 1} all={allCards} />
              ))}
            </div>
          </>
        )}
      </Card>

      <CapabilityMap />
    </>
  )
}

/** Not alanı: her tuşta değil, odaktan çıkınca kaydeder */
function NotesInput({ value, onSave }: { value: string; onSave: (v: string) => void }) {
  const [v, setV] = useState(value)
  useEffect(() => setV(value), [value])
  return (
    <textarea
      className="input"
      rows={2}
      value={v}
      maxLength={1200}
      placeholder={L('Ör. “Paslı yüzeyler kusur sayılmaz; ışık gömülü olmasın”', 'E.g. “Rusty surfaces are not defects; no baked lighting”', '例如：“生锈的表面不算缺陷，不要烘焙光照”')}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => v !== value && onSave(v)}
    />
  )
}

function ScoreCard({ card: c, rank, all }: { card: ModelCard; rank: number; all: ModelCard[] }) {
  const v = verdict(c)
  const V = VERDICT()[v]
  const tags = TAG_LABEL() as Record<string, string>
  const styles = STYLE_LABEL()
  const sug = v === 'struggling' ? suggestFor(c, all) : null
  return (
    <article className={`qa-card ${v}`}>
      <header>
        <span className="qa-rank">{rank}</span>
        <span className="qa-name" title={`${c.label} (${c.gen} · ${c.model || '—'})`}>
          <small>{generatorLabel(c.gen)}</small>
          <b>{c.label.slice(generatorLabel(c.gen).length).replace(/^ · /, '') || generatorLabel(c.gen)}</b>
        </span>
        <span className={`chip ${V.cls}`}>{V.label}</span>
      </header>
      <div className="qa-stats">
        <span>
          <b>{c.avg}</b>
          <small>{L('ort. puan', 'avg score', '平均分')}</small>
        </span>
        <span>
          <b>{Math.round(c.rate * 100)}%</b>
          <small>
            {L('geçti', 'passed', '通过')} · {c.passes}/{c.tries}
          </small>
        </span>
        <span>
          <b className={c.trend > 0.2 ? 'up' : c.trend < -0.2 ? 'down' : ''}>
            {c.trend > 0.2 ? '↗' : c.trend < -0.2 ? '↘' : '→'} {c.last}
          </b>
          <small>{L('son puan', 'last score', '最近得分')}</small>
        </span>
      </div>
      <div className="qa-bar" aria-hidden>
        <i style={{ transform: `scaleX(${c.rate})` }} />
      </div>
      {Object.keys(c.styles).length > 0 && (
        <div className="qa-line">
          <small>{L('İstenen stil', 'Requested style', '要求的风格')}</small>
          {STYLE_BUCKETS.filter((s) => c.styles[s]).map((s) => (
            <span key={s} className={`chip soft ${c.styles[s]!.rate >= 0.7 ? 'ok' : c.styles[s]!.rate < 0.34 ? 'pink' : ''}`} title={`${c.styles[s]!.tries} ${L('deneme', 'tries', '尝试')}`}>
              {styles[s]} {c.styles[s]!.avg}
            </span>
          ))}
        </div>
      )}
      {c.tags.length > 0 && (
        <div className="qa-line">
          <small>{L('En çok', 'Most often', '最常见')}</small>
          {c.tags.slice(0, 4).map((t) => (
            <span key={t.tag} className="chip soft">
              {tags[t.tag] ?? t.tag} ×{t.n}
            </span>
          ))}
        </div>
      )}
      {c.limitRate >= 0.5 && c.tries - c.passes >= 2 && (
        <p className="qa-hint">
          <Icon name="alert" size={13} />{' '}
          {L(
            'Hataların çoğu denetçiye göre prompt’la düzelmiyor: bu iş bu modelin sınırında olabilir.',
            'Most failures cannot be fixed by the prompt, according to the reviewer: this job may be beyond this model.',
            '据审核员判断，多数失败无法通过提示词解决：这个任务可能超出了该模型的能力范围。'
          )}
        </p>
      )}
      {sug && (sug.better.length > 0 || sug.untried.length > 0) && (
        <p className="qa-hint">
          <Icon name="spark" size={13} /> {L('Dene:', 'Try:', '试试：')}{' '}
          {[...sug.better.map((b) => `${b.label} (${Math.round(b.rate * 100)}%)`), ...sug.untried.slice(0, 3).map((g) => generatorLabel(g))].join(' · ')}
        </p>
      )}
    </article>
  )
}

const FIT_DOT: Record<string, string> = { good: '●', ok: '◐', weak: '○' }

/** Üreticilerin ne üretebildiği ve hangi stilde ne kadar iyi olduğu (başlangıç bilgisi) */
function CapabilityMap() {
  const produces: Produces[] = ['image', 'model3d', 'texture', 'sound', 'music', 'voice', 'animation']
  const pl = PRODUCES_LABEL()
  const sl = STYLE_LABEL()
  const styles = STYLE_BUCKETS.filter((s) => s !== 'other')
  const fit = { good: L('iyi', 'good', '良好'), ok: L('orta', 'fair', '一般'), weak: L('zayıf', 'weak', '较弱') }
  return (
    <Card
      title={L('Yetenek haritası', 'Capability map', '能力一览')}
      desc={L(
        'Bağlanabilen üreticilerin ne üretebildiği ve bilinen sınırları. Başlangıç bilgisidir; asıl sıralama yukarıdaki karnede sizin üretimlerinizin puanlarından çıkar.',
        'What each connectable generator can make and its known limits. This is a starting point; the real ranking comes from your own results in the scorecard above.',
        '各可连接生成器的生成能力与已知限制。这只是起点，真正的排名取决于你在上方评分卡中的实际结果。'
      )}
    >
      <div className="qa-cap-wrap">
        <table className="qa-cap">
          <thead>
            <tr>
              <th>{L('Üretici', 'Generator', '生成器')}</th>
              {produces.map((p) => (
                <th key={p}>{pl[p]}</th>
              ))}
              {styles.map((s) => (
                <th key={s} className="qa-style">
                  {sl[s]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Object.entries(CAPABILITIES).map(([gen, cap]) => (
              <tr key={gen} title={cap.notes().join('\n')}>
                <td>
                  {generatorLabel(gen)}
                  {cap.notes().length > 0 && <span className="qa-note-dot" aria-label={cap.notes().join('. ')} />}
                </td>
                {produces.map((p) => (
                  <td key={p} className={cap.produces.includes(p) ? 'yes' : 'no'}>
                    {cap.produces.includes(p) ? '✓' : '–'}
                  </td>
                ))}
                {styles.map((s) => (
                  <td key={s} className={`fit ${cap.styles[s] ?? ''}`} title={cap.styles[s] ? fit[cap.styles[s]!] : L('bilinmiyor', 'unknown', '未知')}>
                    {cap.styles[s] ? FIT_DOT[cap.styles[s]!] : ''}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted small" style={{ marginTop: 8 }}>
        ● {fit.good} · ◐ {fit.ok} · ○ {fit.weak} — {L('Satırın üzerine gelince bilinen sınırlar görünür.', 'Hover a row to see its known limits.', '将鼠标悬停在行上可查看已知限制。')}
      </p>
    </Card>
  )
}
