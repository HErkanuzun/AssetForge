// SPDX-License-Identifier: AGPL-3.0-only
// İlk giriş soruları: ne için kullanılacağı, ekip büyüklüğü, ekip adı, nereden duyulduğu. Hepsi isteğe bağlı ve tek
// tıkla geçilir; yanıtlar ad ya da e-posta olmadan, yalnızca bu kurulumun rastgele kimliğiyle gider (server/guests.sql).
import { useState } from 'react'
import type { AccountState, SurveyAnswers } from '../../../shared/types'
import { L } from '../../../shared/i18n'
import { HEARD, ORG_SIZES, PURPOSES, SURVEY_TEXT_MAX, heardLabel, orgSizeLabel, purposeLabel } from '../../../shared/survey'
import { Modal } from './overlay'
import { Icon } from './icons'

export default function WelcomeSurvey({ guest, onDone }: { guest: boolean; onDone: (s: AccountState) => void }) {
  const [a, setA] = useState<SurveyAnswers>({ purpose: [] })
  const [busy, setBusy] = useState(false)
  const any = a.purpose.length > 0 || !!a.orgSize || !!a.orgName?.trim() || !!a.heard

  const finish = async (answers: SurveyAnswers | null) => {
    if (busy) return
    setBusy(true)
    try {
      onDone(await window.forge.account.survey(answers))
    } catch {
      // Gönderilemese de kullanıcı bekletilmez; ana süreç yanıtı sonra yeniden dener
      onDone(await window.forge.account.state())
    }
  }

  const togglePurpose = (id: string) => setA((x) => ({ ...x, purpose: x.purpose.includes(id) ? x.purpose.filter((p) => p !== id) : [...x.purpose, id] }))

  return (
    <Modal
      open
      onClose={() => void finish(null)}
      size="md"
      icon={<Icon name="spark" size={18} />}
      title={L('Hoş geldin! Birkaç kısa soru', 'Welcome! A few quick questions', '欢迎！几个简单的问题')}
      sub={L(
        'Kimlerin, ne için kullandığını bilmek neyi önce geliştireceğimizi seçmemize yardım eder. Hepsi isteğe bağlı.',
        'Knowing who uses AssetForge and for what helps us pick what to improve first. Every question is optional.',
        '了解谁在使用造物工坊、用来做什么，有助于我们决定优先改进什么。所有问题都可以跳过。'
      )}
      footer={
        <>
          <span className="dim small survey-note">
            {L(
              'Ad ya da e-posta sorulmaz; yanıtlar bu kurulumun rastgele kimliğiyle saklanır.',
              'No name or email; answers are stored with a random id for this install.',
              '不会询问姓名或邮箱；回答仅以本次安装的随机 ID 存储。'
            )}
          </span>
          <button className="btn ghost" disabled={busy} onClick={() => void finish(null)}>
            {L('Geç', 'Skip', '跳过')}
          </button>
          <button className="btn primary" disabled={busy} onClick={() => void finish(any ? a : null)}>
            {busy && <span className="spinner" />}
            {L('Gönder ve başla', 'Send and start', '发送并开始')}
          </button>
        </>
      }
    >
      <div className="survey">
        <fieldset>
          <legend>{L('Ne için kullanacaksın?', 'What will you use it for?', '你打算用它做什么？')}</legend>
          <span className="dim small">{L('Birden çok seçebilirsin', 'Pick as many as you like', '可多选')}</span>
          <div className="chip-row">
            {PURPOSES.map((id) => (
              <button key={id} type="button" className={`chip ai-opt${a.purpose.includes(id) ? ' on' : ''}`} aria-pressed={a.purpose.includes(id)} onClick={() => togglePurpose(id)}>
                {purposeLabel(id)}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend>{L('Kaç kişilik bir ekipsiniz?', 'How big is your team?', '你的团队有多少人？')}</legend>
          <div className="chip-row">
            {ORG_SIZES.map((id) => (
              <button
                key={id}
                type="button"
                className={`chip ai-opt${a.orgSize === id ? ' on' : ''}`}
                aria-pressed={a.orgSize === id}
                onClick={() => setA((x) => ({ ...x, orgSize: x.orgSize === id ? undefined : id }))}
              >
                {orgSizeLabel(id)}
              </button>
            ))}
          </div>
          <label className="field">
            <span className="field-label">{L('Stüdyo ya da ekip adı', 'Studio or team name', '工作室或团队名称')}</span>
            <input
              className="input"
              maxLength={SURVEY_TEXT_MAX}
              placeholder={L('İsteğe bağlı', 'Optional', '可选')}
              value={a.orgName ?? ''}
              onChange={(e) => setA((x) => ({ ...x, orgName: e.target.value }))}
            />
          </label>
        </fieldset>

        <fieldset>
          <legend>{L('AssetForge’u nereden duydun?', 'Where did you hear about AssetForge?', '你从哪里听说造物工坊的？')}</legend>
          <div className="chip-row">
            {HEARD.map((id) => (
              <button
                key={id}
                type="button"
                className={`chip ai-opt${a.heard === id ? ' on' : ''}`}
                aria-pressed={a.heard === id}
                onClick={() => setA((x) => ({ ...x, heard: x.heard === id ? undefined : id }))}
              >
                {heardLabel(id)}
              </button>
            ))}
          </div>
          {a.heard === 'other' && (
            <input
              className="input"
              maxLength={SURVEY_TEXT_MAX}
              placeholder={L('Nereden? (isteğe bağlı)', 'Where? (optional)', '在哪里？（可选）')}
              value={a.heardOther ?? ''}
              onChange={(e) => setA((x) => ({ ...x, heardOther: e.target.value }))}
              autoFocus
            />
          )}
        </fieldset>

        {guest && (
          <p className="set-note plain small">
            {L(
              'Hesapsız kullanıyorsun: projelerin yalnız bu bilgisayarda. Kaybolmasın istersen istediğin zaman Ayarlar → Hesabım’dan ücretsiz hesap açıp buluta yedekleyebilirsin.',
              'You are using AssetForge without an account: your projects live only on this computer. To keep them safe, open a free account any time in Settings → My account and back them up to the cloud.',
              '你尚未登录账号，正在使用造物工坊，项目只保存在这台电脑上。为避免项目丢失，可随时在“设置 → 我的账号”中注册免费账号并备份到云端。'
            )}
          </p>
        )}
      </div>
    </Modal>
  )
}
