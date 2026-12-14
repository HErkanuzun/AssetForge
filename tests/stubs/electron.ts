// SPDX-License-Identifier: AGPL-3.0-only
// Testlerde gerçek Electron yerine kullanılan en küçük sahte modül.
import os from 'node:os'
import path from 'node:path'

// paralel çalışan test dosyaları aynı settings.json dosyasına yazmasın: her işçinin kendi klasörü
const tmp = path.join(os.tmpdir(), `assetforge-test-${process.env.VITEST_POOL_ID ?? 0}`)

export const app = {
  getPath: (_name: string) => tmp,
  getAppPath: () => process.cwd(),
  getVersion: () => '0.0.0-test',
  isPackaged: false
}

export const safeStorage = {
  isEncryptionAvailable: () => true,
  encryptString: (s: string) => Buffer.from(`enc:${s}`),
  decryptString: (b: Buffer) => b.toString().replace(/^enc:/, '')
}

let clip = ''
export const clipboard = {
  readText: async () => clip,
  writeText: (s: string) => {
    clip = s
  },
  clear: () => {
    clip = ''
  }
}

export const shell = { openExternal: async (_url: string) => undefined }

/** Görsel çözme testlerde yok: boş görsel */
export const nativeImage = { createFromPath: (_file: string) => ({ isEmpty: () => true, getSize: () => ({ width: 0, height: 0 }), toBitmap: () => Buffer.alloc(0) }) }

export const Menu = {
  buildFromTemplate: (template: unknown[]) => ({ items: template, popup: (_o?: unknown) => undefined })
}

export default { app, safeStorage, clipboard, shell, Menu, nativeImage }
