// SPDX-License-Identifier: AGPL-3.0-only
// Web sürümünde masaüstüne kalan bir özelliğin yerine duran kısa not (yapay zekâ ile doldurma, üretim…)
import { L } from '../../../shared/i18n'
import { Icon } from '../components/icons'

export const isCloudMode = (): boolean => !!import.meta.env.VITE_FORGE_CLOUD

export function DesktopNote({ title, text }: { title: string; text?: string }) {
  return (
    <section className="card desktop-note">
      <span className="dn-icon">
        <Icon name="spark" size={18} />
      </span>
      <div>
        <b>{title}</b>
        <p>
          {text ??
            L(
              'Masaüstü uygulamasında çalışır: aynı hesapla giriş yapınca bu proje oraya gelir, yapay zekânın yazdıkları buraya da yansır.',
              'Runs in the desktop app: sign in there with the same account and this project comes along; what the AI writes shows up here too.',
              '在桌面应用中使用：用同一账号登录，此项目就会同步过去；AI 写入的内容也会显示在这里。'
            )}
        </p>
      </div>
    </section>
  )
}
