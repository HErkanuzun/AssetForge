// SPDX-License-Identifier: AGPL-3.0-only
// Hata ve bildirim metinlerindeki "Ayarlar → <bölüm>" yönlendirmesinden açılacak ayar bölümünü bulur
// (bildirimde "Ayarları aç" düğmesi bu bölüme gider). Bölüm adları SettingsPage SECTIONS ile aynıdır.
const SECTIONS: [RegExp, string][] = [
  [/Hesaplar ve API|Accounts and API|账号与 API/, 'connect'],
  [/Yapay zeka modelleri|AI models|AI 模型/, 'models'],
  [/Yerel araçlar|Local tools|本地工具/, 'tools'],
  [/Genel ve proje|General and project|常规与项目/, 'project'],
  [/MCP ve dış araçlar|MCP and external tools|MCP 与外部工具/, 'mcp'],
  [/Web ve paylaşım|Web and sharing|网页与共享/, 'web'],
  [/→ Unreal Engine/, 'unreal'],
  [/→ Animasyon|→ Animation|→ 动画/, 'anim'],
  [/→ Hesabım|→ My account|→ 我的账号/, 'account'],
  [/→ Hakkında|→ About|→ 关于/, 'about'],
  [/→ Kalite|→ Quality|→ 质量/, 'quality']
]

/** Metin bir ayar bölümüne yönlendiriyorsa o bölümün kimliği */
export function settingsSectionOf(text: string): string | null {
  if (!/(Ayarlar|Settings|设置) →/.test(text)) return null
  for (const [re, id] of SECTIONS) if (re.test(text)) return id
  return null
}
