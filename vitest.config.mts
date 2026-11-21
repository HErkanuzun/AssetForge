import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: { electron: resolve(import.meta.dirname, 'tests/stubs/electron.ts') }
  },
  test: {
    environment: 'node',
    // Arayüz metinleri sistem dilinden bağımsız olsun (testler Türkçe metinleri denetler)
    env: { FORGE_LANG: 'tr' },
    include: ['tests/**/*.test.ts'],
    coverage: { provider: 'v8', include: ['src/main/**', 'src/shared/**'] }
  }
})
