// SPDX-License-Identifier: AGPL-3.0-only
// Bu bilgisayardaki yapay zekâ: kurulu Claude Code / Codex CLI'sını API anahtarı olmadan dil modeli olarak kullanır.
// Kart CLI'nın kurulu ve giriş yapılmış olup olmadığını gösterir; "Giriş yap" CLI'nın giriş penceresini açar (tarayıcıda
// giriş yapılır), "Kullan" onu sağlayıcı olarak ekleyip prompt, brief, kalite kontrol ve asistan görevlerini ona atar.
import { CardHead } from './overlay'
import { useCallback, useEffect, useState } from 'react'
import type { CliEngine, CliStatus } from '../../../shared/types'
import { useStore } from '../store'
import { Icon } from './icons'

import { L } from '../../../shared/i18n'

const LOGIN_WAIT_MS = 5 * 60 * 1000

export default function AgentClis() {
  const { settings, setSettings, toast } = useStore()
  const [list, setList] = useState<CliStatus[] | null>(null)
  const [busy, setBusy] = useState<CliEngine | 'scan' | ''>('')
  const [waiting, setWaiting] = useState<CliEngine | ''>('')
  const [error, setError] = useState('')

  const scan = useCallback(async () => {
    setBusy('scan')
    setError('')
    try {
      setList(await window.forge.llm.clis())
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy('')
    }
  }, [])
  useEffect(() => {
    void scan()
  }, [scan])

  // Giriş penceresi açıldıktan sonra: giriş görülene kadar birkaç saniyede bir sor
  useEffect(() => {
    if (!waiting) return
    const started = Date.now()
    const t = setInterval(async () => {
      const l = await window.forge.llm.clis().catch(() => null)
      if (l) setList(l)
      if (l?.find((x) => x.engine === waiting)?.loggedIn || Date.now() - started > LOGIN_WAIT_MS) setWaiting('')
    }, 3000)
    return () => clearInterval(t)
  }, [waiting])

  const inUse = (e: CliEngine) => settings?.llmRoles.prompts === `cli_${e}`

  const choose = async (e: CliEngine) => {
    setBusy(e)
    try {
      setSettings(await window.forge.llm.selectCli(e))
      const r = await window.forge.llm.test(`cli_${e}`)
      toast(L(`Bağlantı tamam — ${r}`, `Connection OK — ${r}`, `连接成功 — ${r}`), 'ok')
    } catch (err) {
      toast((err as Error).message, 'error')
    } finally {
      setBusy('')
    }
  }

  const login = async (e: CliEngine) => {
    try {
      await window.forge.llm.cliLogin(e)
      setWaiting(e)
      toast(
        L(
          'Giriş penceresi açıldı: tarayıcıda giriş yapın, bitince bu kart kendiliğinden güncellenir',
          'The sign-in window is open: sign in in the browser; this card updates by itself when you are done',
          '登录窗口已打开：在浏览器中完成登录后，此卡片会自动更新。'
        ),
        'ok'
      )
    } catch (err) {
      toast((err as Error).message, 'error')
    }
  }

  const status = (c: CliStatus) => {
    if (!c.installed) return L('kurulu değil', 'not installed', '未安装')
    if (waiting === c.engine && !c.loggedIn) return L('tarayıcıda giriş bekleniyor…', 'waiting for the sign-in in the browser…', '等待浏览器登录…')
    if (c.loggedIn === false) return L('kurulu, giriş yapılmamış', 'installed, not signed in', '已安装，未登录')
    const state = c.loggedIn
      ? L(`giriş yapıldı${c.method ? ` (${c.method})` : ''}`, `signed in${c.method ? ` (${c.method})` : ''}`, `已登录${c.method ? `（${c.method}）` : ''}`)
      : L('kurulu', 'installed', '已安装')
    return [state, c.version].filter(Boolean).join(' · ')
  }

  return (
    <section className="card agent-clis">
      <CardHead
        title={L('Bu bilgisayardaki yapay zekâ', 'AI on this computer', '此电脑上的 AI')}
        desc={L(
          'API anahtarı gerekmez. Bilgisayarınızda Claude Code ya da Codex kuruluysa ve Claude / ChatGPT hesabınızla giriş yaptıysanız AssetForge onu kullanır: prompt motoru, brief sohbeti, kalite kontrol, Proje Kitabı, Yapımcı asistanı ve ajan görevleri. “Kullan”a basmanız yeterli.',
          'No API key needed. If Claude Code or Codex is installed on your computer and signed in with your Claude / ChatGPT account, AssetForge uses it for the prompt engine, brief chat, quality check, Project Bible, Producer assistant and agent tasks. Just press “Use”.',
          '不需要 API 密钥。如果你的电脑上安装了 Claude Code 或 Codex，并已用 Claude / ChatGPT 账号登录，造物工坊就会用它来运行提示词引擎、简报对话、质量检查、项目设定集、制作人助手和智能体任务。只需点击“使用”。'
        )}
      />
      {error && <div className="set-note warn">{error}</div>}
      {list === null && !error && <span className="spinner" />}
      {list?.map((c) => {
        const ready = c.installed && c.loggedIn !== false
        const active = inUse(c.engine)
        return (
          <div key={c.engine} className={`set-note ${active ? 'ok' : ready ? 'plain' : ''}`}>
            <Icon name={active ? 'check' : ready ? 'spark' : 'link'} size={15} />
            <span style={{ flex: 1, minWidth: 0 }}>
              <b>{c.name}</b> — {status(c)}
              {active && <span className="dim small"> · {L('kullanılıyor', 'in use', '正在使用')}</span>}
            </span>
            {!c.installed && (
              <a className="btn small" href={c.install} target="_blank" rel="noreferrer">
                {L('Kurulum sayfası ↗', 'Install page ↗', '安装页面 ↗')}
              </a>
            )}
            {c.installed && c.loggedIn === false && (
              <button className="btn small" disabled={waiting === c.engine} onClick={() => login(c.engine)}>
                {waiting === c.engine && <span className="spinner" />} {L('Giriş yap', 'Sign in', '登录')}
              </button>
            )}
            {ready && (
              <button className={`btn small ${active ? 'ghost' : ''}`} disabled={busy === c.engine} onClick={() => choose(c.engine)}>
                {busy === c.engine && <span className="spinner" />} {active ? L('Test et', 'Test', '测试') : L('Kullan', 'Use', '使用')}
              </button>
            )}
          </div>
        )
      })}
      <p className="dim small" style={{ marginTop: 6 }}>
        {L(
          'Not: Claude Code’un “setup-token” ile verdiği token (sk-ant-oat…) bir API anahtarı değildir; anahtar alanına yapıştırılırsa “geçersiz” hatası verir. Aboneliği kullanmanın yolu buradaki “Kullan” düğmesidir.',
          'Note: the token Claude Code gives with “setup-token” (sk-ant-oat…) is not an API key; pasted into the key field it gives an “invalid” error. The way to use your subscription is the “Use” button here.',
          '注意：Claude Code 通过“setup-token”生成的令牌（sk-ant-oat…）并非 API 密钥，粘贴到密钥字段中会提示“无效”。要使用订阅，请点击这里的“使用”按钮。'
        )}
      </p>
      <div className="row" style={{ marginTop: 8 }}>
        <button className="btn ghost small" disabled={busy === 'scan'} onClick={() => scan()}>
          {busy === 'scan' ? <span className="spinner" /> : <Icon name="refresh" size={13} />} {L('Yeniden tara', 'Scan again', '重新扫描')}
        </button>
      </div>
    </section>
  )
}
