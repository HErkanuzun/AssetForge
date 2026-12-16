// SPDX-License-Identifier: AGPL-3.0-only
// Asset'e sağ tık: Kütüphane kartı ve Tablo satırı aynı menüyü açar. Sağ tıklanan asset seçimin içindeyse ve birden
// çok asset seçiliyse menü seçimin tamamı için çalışır (Üret, Durum, Öncelik, Sil).
import type { MouseEvent } from 'react'
import type { AssetSpec, Project } from '../../../shared/types'
import { suggestPipeline } from '../../../shared/templates'
import { nextAssetIds } from '../../../shared/aiForms'
import { L, statusLabel } from '../../../shared/i18n'
import { useNav } from '../App'
import { useStore } from '../store'
import { openContextMenu, type MenuEntry } from './ContextMenu'
import { confirmDialog } from './overlay'

const STATUSES = ['Brief', 'Üretildi']
const PRIORITIES = ['P0', 'P1', 'P2', 'P3']

/** Kütüphane / Tablo için menü açıcı; "Düzenle" onEdit'i çağırır (Kütüphane: Tablo görünümünde asset'i açar) */
export function useAssetMenu(o: {
  onEdit: (id: string) => void
  /** Sayfada Sil tuşu seçimi siliyorsa menüde gösterilir (Kütüphane) */
  deleteKey?: boolean
}): (e: MouseEvent, asset: AssetSpec) => void {
  const { project, update, startRun, toast, selectedAssets, setSelectedAssets, jobs, me } = useStore()
  const nav = useNav()
  const canUe = !import.meta.env.VITE_FORGE_CLOUD && (!me || me.role === 'owner')

  return (e, a) => {
    const p = project as Project
    const multi = selectedAssets.length > 1 && selectedAssets.includes(a.id)
    const targets = multi ? p.assets.filter((x) => selectedAssets.includes(x.id)) : [a]
    const ids = targets.map((x) => x.id)
    const n = targets.length
    const one = n === 1
    const label = one ? `“${a.name || a.id}”` : L(`${n} asset`, `${n} assets`, `${n} 个资产`)
    const patchAll = (patch: Partial<AssetSpec>) => update((pr) => ({ ...pr, assets: pr.assets.map((x) => (ids.includes(x.id) ? { ...x, ...patch } : x)) }))
    const produce = async (pipelineId: string, which: string[]) => {
      try {
        await startRun(pipelineId, which)
        toast(L(`${which.length} iş başlatıldı`, `${which.length} jobs started`, `已启动 ${which.length} 个任务`), 'ok')
      } catch (err) {
        toast((err as Error).message, 'error')
      }
    }
    const suggested = suggestPipeline(a)
    const lastJob = jobs.filter((j) => j.assetId === a.id).sort((x, y) => y.createdAt - x.createdAt)[0]
    const statuses = [...new Set([...STATUSES, ...p.assets.map((x) => x.status).filter(Boolean)])]
    const isSel = selectedAssets.includes(a.id)

    const entries: MenuEntry[] = [
      one && { label: L('Düzenle', 'Edit', '编辑'), icon: 'edit', onSelect: () => o.onEdit(a.id) },
      {
        label: one ? L('Üret', 'Generate', '生成') : L(`${n} asset’i üret`, `Generate ${n} assets`, `生成 ${n} 个资产`),
        icon: 'bolt',
        items: [
          one && p.pipelines.some((x) => x.id === suggested)
            ? { label: `${p.pipelines.find((x) => x.id === suggested)!.name}`, hint: L('önerilen', 'suggested', '推荐'), icon: 'spark', onSelect: () => produce(suggested, ids) }
            : !one && {
                label: L('Her biri kendi önerilen hattıyla', 'Each with its own suggested pipeline', '各自使用推荐的管线'),
                icon: 'spark',
                onSelect: async () => {
                  const groups = new Map<string, string[]>()
                  for (const t of targets) {
                    const s = suggestPipeline(t)
                    const pl = p.pipelines.some((x) => x.id === s) ? s : p.pipelines[0]?.id
                    if (pl) groups.set(pl, [...(groups.get(pl) ?? []), t.id])
                  }
                  for (const [pl, which] of groups) await produce(pl, which)
                }
              },
          'sep',
          ...p.pipelines.filter((x) => !one || x.id !== suggested).map((x) => ({ label: x.name, onSelect: () => produce(x.id, ids) }))
        ]
      },
      'sep',
      {
        label: L('Durum', 'Status', '状态'),
        icon: 'check',
        items: [
          ...statuses.map((s) => ({ label: statusLabel(s), checked: targets.every((x) => x.status === s), onSelect: () => patchAll({ status: s }) })),
          'sep',
          { label: L('Durumu temizle', 'Clear status', '清除状态'), onSelect: () => patchAll({ status: '' }) }
        ]
      },
      {
        label: L('Öncelik', 'Priority', '优先级'),
        icon: 'sliders',
        items: PRIORITIES.map((s) => ({ label: s, checked: targets.every((x) => x.priority === s), onSelect: () => patchAll({ priority: s }) }))
      },
      one && {
        label: isSel ? L('Seçimden çıkar', 'Deselect', '取消选择') : L('Seç', 'Select', '选择'),
        icon: 'check',
        onSelect: () => setSelectedAssets(isSel ? selectedAssets.filter((x) => x !== a.id) : [...selectedAssets, a.id])
      },
      'sep',
      one && {
        label: L('Kopyasını oluştur', 'Duplicate', '创建副本'),
        icon: 'copy',
        onSelect: () => {
          const [id] = nextAssetIds(p.assets, 1)
          update((pr) => {
            const i = pr.assets.findIndex((x) => x.id === a.id)
            const copy: AssetSpec = { ...structuredClone(a), id, name: a.name + L(' (kopya)', ' (copy)', '（副本）'), status: 'Brief' }
            const assets = [...pr.assets]
            assets.splice(i + 1, 0, copy)
            return { ...pr, assets }
          })
          toast(L(`Kopya oluşturuldu: ${id}`, `Duplicated as ${id}`, `已创建副本：${id}`), 'ok')
        }
      },
      one && {
        label: L('Çıktı klasörünü aç', 'Open output folder', '打开输出文件夹'),
        icon: 'folder',
        disabled: !lastJob,
        hint: lastJob ? undefined : L('henüz yok', 'none yet', '还没有'),
        onSelect: () => lastJob && window.forge.openPath(lastJob.outDir).catch((err: Error) => toast(err.message, 'error'))
      },
      one &&
        lastJob && {
          label: L('Son üretimi göster', 'Show the last job', '查看最近任务'),
          icon: 'jobs',
          onSelect: () => {
            try {
              sessionStorage.setItem('forge.jobs.focus', lastJob.id)
            } catch {
              /* depolama kapalı */
            }
            nav.go('jobs')
          }
        },
      one &&
        canUe && {
          label: L('Unreal’da bul', 'Find in Unreal', '在 Unreal 中查找'),
          icon: 'search',
          onSelect: async () => {
            try {
              const r = await window.forge.ueReveal(a.id)
              if (r.found) toast(L(`Unreal’da ${r.found} dosya seçildi · ${r.folder}`, `${r.found} files selected in Unreal · ${r.folder}`, `已在 Unreal 中选中 ${r.found} 个文件 · ${r.folder}`), 'ok')
              else
                toast(
                  L(`Unreal’da henüz yok. Aktarılınca burada olacak: ${r.folder}`, `Not in Unreal yet. Once imported it goes to: ${r.folder}`, `Unreal 中还没有。导入后会放在：${r.folder}`),
                  'info'
                )
            } catch (err) {
              toast((err as Error).message, 'error')
            }
          }
        },
      one && {
        label: L('ID’yi kopyala', 'Copy ID', '复制 ID'),
        icon: 'copy',
        hint: a.id,
        onSelect: async () => {
          try {
            await navigator.clipboard.writeText(a.id)
            toast(L(`Kopyalandı: ${a.id}`, `Copied: ${a.id}`, `已复制：${a.id}`), 'ok')
          } catch {
            toast(a.id, 'info')
          }
        }
      },
      'sep',
      {
        label: one ? L('Listeden sil', 'Remove from list', '从列表中移除') : L(`${n} asset’i listeden sil`, `Remove ${n} assets from the list`, `从列表中移除 ${n} 个资产`),
        icon: 'trash',
        danger: true,
        hint: o.deleteKey ? L('Sil tuşu', 'Del', 'Del') : undefined,
        onSelect: async () => {
          const ok = await confirmDialog({
            title: L(`${label} silinsin mi?`, `Delete ${label}?`, `确定删除 ${label} 吗？`),
            message: L('Üretilmiş dosyalar silinmez; yalnızca listeden çıkar.', 'Generated files are kept; only the list entry is removed.', '已生成的文件会保留，只会从列表中移除条目。'),
            danger: true
          })
          if (!ok) return
          update((pr) => ({ ...pr, assets: pr.assets.filter((x) => !ids.includes(x.id)) }))
          setSelectedAssets(selectedAssets.filter((x) => !ids.includes(x)))
          toast(L(`${label} silindi`, `${label} deleted`, `已删除 ${label}`), 'ok')
        }
      }
    ]
    openContextMenu(e, entries)
  }
}
