// SPDX-License-Identifier: AGPL-3.0-only
import { type ReactNode, useState } from 'react'

import { L } from '../../../shared/i18n'
import { Tip } from './overlay'

/** Kısa yardım alanın altında kalır; uzun yardım etiketin yanındaki ipucuna taşınır (yazı kalabalığı olmasın) */
const SHORT_HELP = 56

export function Field({ label, help, children, wide }: { label: string; help?: string; children: ReactNode; wide?: boolean }) {
  const long = !!help && help.length > SHORT_HELP
  return (
    <label className={`field ${wide ? 'wide' : ''}`}>
      <span className="field-label">
        {label}
        {long && <Tip text={help} />}
      </span>
      {children}
      {help && !long && <span className="field-help">{help}</span>}
    </label>
  )
}

export function TextInput(props: { value: string; onChange: (v: string) => void; placeholder?: string; type?: string; onEnter?: () => void }) {
  return (
    <input
      className="input"
      type={props.type ?? 'text'}
      value={props.value}
      placeholder={props.placeholder}
      onChange={(e) => props.onChange(e.target.value)}
      onKeyDown={props.onEnter ? (e) => e.key === 'Enter' && props.onEnter?.() : undefined}
    />
  )
}

export function NumberInput(props: { value: number; onChange: (v: number) => void; step?: number }) {
  return <input className="input" type="number" step={props.step ?? 1} value={Number.isFinite(props.value) ? props.value : 0} onChange={(e) => props.onChange(Number(e.target.value))} />
}

export function TextArea(props: { value: string; onChange: (v: string) => void; rows?: number; placeholder?: string }) {
  return (
    <textarea
      className="input"
      rows={props.rows ?? 3}
      style={{ ['--rows' as string]: props.rows ?? 3 }}
      value={props.value}
      placeholder={props.placeholder}
      onChange={(e) => props.onChange(e.target.value)}
    />
  )
}

export function Select(props: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  return (
    <select className="input" value={props.value} onChange={(e) => props.onChange(e.target.value)}>
      {props.options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  )
}

export function Toggle(props: { value: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button type="button" className={`toggle ${props.value ? 'on' : ''}`} onClick={() => props.onChange(!props.value)}>
      <span className="knob" />
      {props.label && <span>{props.label}</span>}
    </button>
  )
}

/** Async işlemlerde kendi "çalışıyor" durumunu yöneten buton */
export function AsyncButton(props: { onClick: () => Promise<unknown>; children: ReactNode; className?: string; disabled?: boolean; title?: string }) {
  const [busy, setBusy] = useState(false)
  return (
    <button
      className={`btn ${props.className ?? ''}`}
      title={props.title}
      disabled={busy || props.disabled}
      onClick={async () => {
        setBusy(true)
        try {
          await props.onClick()
        } finally {
          setBusy(false)
        }
      }}
    >
      {busy ? <span className="spinner" /> : null}
      {props.children}
    </button>
  )
}

export function jobStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    queued: L('sırada', 'queued', '排队中'),
    running: L('çalışıyor', 'running', '运行中'),
    done: L('bitti', 'done', '已完成'),
    failed: L('hata', 'failed', '失败'),
    canceled: L('iptal', 'canceled', '已取消'),
    skipped: L('atlandı', 'skipped', '已跳过'),
    retrying: L('yeniden', 'retrying', '正在重试'),
    idle: L('bekliyor', 'idle', '空闲')
  }
  return Object.hasOwn(labels, status) ? labels[status] : status
}

export function StatusPill({ status }: { status: string }) {
  return <span className={`pill s-${status}`}>{jobStatusLabel(status)}</span>
}
