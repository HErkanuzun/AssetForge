// SPDX-License-Identifier: AGPL-3.0-only
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@xyflow/react/dist/style.css'
import './styles.css'
import './assistant.css'
import './animsys.css'
import './polish.css'
import './shell.css'
import './contextmenu.css'
import './webhome.css'
import App from './App'
import AccountGate from './components/AccountGate'
import CloseAskHost from './components/CloseAskHost'
import { RootBoundary } from './components/ErrorBoundary'
import { StoreProvider } from './store'
import { installWebBridge } from './webBridge'
import { installCloudBridge } from './cloud/cloudBridge'
import { getLang } from '../../shared/i18n'
import { setDocsVersion } from '../../shared/docs'
import { bootFallback } from './boot'

document.documentElement.lang = getLang()
// Yardım düğmeleri kurulu sürümün belgesini açar
setDocsVersion(__APP_VERSION__)

// Herkese açık web sürümü (build:cloud): doğrudan Supabase. Masaüstünün web sunucusundan açıldıysa HTTP köprüsü.
if (import.meta.env.VITE_FORGE_CLOUD) installCloudBridge()
else installWebBridge()
// Web sürümünün açılış perdesi uygulama çizilince açılır (boot.ts); takılırsa en geç birkaç saniyede
bootFallback()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RootBoundary>
      <AccountGate>
        <StoreProvider>
          <App />
        </StoreProvider>
      </AccountGate>
    </RootBoundary>
    <CloseAskHost />
  </StrictMode>
)
