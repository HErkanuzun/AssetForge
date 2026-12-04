// SPDX-License-Identifier: AGPL-3.0-only
// Hata ve bildirim metinlerindeki "Ayarlar → <bölüm>" yönlendirmesinden açılacak ayar bölümünü bulur
// (bildirimde "Ayarları aç" düğmesi bu bölüme gider). Bölüm adları SettingsPage SECTIONS ile aynıdır.
const SECTIONS: [RegExp, string][] = [
  [/Hesaplar ve API|Accounts and API/, 'connect'],
  [/Yapay zeka modelleri|AI models/, 'models'],
  [/Yerel araçlar|Local tools/, 'tools'],
  [/Genel ve proje|General and project/, 'project'],
  [/MCP ve dış araçlar|MCP and external tools/, 'mcp'],
  [/Web ve paylaşım|Web and sharing/, 'web'],
  [/→ Unreal Engine/, 'unreal'],
  [/→ Animasyon|→ Animation/, 'anim'],
  [/→ Hesabım|→ My account/, 'account'],
  [/→ Hakkında|→ About/, 'about']
]

/** Metin bir ayar bölümüne yönlendiriyorsa o bölümün kimliği */
export function settingsSectionOf(text: string): string | null {
  if (!/(Ayarlar|Settings) →/.test(text)) return null
  for (const [re, id] of SECTIONS) if (re.test(text)) return id
  return null
}
