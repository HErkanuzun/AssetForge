// SPDX-License-Identifier: AGPL-3.0-only
// "Birlikte aç" menüsü: dosyayı bu bilgisayarda kurulu bir uygulamada açar. Blender'da düzenlenen model kaydedilince
// uygulamaya döner; Krita / GIMP / Audacity'de kaydedilen dosyanın önizlemesi tazelenir. Tarayıcı sürümünde gizlidir.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { fileKind, toolsFor, type ExternalTool } from '../../../shared/external'
import { L } from '../../../shared/i18n'
import { useStore } from '../store'
import { Icon } from './icons'
import '../external.css'

let toolsP: Promise<ExternalTool[]> | null = null
/** Araç listesi bir kez sorulur; menü her açılışta tazeler (yeni kurulan uygulama görünsün) */
export function loadTools(fresh = false): Promise<ExternalTool[]> {
  if (!toolsP || fresh) toolsP = window.forge.external.tools().catch(() => [])
  return toolsP
}

const HINT: Record<string, string> = {
  blender: L('Kaydedince buraya döner', 'Comes back here when you save', '保存后会回到这里'),
  krita: L('Boyama, rötuş', 'Painting, touch-ups', '绘画、修图'),
  gimp: L('Fotoğraf düzenleme', 'Photo editing', '图片编辑'),
  aseprite: L('Piksel sanatı', 'Pixel art', '像素画'),
  inkscape: L('Vektör', 'Vector', '矢量'),
  audacity: L('Kes, temizle, efekt', 'Cut, clean up, effects', '剪裁、降噪、特效')
}

const MISSING: Record<string, string> = {
  model: L('Blender bulunamadı: Ayarlar → Yerel araçlar → Blender', 'Blender not found: Settings → Local tools → Blender', '未找到 Blender。请前往“设置 → 本地工具 → Blender”配置。'),
  image: L('Krita, GIMP ya da Aseprite kurulursa burada görünür', 'Krita, GIMP or Aseprite show up here once installed', '安装 Krita、GIMP 或 Aseprite 后会显示在这里'),
  audio: L('Audacity kurulursa burada görünür', 'Audacity shows up here once installed', '安装 Audacity 后会显示在这里'),
  vector: L('Inkscape kurulursa burada görünür', 'Inkscape shows up here once installed', '安装 Inkscape 后会显示在这里')
}

export function OpenWith(props: { file: string; jobId?: string; label?: string; compact?: boolean; className?: string }) {
  const { toast } = useStore()
  const [at, setAt] = useState<{ x: number; y: number; up: boolean } | null>(null)
  const [tools, setTools] = useState<ExternalTool[] | null>(null)
  const btn = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!at) return
    const close = (e: Event) => {
      const t = e.target as Element | null
      if (!t?.closest?.('.ow-menu') && !btn.current?.contains(t)) setAt(null)
    }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setAt(null)
    const off = () => setAt(null)
    window.addEventListener('pointerdown', close, true)
    window.addEventListener('keydown', esc)
    window.addEventListener('resize', off)
    window.addEventListener('scroll', off, true)
    return () => {
      window.removeEventListener('pointerdown', close, true)
      window.removeEventListener('keydown', esc)
      window.removeEventListener('resize', off)
      window.removeEventListener('scroll', off, true)
    }
  }, [at])

  if (window.forge.isWeb) return null

  const toggle = () => {
    if (at) return setAt(null)
    const r = btn.current!.getBoundingClientRect()
    const up = r.bottom + 260 > window.innerHeight
    setAt({ x: Math.max(8, Math.min(r.left, window.innerWidth - 280)), y: up ? r.top - 6 : r.bottom + 6, up })
    loadTools(true).then(setTools, () => setTools([]))
  }

  const run = async (id: string) => {
    setAt(null)
    try {
      const r = await window.forge.external.open(id, props.file, props.jobId)
      if (r.tool === 'blender')
        toast(
          L(
            'Blender açılıyor. Düzenleyip Ctrl+S ile kaydedin; model buraya döner.',
            'Opening Blender. Edit, then save with Ctrl+S; the model comes back here.',
            '正在打开 Blender。编辑后按 Ctrl+S 保存，模型会回到这里。'
          ),
          'info'
        )
    } catch (e) {
      toast((e as Error).message, 'error')
    }
  }

  const kind = fileKind(props.file)
  const list = tools ? toolsFor(tools, props.file) : []

  return (
    <>
      <button
        ref={btn}
        type="button"
        className={props.className ?? (props.compact ? 'ow-btn' : 'link')}
        onClick={toggle}
        title={L('Başka bir uygulamada aç', 'Open in another application', '在另一个应用程序中打开')}
        aria-haspopup="menu"
        aria-expanded={!!at}
      >
        {props.compact ? <Icon name="edit" size={11} /> : <>✎ {props.label ?? L('Düzenle / aç', 'Edit / open', '编辑 / 打开')}</>}
      </button>
      {at &&
        createPortal(
          <div className={`ow-menu ${at.up ? 'up' : ''}`} style={{ left: at.x, top: at.y }} role="menu">
            {tools === null && <div className="ow-note">{L('Uygulamalar aranıyor…', 'Looking for applications…', '正在查找应用…')}</div>}
            {list.map((t) => (
              <button key={t.id} className="ow-item" role="menuitem" onClick={() => void run(t.id)}>
                <span className={`ow-ico t-${t.id}`}>{t.name[0]}</span>
                <span className="ow-txt">
                  <b>{t.id === 'blender' ? L('Blender’da düzenle', 'Edit in Blender', '在 Blender 中编辑') : L(`${t.name} ile aç`, `Open in ${t.name}`, `用 ${t.name} 打开`)}</b>
                  <small>{HINT[t.id] ?? ''}</small>
                </span>
              </button>
            ))}
            {tools !== null && !list.length && kind && <div className="ow-note">{MISSING[kind]}</div>}
            <div className="ow-sep" />
            <button className="ow-item" role="menuitem" onClick={() => void run('system')}>
              <span className="ow-ico t-system">
                <Icon name="link" size={12} />
              </span>
              <span className="ow-txt">
                <b>{L('Varsayılan uygulama', 'Default application', '默认应用程序')}</b>
                <small>{L('Windows’un seçtiği program', 'Whatever the system picks', '由系统选择打开方式')}</small>
              </span>
            </button>
            <button
              className="ow-item"
              role="menuitem"
              onClick={() => {
                setAt(null)
                void window.forge.showItem(props.file)
              }}
            >
              <span className="ow-ico t-system">
                <Icon name="folder" size={12} />
              </span>
              <span className="ow-txt">
                <b>{L('Klasörde göster', 'Show in folder', '在文件夹中显示')}</b>
                <small>{props.file.split(/[\\/]/).pop()}</small>
              </span>
            </button>
          </div>,
          document.body
        )}
    </>
  )
}
