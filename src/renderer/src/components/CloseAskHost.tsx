// SPDX-License-Identifier: AGPL-3.0-only
// Kapanış sorusu: üretim sürerken pencere kapatılınca ana süreç window.__forgeCloseAsk ile burada sorar
// (Windows ileti kutusu yerine uygulamanın kendi penceresi). Giriş ekranında da çalışsın diye kökte durur.
import { useCallback, useEffect, useRef, useState } from 'react'
import type { BusyItem, CloseAsk, CloseChoice } from '../../../shared/types'
import { L } from '../../../shared/i18n'
import { Modal } from './overlay'
import { Icon, type IconName } from './icons'

const ICON: Record<BusyItem['kind'], IconName> = {
  running: 'bolt',
  queued: 'jobs',
  deferred: 'flow',
  build: 'cube',
  trailer: 'play',
  task: 'spark',
  unsaved: 'alert'
}

type Host = { __forgeCloseAsk?: (a: CloseAsk) => Promise<CloseChoice> }

export default function CloseAskHost() {
  const [ask, setAsk] = useState<CloseAsk | null>(null)
  const [open, setOpen] = useState(false)
  const answer = useRef<((c: CloseChoice) => void) | null>(null)

  useEffect(() => {
    const w = window as unknown as Host
    w.__forgeCloseAsk = (a) =>
      new Promise<CloseChoice>((resolve) => {
        answer.current?.('cancel')
        answer.current = resolve
        setAsk(a)
        setOpen(true)
      })
    return () => {
      delete w.__forgeCloseAsk
      answer.current?.('cancel')
      answer.current = null
    }
  }, [])

  const done = useCallback((c: CloseChoice) => {
    const r = answer.current
    answer.current = null
    setOpen(false)
    r?.(c)
  }, [])

  const items = ask?.items.filter((i) => i.kind !== 'unsaved') ?? []
  const unsaved = !!ask?.items.some((i) => i.kind === 'unsaved')
  const canWait = !!ask?.canWait

  return (
    <Modal
      open={open}
      onClose={() => done('cancel')}
      size="sm"
      tone="warn"
      icon={<Icon name="alert" size={18} />}
      title={L('Üretim sürüyor', 'Work is still running', '仍有任务在运行')}
      sub={L('AssetForge şimdi kapanırsa bunlar yarıda kalır', 'If AssetForge closes now, this stops halfway', '现在关闭造物工坊，这些任务会中途停止')}
      footer={
        <>
          <button className={`btn ${canWait ? 'ghost danger' : 'danger-solid'}`} onClick={() => done('close')}>
            {L('Yine de kapat', 'Close anyway', '仍然关闭')}
          </button>
          <span className="grow" />
          <button className="btn ghost" autoFocus onClick={() => done('cancel')}>
            {L('Vazgeç', 'Cancel', '取消')}
          </button>
          {canWait && (
            <button className="btn primary" onClick={() => done('wait')}>
              <Icon name="check" size={14} />
              {L('İşler bitince kapat', 'Close when done', '完成后关闭')}
            </button>
          )}
        </>
      }
    >
      <ul className="ca-list">
        {items.map((i, n) => (
          <li key={n} className={`ca-row ${i.kind}`}>
            <span className="ca-ic">
              <Icon name={ICON[i.kind]} size={15} />
            </span>
            <span className="ca-text">{i.text}</span>
            {i.kind !== 'queued' && i.kind !== 'deferred' && <span className="ca-live" aria-hidden />}
          </li>
        ))}
      </ul>
      <div className={`ca-note ${unsaved ? 'bad' : 'ok'}`}>
        <Icon name={unsaved ? 'alert' : 'check'} size={14} />
        <span>
          {unsaved
            ? L('Son değişiklik kaydedilemedi; kapatırsanız kaybolabilir.', 'The last change could not be saved; it may be lost if you close.', '最后的更改未能保存，现在关闭可能会丢失。')
            : L('Değişiklikleriniz kaydedildi. Yalnız süren işler yarıda kalır.', 'Your changes are saved. Only the running work stops.', '更改已保存。只有正在运行的任务会停止。')}
        </span>
      </div>
      {canWait && (
        <p className="ca-hint">
          {L(
            '“İşler bitince kapat” seçilirse AssetForge son iş bitince kendisi kapanır.',
            'With “Close when done”, AssetForge closes by itself when the last job finishes.',
            '选择“完成后关闭”后，造物工坊会在最后一个任务完成时自动关闭。'
          )}
        </p>
      )}
    </Modal>
  )
}
