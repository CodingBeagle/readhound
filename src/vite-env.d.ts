/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Contact email for the Open Library User-Agent, where one can be sent. */
  readonly VITE_OPENLIBRARY_CONTACT_EMAIL?: string
  /** GoatCounter count endpoint for anonymous visit counts; set only by the GitHub Pages deploy (src/lib/visitCount.ts). */
  readonly VITE_GOATCOUNTER_ENDPOINT?: string
}

/** The app version from package.json, injected by Vite. */
declare const __APP_VERSION__: string
