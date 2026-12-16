// SPDX-License-Identifier: AGPL-3.0-only
// Sağ tık menüsü: Electron pencerelerinde varsayılan menü yoktur, bu yüzden metin kutularına sağ tıkla yapıştırılamıyordu
// (ör. API anahtarı). Yazılabilir alanda Kes / Kopyala / Yapıştır / Tümünü seç; seçili metinde Kopyala. Eylemleri
// Electron'un kendi rolleri yapar (parola alanında kopyalama Chromium'ca kapalıdır).
import { Menu, type BrowserWindow, type ContextMenuParams, type MenuItemConstructorOptions } from 'electron'
import { L } from '../shared/i18n'

type Params = Pick<ContextMenuParams, 'isEditable' | 'selectionText' | 'editFlags'>

export function contextMenuItems(p: Params): MenuItemConstructorOptions[] {
  if (p.isEditable)
    return [
      { role: 'cut', label: L('Kes', 'Cut', '剪切 (E)'), enabled: p.editFlags.canCut },
      { role: 'copy', label: L('Kopyala', 'Copy', '复制'), enabled: p.editFlags.canCopy },
      { role: 'paste', label: L('Yapıştır', 'Paste', '粘贴'), enabled: p.editFlags.canPaste },
      { type: 'separator' },
      { role: 'selectAll', label: L('Tümünü seç', 'Select all', '全选'), enabled: p.editFlags.canSelectAll }
    ]
  if (p.selectionText.trim()) return [{ role: 'copy', label: L('Kopyala', 'Copy', '复制') }]
  return []
}

export function attachContextMenu(win: BrowserWindow): void {
  win.webContents.on('context-menu', (_e, params) => {
    const items = contextMenuItems(params)
    if (items.length) Menu.buildFromTemplate(items).popup({ window: win })
  })
}
