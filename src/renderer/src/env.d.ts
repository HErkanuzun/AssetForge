// SPDX-License-Identifier: AGPL-3.0-only
declare module '*.css'
declare const __APP_VERSION__: string

interface ImportMetaEnv {
  /** Herkese açık web sürümü (npm run build:cloud): masaüstü yerine doğrudan Supabase */
  readonly VITE_FORGE_CLOUD?: string
  readonly VITE_FORGE_ACCOUNT_URL?: string
  readonly VITE_FORGE_ACCOUNT_KEY?: string
}
interface ImportMeta {
  readonly env: ImportMetaEnv
}
