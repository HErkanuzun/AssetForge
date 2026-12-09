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
  model3d: { label: L('3D model', '3D model'), icon: 'cube' },
  image: { label: L('2D görsel', '2D image'), icon: 'image' },
  texture: { label: L('Doku', 'Texture'), icon: 'texture' },
  sound: { label: L('Ses efekti ve ses', 'Sound effects and voice'), icon: 'sound' },
  music: { label: L('Müzik', 'Music'), icon: 'music' },
  animation: { label: L('Animasyon', 'Animation'), icon: 'anim' },
  vfx: { label: 'VFX', icon: 'fire' },
  other: { label: L('Diğer', 'Other'), icon: 'flow' }
})

const CRITERION: () => Record<QualityCriterion, { label: string; help: string }> = () => ({
  brief: { label: L('Brief’e uyum', 'Fit to the brief'), help: L('Doğru nesne, istenen parçaların hepsi', 'Right object, every requested part') },
  palette: { label: L('Palet ve renk', 'Palette and color'), help: L('Proje Kitabı paletine yakınlık', 'Closeness to the Project Bible palette') },
  proportions: { label: L('Oran ve boyut', 'Proportions and size'), help: L('Gerçek ölçülere uygunluk', 'Matches the real-world size') },
  style: { label: L('Stil ve gerçekçilik', 'Style and realism'), help: L('Sanat yönüne uyum', 'Fits the art direction') },
  technical: { label: L('Teknik hazırlık', 'Technical readiness'), help: L('Üçgen, UV, topoloji, döngü noktası', 'Triangles, UVs, topology, loop points') },
  cleanliness: { label: L('Temizlik', 'Cleanliness'), help: L('Kopuk parça, delik, arka plan kalıntısı yok', 'No floating parts, holes, background leftovers') }
})

const EXAMPLES = (): string[] => [
  L('3D modellerde 2 hatada dur, sesler daha esnek olsun', 'Stop 3D models after 2 failures, be more lenient with sounds'),
  L('Kredi harcamayı azalt: yeniden deneme 1, art arda 2 hatada dur', 'Spend fewer credits: 1 retry, stop after 2 failures in a row'),
  L('Palet renklerine birebir uyum arama, biçim ve temizlik önemli', 'Do not demand exact palette colors; shape and cleanliness matter'),
  L('Eşik tutmazsa durma, en iyi denemeyle devam et', 'If the threshold is not met, keep the best try instead of stopping')
]

const VERDICT: () => Record<Verdict, { label: string; cls: string }> = () => ({
  reliable: { label: L('Güvenilir', 'Reliable'), cls: 'ok' },
  mixed: { label: L('Karışık', 'Mixed'), cls: 'accent' },
  struggling: { label: L('Zorlanıyor', 'Struggling'), cls: 'pink' },
  unproven: { label: L('Az veri', 'Little data'), cls: '' }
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
    if (v === undefined) return L('hattaki', 'pipeline')
    if (f === 'onFail') return v === 'best' ? L('en iyiyle devam', 'keep best') : L('durdur', 'stop')
    return String(v)
  }
  const names: Record<keyof QualityRule, string> = {
    stopAfter: L('art arda hata limiti', 'failures-in-a-row limit'),
    minScore: L('eşik', 'threshold'),
    retries: L('yeniden deneme', 'retries'),
    onFail: L('tutmazsa', 'if not met')
  }
  for (const kind of PRODUCTION_KINDS)
    for (const f of Object.keys(names) as (keyof QualityRule)[])
      if (a.rules[kind][f] !== b.rules[kind][f]) out.push(`${k[kind].label}: ${names[f]} ${show(a.rules[kind], f)} → ${show(b.rules[kind], f)}`)
  const st = { lenient: L('esnek', 'lenient'), balanced: L('dengeli', 'balanced'), strict: L('katı', 'strict') }
  if (a.strictness !== b.strictness) out.push(`${L('Katılık', 'Strictness')}: ${st[a.strictness]} → ${st[b.strictness]}`)
  const em = { ignore: L('önemsiz', 'ignore'), normal: 'normal', important: L('önemli', 'important') }
  for (const c of QUALITY_CRITERIA) if (a.criteria[c] !== b.criteria[c]) out.push(`${CRITERION()[c].label}: ${em[a.criteria[c]]} → ${em[b.criteria[c]]}`)
  if (a.notes.trim() !== b.notes.trim()) out.push(`${L('Denetçi notu', 'Reviewer note')}: “${b.notes.trim() || '—'}”`)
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
  const scoreOpts = [{ value: '', label: L('Hattaki', 'Pipeline') }, ...[5, 6, 6.5, 7, 7.5, 8, 8.5, 9].map((n) => ({ value: String(n), label: String(n) }))]
  const retryOpts = [{ value: '', label: L('Hattaki', 'Pipeline') }, ...[0, 1, 2, 3, 4].map((n) => ({ value: String(n), label: String(n) }))]
  const failOpts = [
    { value: '', label: L('Hattaki', 'Pipeline') },
    { value: 'stop', label: L('Durdur', 'Stop') },
    { value: 'best', label: L('En iyiyle devam', 'Keep the best') }
  ]

  return (
    <>
      <Card
        title={L('Yapay zekâ ile ayarla', 'Set it up with AI')}
        desc={L(
          'Ne istediğinizi anlatın; yapay zekâ aşağıdaki ayarları değiştirmeyi önerir. Uygulamadan önce neyin değişeceğini görürsünüz.',
          'Describe what you want; the AI suggests changes to the settings below. You see what will change before applying.'
        )}
      >
        <div className="gen">
          <textarea
            className="input"
            rows={2}
            value={text}
            placeholder={L('Ör. “Sesler esnek olsun, 3D modelde 2 hatada dur, palet uyumunu önemseme”', 'E.g. “Be lenient with sounds, stop 3D after 2 failures, do not weigh palette fit”')}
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
              {busy ? <span className="spinner" /> : <Icon name="wand" size={14} />} {L('Öner', 'Suggest')}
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
                <p className="muted small">{L('Değişecek bir şey yok.', 'Nothing would change.')}</p>
              )}
              <div className="row" style={{ gap: 8, justifyContent: 'flex-end' }}>
                <button className="btn ghost" onClick={() => setProposal(null)}>
                  {L('Vazgeç', 'Discard')}
                </button>
                <button
                  className="btn primary"
                  disabled={!changes.length}
                  onClick={async () => {
                    await save(proposal.settings)
                    setProposal(null)
                    toast(L('Kalite ayarları güncellendi', 'Quality settings updated'), 'ok')
                  }}
                >
                  <Icon name="check" size={14} /> {L('Uygula', 'Apply')}
                </button>
              </div>
            </div>
          )}
        </div>
      </Card>

      <Card
        title={L('Üretim türüne göre kurallar', 'Rules per production kind')}
        desc={L(
          'Aynı anda başlatılan işlerde bir tür üst üste bu kadar kez kalite kontrolünü geçemezse o türün kalan işleri başlatılmaz; kredi boşa gitmez. Geçen bir iş sayacı sıfırlar. “Hattaki” = hattaki kalite kontrol adımının değeri.',
          'In jobs started together, when one kind fails the quality check this many times in a row, the rest of that kind is not started, so no credits are wasted. A passing job resets the count. “Pipeline” = the value in the pipeline’s quality check step.'
        )}
      >
        <div className="qa-rules" role="table">
          <div className="qa-row qa-headrow" role="row">
            <span role="columnheader">{L('Tür', 'Kind')}</span>
            <span role="columnheader" title={L('0 = hiç durma', '0 = never stop')}>
              {L('Art arda hata', 'Failures in a row')}
            </span>
            <span role="columnheader">{L('Eşik', 'Threshold')}</span>
            <span role="columnheader">{L('Yeniden deneme', 'Retries')}</span>
            <span role="columnheader">{L('Tutmazsa', 'If not met')}</span>
          </div>
          {PRODUCTION_KINDS.map((kind) => {
            const r = q.rules[kind]
            return (
              <div key={kind} className="qa-row" role="row">
                <span className="qa-kind" role="cell">
                  <Icon name={k[kind].icon} size={15} /> {k[kind].label}
                </span>
                <span role="cell" className="qa-stop" data-label={L('Art arda hata', 'Failures in a row')}>
                  <button type="button" className="btn ghost icon-only" aria-label={L('Azalt', 'Decrease')} disabled={r.stopAfter <= 0} onClick={() => setRule(kind, { stopAfter: r.stopAfter - 1 })}>
                    −
                  </button>
                  <b>{r.stopAfter === 0 ? L('kapalı', 'off') : r.stopAfter}</b>
                  <button type="button" className="btn ghost icon-only" aria-label={L('Artır', 'Increase')} disabled={r.stopAfter >= 50} onClick={() => setRule(kind, { stopAfter: r.stopAfter + 1 })}>
                    +
                  </button>
                </span>
                <span role="cell" data-label={L('Eşik', 'Threshold')}>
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
                <span role="cell" data-label={L('Yeniden deneme', 'Retries')}>
                  <select className="input" value={r.retries === undefined ? '' : String(r.retries)} onChange={(e) => setRule(kind, { retries: e.target.value ? Number(e.target.value) : undefined })}>
                    {retryOpts.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </span>
                <span role="cell" data-label={L('Tutmazsa', 'If not met')}>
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
            'When the reviewer says an issue cannot be fixed by the prompt (e.g. hidden back sides in single-image 3D) or there is a technical failure (triangle budget, UVs), no retry is made.'
          )}
        </p>
      </Card>

      <Card title={L('Denetçi neye baksın', 'What the reviewer weighs')} desc={L('Tüm kalite kontrol adımlarına eklenir.', 'Added to every quality check step.')}>
        <div className="qa-crit">
          <div className="qa-crit-row">
            <span>
              <b>{L('Katılık', 'Strictness')}</b>
              <span className="muted small">
                {L('Esnek: küçük düzeltmeyle kullanılabilen geçer. Katı: düzeltmesiz kullanılabilen geçer.', 'Lenient: usable after small fixes passes. Strict: only ship-ready passes.')}
              </span>
            </span>
            <Seg<Strictness>
              value={q.strictness}
              onChange={(v) => void save({ ...q, strictness: v })}
              options={[
                { value: 'lenient', label: L('Esnek', 'Lenient') },
                { value: 'balanced', label: L('Dengeli', 'Balanced') },
                { value: 'strict', label: L('Katı', 'Strict') }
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
                  { value: 'ignore', label: L('Önemsiz', 'Ignore') },
                  { value: 'normal', label: 'Normal' },
                  { value: 'important', label: L('Önemli', 'Important') }
                ]}
              />
            </div>
          ))}
          <label className="qa-notes">
            <b>{L('Denetçiye not', 'Note for the reviewer')}</b>
            <NotesInput value={q.notes} onSave={(notes) => void save({ ...q, notes })} />
          </label>
        </div>
      </Card>

      <Card
        title={L('Model karnesi', 'Model scorecard')}
        desc={L(
          'Her kalite kontrolü buraya yazılır: hangi model hangi işte ne puan aldı, en çok neyde zorlandı. Bu bilgisayardaki tüm projelerden toplanır.',
          'Every quality check is recorded here: which model scored what on which job and where it struggled most. Collected from all projects on this computer.'
        )}
        right={
          ledger && ledger.length > 0 ? (
            confirmClear ? (
              <span className="row" style={{ gap: 6 }}>
                <button className="btn ghost" onClick={() => setConfirmClear(false)}>
                  {L('Vazgeç', 'Cancel')}
                </button>
                <button
                  className="btn danger"
                  onClick={async () => {
                    await window.forge.quality.clear()
                    setLedger([])
                    setConfirmClear(false)
                  }}
                >
                  {L('Karneyi sıfırla', 'Reset the scorecard')}
                </button>
              </span>
            ) : (
              <button className="btn ghost" onClick={() => setConfirmClear(true)}>
                <Icon name="trash" size={14} /> {L('Sıfırla', 'Reset')}
              </button>
            )
          ) : undefined
        }
      >
        {ledger === null ? (
          <div className="muted small">
            <span className="spinner" /> {L('Yükleniyor…', 'Loading…')}
          </div>
        ) : ledger.length === 0 ? (
          <Empty
            icon={<Icon name="gauge" size={22} />}
            title={L('Henüz puanlanmış üretim yok', 'No scored production yet')}
            text={L('Kalite kontrol adımı olan bir hat çalıştırınca modeller burada puanlanır.', 'Run a pipeline with a quality check step and the models are scored here.')}
          />
        ) : (
          <>
            {kindsSeen.length > 1 && (
              <div className="jq-filters" style={{ marginBottom: 10 }}>
                {(['all', ...kindsSeen] as (ProductionKind | 'all')[]).map((x) => (
                  <button key={x} className={`jq-f ${kindFilter === x ? 'on' : ''}`} onClick={() => setKindFilter(x)}>
                    {x === 'all' ? L('Tümü', 'All') : k[x].label}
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
      placeholder={L('Ör. “Paslı yüzeyler kusur sayılmaz; ışık gömülü olmasın”', 'E.g. “Rusty surfaces are not defects; no baked lighting”')}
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
          <small>{L('ort. puan', 'avg score')}</small>
        </span>
        <span>
          <b>{Math.round(c.rate * 100)}%</b>
          <small>
            {L('geçti', 'passed')} · {c.passes}/{c.tries}
          </small>
        </span>
        <span>
          <b className={c.trend > 0.2 ? 'up' : c.trend < -0.2 ? 'down' : ''}>
            {c.trend > 0.2 ? '↗' : c.trend < -0.2 ? '↘' : '→'} {c.last}
          </b>
          <small>{L('son puan', 'last score')}</small>
        </span>
      </div>
      <div className="qa-bar" aria-hidden>
        <i style={{ transform: `scaleX(${c.rate})` }} />
      </div>
      {Object.keys(c.styles).length > 0 && (
        <div className="qa-line">
          <small>{L('İstenen stil', 'Requested style')}</small>
          {STYLE_BUCKETS.filter((s) => c.styles[s]).map((s) => (
            <span key={s} className={`chip soft ${c.styles[s]!.rate >= 0.7 ? 'ok' : c.styles[s]!.rate < 0.34 ? 'pink' : ''}`} title={`${c.styles[s]!.tries} ${L('deneme', 'tries')}`}>
              {styles[s]} {c.styles[s]!.avg}
            </span>
          ))}
        </div>
      )}
      {c.tags.length > 0 && (
        <div className="qa-line">
          <small>{L('En çok', 'Most often')}</small>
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
            'Most failures cannot be fixed by the prompt, according to the reviewer: this job may be beyond this model.'
          )}
        </p>
      )}
      {sug && (sug.better.length > 0 || sug.untried.length > 0) && (
        <p className="qa-hint">
          <Icon name="spark" size={13} /> {L('Dene:', 'Try:')}{' '}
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
  const fit = { good: L('iyi', 'good'), ok: L('orta', 'fair'), weak: L('zayıf', 'weak') }
  return (
    <Card
      title={L('Yetenek haritası', 'Capability map')}
      desc={L(
        'Bağlanabilen üreticilerin ne üretebildiği ve bilinen sınırları. Başlangıç bilgisidir; asıl sıralama yukarıdaki karnede sizin üretimlerinizin puanlarından çıkar.',
        'What each connectable generator can make and its known limits. This is a starting point; the real ranking comes from your own results in the scorecard above.'
      )}
    >
      <div className="qa-cap-wrap">
        <table className="qa-cap">
          <thead>
            <tr>
              <th>{L('Üretici', 'Generator')}</th>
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
                  <td key={s} className={`fit ${cap.styles[s] ?? ''}`} title={cap.styles[s] ? fit[cap.styles[s]!] : L('bilinmiyor', 'unknown')}>
                    {cap.styles[s] ? FIT_DOT[cap.styles[s]!] : ''}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted small" style={{ marginTop: 8 }}>
        ● {fit.good} · ◐ {fit.ok} · ○ {fit.weak} — {L('Satırın üzerine gelince bilinen sınırlar görünür.', 'Hover a row to see its known limits.')}
      </p>
    </Card>
  )
}
