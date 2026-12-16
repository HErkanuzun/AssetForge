// SPDX-License-Identifier: AGPL-3.0-only
// Yapay zekâ bağlantısını kendiliğinden kurar:
//   - Hiçbir görev çalışan bir dil modeline bağlı değilse (anahtar yok, CLI seçilmemiş) bu bilgisayardaki giriş yapılmış
//     Claude Code'u, o yoksa Codex'i seçer (açılışta ve Ayarlar'daki tarama sırasında). Çalışan bir seçime dokunmaz.
//   - Elle girilen anahtarı kaydetmeden önce servise sorar: reddedilirse kaydetmez ve nedenini söyler; ağ yoksa kaydeder
//     ve uyarır. Claude API anahtarı bağlanınca görevler ona geçer (settings.ts assignClaudeApi).
import type { CliEngine, CliStatus, LlmProvider, LlmRoles, SettingsPublic } from '../../shared/types'
import { L } from '../../shared/i18n'
import { allProviders, cliProvider, getSettings, providerFor, publicSettings, setSettings, usableProvider, assignClaudeApi } from '../settings'
import { findKey, KEY_PAGES, KeyRejected, verifyKey, type KeyService } from '../connect'
import { isSubscriptionToken, SUBSCRIPTION_TOKEN_MSG } from '../providers/claude'
import { cliStatus } from './cli'

const ORDER: CliEngine[] = ['claude', 'codex']

/** CLI'yı sağlayıcı olarak ekler ve üç görevi ona atar */
export function selectCli(engine: CliEngine): LlmProvider {
  const p = cliProvider(engine)
  setSettings({ llmProviders: [...getSettings().llmProviders.filter((x) => x.id !== p.id), p], llmRoles: { assistant: p.id, prompts: p.id, vision: p.id } })
  return p
}

/** Taramada kullanılabilir görünen ilk CLI (Claude Code önce) */
export function readyCli(list: CliStatus[]): CliStatus | undefined {
  return ORDER.map((e) => list.find((c) => c.engine === e)).find((c) => !!c && c.installed && c.loggedIn !== false)
}

export interface AutoPick {
  provider: LlmProvider
  message: string
}

/** Görevlerin hepsi çalışan bir sağlayıcıya ulaşıyor mu (yedeğe düşerek de olsa) */
export function llmWorks(): boolean {
  return (['assistant', 'prompts', 'vision'] as (keyof LlmRoles)[]).every((r) => usableProvider(providerFor(r)))
}

/**
 * Çalışan bir dil modeli yoksa bu bilgisayardaki CLI'yı seçer. force: çalışan seçim olsa da en iyisini seçer
 * ("Otomatik seç" düğmesi): Claude API anahtarı varsa o, yoksa Claude Code, Codex. Seçilecek bir şey yoksa null.
 */
export async function autoPickLlm(opts: { status?: CliStatus[]; force?: boolean } = {}): Promise<AutoPick | null> {
  if (!opts.force && llmWorks()) return null
  if (opts.force && usableProvider(allProviders()[0])) {
    assignClaudeApi(true)
    return { provider: allProviders()[0], message: L('Görevler Claude API’ye atandı', 'Tasks assigned to the Claude API', '任务已分配给 Claude API') }
  }
  const c = readyCli(opts.status ?? (await cliStatus().catch(() => [])))
  if (!c) return null
  const provider = selectCli(c.engine)
  return {
    provider,
    message: L(
      `${c.name} bu bilgisayarda bulundu ve seçildi: yapay zekâ görevleri onunla çalışır (API anahtarı gerekmez)`,
      `${c.name} was found on this computer and selected: AI tasks run on it (no API key needed)`,
      `已在这台电脑上找到并选中 ${c.name}：AI 任务将由它运行（无需 API 密钥）`
    )
  }
}

export interface KeySaveResult {
  message: string
  /** kaydedildi ama doğrulanamadı (ağ / servis hatası) */
  warn?: boolean
  settings: SettingsPublic
}

/**
 * Elle girilen anahtar: yapıştırılan metnin içinden anahtar ayıklanır (ör. "ANTHROPIC_API_KEY=…"), servise sorulur,
 * sonra şifreli kaydedilir. Boş değer anahtarı siler.
 */
export async function saveKey(name: KeyService, value: string): Promise<KeySaveResult> {
  if (!(name in KEY_PAGES)) throw new Error(L('Bilinmeyen servis', 'Unknown service', '未知服务'))
  const page = KEY_PAGES[name]
  const raw = String(value ?? '').trim()
  if (!raw) {
    setSettings({ secrets: { [name]: '' } })
    // Claude anahtarı gidince görevler başka bir şeye ulaşabiliyor mu: yoksa bu bilgisayardaki CLI
    const auto = name === 'anthropic' ? await autoPickLlm().catch(() => null) : null
    return { message: L(`${page.name} anahtarı silindi`, `${page.name} key removed`, `已移除 ${page.name} 密钥`) + (auto ? ` · ${auto.message}` : ''), settings: publicSettings() }
  }
  if (name === 'anthropic' && isSubscriptionToken(raw)) throw new Error(SUBSCRIPTION_TOKEN_MSG())
  const key = findKey(name, raw) ?? raw
  if (/\s/.test(key))
    throw new Error(
      L(
        `Bu bir ${page.name} anahtarına benzemiyor (“${page.hint}” ile başlar, boşluk içermez).`,
        `This does not look like a ${page.name} key (it starts with “${page.hint}” and has no spaces).`,
        `这看起来不像 ${page.name} 密钥（应以“${page.hint}”开头，且不含空格）。`
      )
    )
  let message: string
  let warn = false
  try {
    message = await verifyKey(name, key)
  } catch (e) {
    if (e instanceof KeyRejected)
      throw new Error(
        L(
          `${page.name} bu anahtarı reddetti: yanlış kopyalanmış, silinmiş ya da başka bir servisin anahtarı olabilir. Yeni bir anahtar oluşturup tekrar yapıştırın.`,
          `${page.name} rejected this key: it may be mistyped, revoked or belong to another service. Create a new key and paste it again.`,
          `${page.name} 拒绝了这个密钥：可能输入有误、已被撤销，或属于其他服务。请创建新密钥后重新粘贴。`
        ),
        { cause: e }
      )
    warn = true
    message = L(
      `${page.name} anahtarı kaydedildi ama şu an doğrulanamadı (${(e as Error).message})`,
      `${page.name} key saved but could not be checked right now (${(e as Error).message})`,
      `${page.name} 密钥已保存，但目前无法验证（${(e as Error).message}）`
    )
  }
  setSettings({ secrets: { [name]: key } })
  if (name === 'anthropic') {
    assignClaudeApi()
    message += L(' · yapay zekâ görevleri Claude API’de', ' · AI tasks now run on the Claude API', ' · AI 任务现在由 Claude API 运行')
  }
  return { message, warn, settings: publicSettings() }
}
