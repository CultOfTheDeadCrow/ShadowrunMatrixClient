/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_HOMESERVER_URL: string
  readonly VITE_GIT_COMMIT: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
