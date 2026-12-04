// SPDX-License-Identifier: AGPL-3.0-only
// Ses tarayıcısı: projedeki üretilen, dışarıdan alınan ve miks sesler; dinle, kanala sürükle ya da ekle
import { useMemo, useState } from 'react'
import type { SoundFile } from '../../../../shared/mix'
import { L } from '../../../../shared/i18n'
import { Icon } from '../icons'
import { OpenWith } from '../OpenWith'

const GROUPS: { id: SoundFile['group']; label: string }[] = [
  { id: 'generated', label: L('Üretilenler', 'Generated') },
  { id: 'sfx', label: L('Efektler', 'Effects') },
  { id: 'loop', label: L('Döngüler', 'Loops') },
  { id: 'ambience', label: L('Ortam sesleri', 'Ambience') },
  { id: 'music', label: L('Müzik Odası', 'Music Room') },
  { id: 'imported', label: L('Dışarıdan', 'Imported') },
  { id: 'mix', label: L('Miksler', 'Mixes') }
]

const PURPOSE: Record<string, string> = {
  music: L('müzik', 'music'),
  sfx: L('efekt', 'sfx'),
  voice: L('ses', 'voice'),
  ambience: L('ortam', 'ambience'),
  ui: 'UI'
}

export function Browser(props: {
  files: SoundFile[] | null
  playing: string | null
  audition: (f: string | null) => void
  add: (f: SoundFile) => void
  onImport: () => void
  onGenerate: () => void
  generateDisabled?: boolean
  onRefresh: () => void
}) {
  const [q, setQ] = useState('')
  const list = useMemo(() => {
    const k = q.trim().toLocaleLowerCase()
    return (props.files ?? []).filter((f) => !k || `${f.name} ${f.asset ?? ''} ${f.purpose ?? ''}`.toLocaleLowerCase().includes(k))
  }, [props.files, q])

  return (
    <aside className="sb">
      <div className="sb-actions">
        <button className="btn ai-fill-btn" onClick={props.onGenerate} disabled={props.generateDisabled}>
          <Icon name="wand" size={14} /> {L('Ses üret', 'Generate sound')}
        </button>
        <button className="btn ghost icon-only" title={L('Bilgisayardan ses ekle', 'Add sounds from this computer')} onClick={props.onImport}>
          <Icon name="folder" size={14} />
        </button>
        <button className="btn ghost icon-only" title={L('Listeyi yenile', 'Refresh the list')} onClick={props.onRefresh}>
          <Icon name="refresh" size={14} />
        </button>
      </div>
      <label className="sb-search">
        <Icon name="search" size={13} />
        <input value={q} placeholder={L('Ses ara…', 'Search sounds…')} onChange={(e) => setQ(e.target.value)} />
      </label>
      <div className="sb-list">
        {props.files === null && <div className="sb-empty">{L('Yükleniyor…', 'Loading…')}</div>}
        {props.files !== null && !list.length && (
          <div className="sb-empty">
            {props.files.length
              ? L('Eşleşen ses yok', 'No matching sounds')
              : L('Henüz ses yok. "Ses üret" ile oluşturun ya da bilgisayardan dosya sürükleyin.', 'No sounds yet. Create one with "Generate sound" or drag files in from your computer.')}
          </div>
        )}
        {GROUPS.map((g) => {
          const items = list.filter((f) => f.group === g.id)
          if (!items.length) return null
          return (
            <section key={g.id}>
              <h5>
                {g.label} <span>{items.length}</span>
              </h5>
              {items.map((f) => (
                <div
                  key={f.file}
                  className={`sb-item ${props.playing === f.file ? 'on' : ''}`}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData('application/x-forge-sound', f.file)
                    e.dataTransfer.effectAllowed = 'copy'
                  }}
                  onDoubleClick={() => props.add(f)}
                  title={L('Kanala sürükleyin ya da çift tıklayın', 'Drag onto a track or double-click')}
                >
                  <button className="sb-play" onClick={() => props.audition(props.playing === f.file ? null : f.file)} aria-label={L('Dinle', 'Listen')}>
                    <Icon name={props.playing === f.file ? 'pause' : 'play'} size={11} />
                  </button>
                  <span className="sb-name">
                    <b>{f.name}</b>
                    {f.purpose && <small>{PURPOSE[f.purpose] ?? f.purpose}</small>}
                  </span>
                  <OpenWith file={f.file} compact className="sb-add" />
                  <button className="sb-add" onClick={() => props.add(f)} title={L('Seçili kanala ekle', 'Add to the selected track')}>
                    <Icon name="plus" size={12} />
                  </button>
                </div>
              ))}
            </section>
          )
        })}
      </div>
    </aside>
  )
}
