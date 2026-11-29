import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { App } from './app/App'
import { requestPersistentStorage } from './db'
import { countVisit } from './lib/visitCount'
import './index.css'
import { applyTheme, readStoredTheme } from './ui/theme/themes'

const root = document.getElementById('root')
if (!root) throw new Error('Root element #root not found')

applyTheme(readStoredTheme())

// Ask the browser to keep our IndexedDB data instead of evicting it under storage pressure.
void requestPersistentStorage()

// One anonymous visit count per app load, never in demo mode (src/lib/visitCount.ts).
countVisit('app')

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
