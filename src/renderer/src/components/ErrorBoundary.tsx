// SPDX-License-Identifier: AGPL-3.0-only
// Hata yakalayıcılar: bir sayfadaki çizim ya da efekt hatası bütün arayüzü silmesin.
// PageBoundary yalnız sayfa alanını değiştirir (kenar çubuğu ayakta kalır, başka sayfaya geçilebilir);
// RootBoundary sayfa dışındaki bir hatada boş ekran yerine yeniden yükleme sunar. Hata console.error ile
// günlüğe düşer (ana süreç arayüz hatalarını main.log dosyasına yazar).
import { Component, type ErrorInfo, type ReactNode } from 'react'
import { L } from '../../../shared/i18n'
import { Icon } from './icons'

interface State {
  error: Error | null
}

function logError(where: string, error: Error, info: ErrorInfo): void {
  console.error(`[${where}] ${error.name}: ${error.message}\n${error.stack ?? ''}${info.componentStack ?? ''}`)
}

function copyDetails(error: Error): void {
  const text = `AssetForge ${__APP_VERSION__}\n${error.name}: ${error.message}\n${error.stack ?? ''}`
  void navigator.clipboard?.writeText(text).catch(() => undefined)
}

function ErrorView({ error, title, onRetry, retryLabel }: { error: Error; title: string; onRetry: () => void; retryLabel: string }) {
  const desktop = !!window.forge?.diag && !window.forge.isWeb
  return (
    <div className="empty-state err-boundary" role="alert">
      <span className="es-icon">
        <Icon name="alert" size={24} />
      </span>
      <b>{title}</b>
      <p>
        {L(
          'Hata günlüğe yazıldı. Sayfayı yeniden yükleyebilir ya da soldaki menüden başka bir sayfaya geçebilirsiniz.',
          'The error was written to the log. Reload the page, or open another page from the menu on the left.',
          '错误已写入日志。请重新加载页面，或从左侧菜单打开其他页面。'
        )}
      </p>
      <code className="err-msg">{error.message || error.name}</code>
      <div className="es-actions">
        <button className="btn primary" onClick={onRetry}>
          <Icon name="refresh" size={14} />
          {retryLabel}
        </button>
        <button className="btn ghost" onClick={() => copyDetails(error)} title={L('Hata ayrıntısını panoya kopyalar', 'Copies the error details to the clipboard', '将错误详情复制到剪贴板')}>
          <Icon name="copy" size={14} />
          {L('Ayrıntıyı kopyala', 'Copy details', '复制详情')}
        </button>
        {desktop && (
          <button className="btn ghost" onClick={() => void window.forge.diag.openLogs()}>
            <Icon name="folder" size={14} />
            {L('Günlüğü aç', 'Open log', '打开日志')}
          </button>
        )}
      </div>
    </div>
  )
}

/** Sayfa alanını sarar; resetKey (sayfa adı) değişince hata temizlenir */
export class PageBoundary extends Component<{ resetKey: string; children: ReactNode }, State & { key: string }> {
  state = { error: null as Error | null, key: this.props.resetKey }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error }
  }

  static getDerivedStateFromProps(props: { resetKey: string }, state: State & { key: string }): Partial<State & { key: string }> | null {
    return props.resetKey !== state.key ? { error: null, key: props.resetKey } : null
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    logError(`sayfa:${this.props.resetKey}`, error, info)
  }

  render(): ReactNode {
    const { error } = this.state
    if (!error) return this.props.children
    return (
      <ErrorView
        error={error}
        title={L('Bu sayfa açılırken bir hata oldu', 'Something went wrong on this page', '此页面出错了')}
        retryLabel={L('Sayfayı yeniden yükle', 'Reload the page', '重新加载页面')}
        onRetry={() => this.setState({ error: null })}
      />
    )
  }
}

/** Uygulamanın kökü: sayfa dışındaki (kenar çubuğu, giriş ekranı) bir hatada */
export class RootBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    logError('uygulama', error, info)
  }

  render(): ReactNode {
    const { error } = this.state
    if (!error) return this.props.children
    return (
      <div className="root-boundary">
        <ErrorView
          error={error}
          title={L('AssetForge bir hatayla karşılaştı', 'AssetForge ran into an error', '造物工坊遇到错误')}
          retryLabel={L('Uygulamayı yeniden yükle', 'Reload AssetForge', '重新加载造物工坊')}
          onRetry={() => location.reload()}
        />
      </div>
    )
  }
}
