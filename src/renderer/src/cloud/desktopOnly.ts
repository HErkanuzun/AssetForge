// SPDX-License-Identifier: AGPL-3.0-only
// Web sürümünde açık sayfalar ve masaüstüne kalan işler için ortak metin (köprü ve arayüz kullanır)
import { L } from '../../../shared/i18n'

/** Web sürümünde açılan sayfalar: projeyi düzenleyen, bu bilgisayara ihtiyaç duymayanlar ('home' web'de karşılama sayfasıdır) */
export const CLOUD_PAGES = ['home', 'design', 'story', 'world', 'gamedata', 'bible', 'pipeline', 'settings'] as const

export const desktopOnlyMessage = () =>
  L(
    'Bu işlem masaüstü uygulamasında çalışır (üretim, Unreal, Blender, ComfyUI, yapay zekâ ve dosyalar). Projeniz bulutta: masaüstünde aynı hesapla giriş yapıp Ayarlar → Hesabım → Buluttaki projeler’den indirin.',
    'This runs in the desktop app (production, Unreal, Blender, ComfyUI, AI and files). Your project is in the cloud: sign in with the same account on the desktop and download it from Settings → My account → Projects in the cloud.',
    '此操作需在桌面应用中运行（生成、Unreal、Blender、ComfyUI、AI 和文件操作）。项目已保存在云端：请在桌面应用中使用同一账号登录，然后前往“设置 → 我的账号 → 云端项目”下载。'
  )
