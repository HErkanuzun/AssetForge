// SPDX-License-Identifier: AGPL-3.0-only
// Hesapsız deneme: her sayfa ve stüdyo açık, gezilir, düzenlenir; yapay zekâ istekleri ve üretim başlatma ise
// GUEST_TRIAL kez ücretsiz. Sonrası ücretsiz hesapla sınırsız. Sayaç yalnızca bu bilgisayarda tutulur (install.json),
// sunucuya gitmez; üyelik kapalı derlemelerde, giriş yapılmışken ve çevrimdışı hesapta hiç işlemez.
// Ana süreç (src/main/index.ts) her IPC isteğinde trialCost ile bakar; arayüz aynı sayıyı gösterir.

/** Hesapsız deneme hakkı: bir yapay zekâ isteği ya da bir üretim başlatma = 1 */
export const GUEST_TRIAL = 10

/** Web sürümünde hesapsız kullanırken tarayıcıda tutulabilen proje sayısı */
export const WEB_GUEST_PROJECTS = 1

/**
 * Hak harcayan işlemler: yapay zekâya giden istekler ve üretimi başlatanlar. Kaydetme, dışa aktarma, Unreal,
 * kurulum, bağlantı testi ve ayarlar ücretsizdir; bir üretim kaç asset içerirse içersin tek hak sayılır.
 */
export const TRIAL_CHANNELS: ReadonlySet<string> = new Set([
  // Üretim
  'run:start',
  'batch:start',
  'animsys:produce',
  // Atölye, yapımcı ve ajan sohbetleri (her mesaj)
  'brief:send',
  'agent:send',
  'ai:ask',
  // Tasarım, hikâye, oyun verisi ve Proje Kitabı
  'ai:fill',
  'design:generate',
  'story:ai',
  'gamedata:generate',
  'bible:extract',
  'style:analyze',
  // Stüdyolar
  'loops:ai',
  'sfx:ai',
  'amb:ai',
  'music:ai',
  'texture:ai',
  'vfx:ai',
  'uistudio:ai',
  'pixel:sprite',
  'pixel:image',
  'kimodo:suggest',
  'animsys:plan',
  'quality:ai',
  // Yayın: tanıtım metinleri ve fragman
  'release:promo',
  'release:trailer'
])

export const trialCost = (channel: string): number => (TRIAL_CHANNELS.has(channel) ? 1 : 0)

export interface TrialState {
  used: number
  limit: number
}

export const trialLeft = (t: TrialState | undefined): number => (t ? Math.max(0, t.limit - t.used) : Infinity)
