// SPDX-License-Identifier: AGPL-3.0-only
import { resolve } from 'node:path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import pkg from './package.json'

export default defineConfig({
  main: {
    // Bağımlılıklar out/main'e gömülür; app.asar'a ham node_modules girmez (paket: build.files "!node_modules/**").
    // Eskiden ~50 MB / 8400 dosyalık node_modules kopyası taşınıyordu: arayüz paketleri (react, three…) zaten
    // out/renderer'a gömülü olduğundan hiç yüklenmiyordu. electron ve Node yerleşikleri electron-vite'ta hep dışarıda.
    build: { externalizeDeps: false }
  },
  preload: {
    build: { externalizeDeps: true }
  },
  renderer: {
    root: resolve(__dirname, 'src/renderer'),
    plugins: [react()],
    define: { __APP_VERSION__: JSON.stringify(pkg.version) },
    // electron-vite arayüzü varsayılan olarak küçültmez (~5 MB düz kod). Küçültülmüş kod daha hızlı ayrıştırılır;
    // fonksiyon / sınıf adları korunur ki hata raporlarındaki yığın izleri okunur kalsın.
    build: {
      minify: 'oxc',
      rolldownOptions: { output: { minify: { compress: true, mangle: { keepNames: true }, codegen: true } } }
    }
  }
})
