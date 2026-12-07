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
      title={L('Hoş geldin! Birkaç kısa soru', 'Welcome! A few quick questions')}
      sub={L(
        'Kimlerin, ne için kullandığını bilmek neyi önce geliştireceğimizi seçmemize yardım eder. Hepsi isteğe bağlı.',
        'Knowing who uses AssetForge and for what helps us pick what to improve first. Every question is optional.'
      )}
      footer={
        <>
          <span className="dim small survey-note">
            {L('Ad ya da e-posta sorulmaz; yanıtlar bu kurulumun rastgele kimliğiyle saklanır.', 'No name or email; answers are stored with a random id for this install.')}
          </span>
          <button className="btn ghost" disabled={busy} onClick={() => void finish(null)}>
            {L('Geç', 'Skip')}
          </button>
          <button className="btn primary" disabled={busy} onClick={() => void finish(any ? a : null)}>
            {busy && <span className="spinner" />}
            {L('Gönder ve başla', 'Send and start')}
          </button>
        </>
      }
    >
      <div className="survey">
        <fieldset>
          <legend>{L('Ne için kullanacaksın?', 'What will you use it for?')}</legend>
          <span className="dim small">{L('Birden çok seçebilirsin', 'Pick as many as you like')}</span>
          <div className="chip-row">
            {PURPOSES.map((id) => (
              <button key={id} type="button" className={`chip ai-opt${a.purpose.includes(id) ? ' on' : ''}`} aria-pressed={a.purpose.includes(id)} onClick={() => togglePurpose(id)}>
                {purposeLabel(id)}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend>{L('Kaç kişilik bir ekipsiniz?', 'How big is your team?')}</legend>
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
            <span className="field-label">{L('Stüdyo ya da ekip adı', 'Studio or team name')}</span>
            <input
              className="input"
              maxLength={SURVEY_TEXT_MAX}
              placeholder={L('İsteğe bağlı', 'Optional')}
              value={a.orgName ?? ''}
              onChange={(e) => setA((x) => ({ ...x, orgName: e.target.value }))}
            />
          </label>
        </fieldset>

        <fieldset>
          <legend>{L('AssetForge’u nereden duydun?', 'Where did you hear about AssetForge?')}</legend>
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
              placeholder={L('Nereden? (isteğe bağlı)', 'Where? (optional)')}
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
              'You are using AssetForge without an account: your projects live only on this computer. To keep them safe, open a free account any time in Settings → My account and back them up to the cloud.'
            )}
          </p>
        )}
      </div>
    </Modal>
  )
}
