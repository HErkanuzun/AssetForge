// SPDX-License-Identifier: AGPL-3.0-only
// forge-project.json biçimi (docs/FORMAT.md). Biçim numarası dosyadaki `version` alanıdır.
//
// Söz: 1.x sürümleri biçim ≤ PROJECT_FORMAT olan her dosyayı açar. Yeni alanlar isteğe bağlı eklenir ve
// numarayı artırmaz (eski sürüm onları okumaz ama dosyayı bozmaz). Bir alan yeniden adlandırılır, taşınır
// ya da anlamı değişirse numara artar ve aşağıya bir yükseltme adımı eklenir; eski dosya önce yedeklenir.
// Daha yeni bir biçimle kaydedilmiş dosya açılmaz ve üzerine yazılmaz.
import type { Project } from './types'
import { defaultBible, PIPELINE_TEMPLATES } from './templates'
import { productionKind } from './quality'
import { L } from './i18n'

export const PROJECT_FORMAT = 1
export const PROJECT_FILE = 'forge-project.json'

type Raw = Record<string, unknown>

/**
 * Sıralı yükseltme adımları: MIGRATIONS[n] biçim n'deki dosyayı n+1'e çevirir.
 * 0 → 1: `version` alanı olmayan ilk dosyalar (yapı aynı; eksik alanlar normalizeProject'te tamamlanır).
 */
export const MIGRATIONS: Record<number, (p: Raw) => void> = {
  0: () => undefined
}

export class ProjectTooNewError extends Error {
  constructor(readonly format: number) {
    super(
      L(
        `Bu proje AssetForge'un daha yeni bir sürümüyle kaydedilmiş (proje biçimi ${format}, bu sürüm ${PROJECT_FORMAT}'e kadar okur). Dosyayı korumak için açılmadı: AssetForge'u güncelle ya da başka bir proje klasörü seç.`,
        `This project was saved by a newer AssetForge (project format ${format}; this version reads up to ${PROJECT_FORMAT}). It was not opened, to keep the file safe: update AssetForge or choose another project folder.`,
        `此项目由更新版本的造物工坊保存（项目格式 ${format}；当前版本最高支持读取到 ${PROJECT_FORMAT}）。为保护文件安全，未打开该项目：请更新造物工坊，或选择其他项目文件夹。`
      )
    )
    this.name = 'ProjectTooNewError'
  }
}

/** Dosyadaki biçim numarası (alan yoksa 0) */
export function formatOf(raw: unknown): number {
  const v = (raw as Raw | null)?.version
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : 0
}

/** Biçimi PROJECT_FORMAT'a yükseltir; daha yeniyse ProjectTooNewError */
export function upgradeProject(raw: unknown): { project: Project; from: number; upgraded: boolean } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error(L('Proje dosyası bir JSON nesnesi değil', 'The project file is not a JSON object', '项目文件不是 JSON 对象'))
  const p = raw as Raw
  const from = formatOf(p)
  if (from > PROJECT_FORMAT) throw new ProjectTooNewError(from)
  for (let v = from; v < PROJECT_FORMAT; v++) {
    const step = MIGRATIONS[v]
    if (!step) throw new Error(`proje biçimi ${v} → ${v + 1} yükseltme adımı yok`)
    step(p)
    p.version = v + 1
  }
  return { project: normalizeProject(p as unknown as Project), from, upgraded: from < PROJECT_FORMAT }
}

/** Aynı biçim içinde sonradan eklenen alanları tamamlar ve uygulamayla gelen yeni hazır hatları ekler */
export function normalizeProject(p: Project): Project {
  const b = defaultBible()
  // Unreal klasör düzeni gelmeden kaydedilmiş projeler klasik düzende kalır: Unreal'daki asset'leri yer değiştirmesin
  const ueLayout = p.bible?.technical?.ueLayout ?? (p.bible?.technical ? 'classic' : b.technical.ueLayout)
  p.bible = { ...b, ...p.bible, technical: { ...b.technical, ...p.bible?.technical, ueLayout, naming: { ...b.technical.naming, ...p.bible?.technical?.naming } } }
  p.name ??= ''
  p.assets ??= []
  p.pipelines ??= []
  p.clips ??= []
  for (const t of PIPELINE_TEMPLATES) if (!p.pipelines.some((x) => x.id === t.id)) p.pipelines.push(structuredClone(t))
  applyContentUpgrades(p)
  return p
}

/**
 * Bir kerelik içerik güncellemeleri: hazır hatlarda eski varsayılan değeri taşıyan ayarı yenisine çevirir. Her biri
 * projeye bir kez uygulanır (p.upgrades); sonradan kullanıcı aynı değeri seçerse bir daha değiştirilmez.
 */
export function applyContentUpgrades(p: Project): void {
  const done = new Set(p.upgrades ?? [])
  // 0.50: 3D'ye çevrilen konsept görseller asset'in oranında çizilir (eski varsayılan 1:1 nesneyi de kareleştiriyordu)
  if (!done.has('meshy-aspect-auto')) {
    for (const t of PIPELINE_TEMPLATES) {
      if (productionKind(t) !== 'model3d') continue
      const mine = p.pipelines.find((x) => x.id === t.id)
      for (const n of mine?.nodes ?? []) {
        const tn = t.nodes.find((x) => x.id === n.id)
        if (n.type === 'image.meshy' && tn?.type === 'image.meshy' && tn.params.aspect_ratio === 'auto' && n.params.aspect_ratio === '1:1') n.params = { ...n.params, aspect_ratio: 'auto' }
      }
    }
    done.add('meshy-aspect-auto')
  }
  p.upgrades = [...done]
}

/** Diske yazılacak hal: biçim numarası en başta (eski / yeni sürümler dosyanın başından okuyabilsin) */
export function serializeProject(p: Project): string {
  const { version: _v, rev: _rev, ...rest } = p
  return JSON.stringify({ version: PROJECT_FORMAT, ...rest }, null, 2)
}

/** Dosyanın başındaki biçim numarası (tüm dosyayı ayrıştırmadan; bulunamazsa 0) */
export function headFormat(head: string): number {
  const m = /^\s*\{\s*"version"\s*:\s*(\d+)/.exec(head)
  return m ? Number(m[1]) : 0
}
