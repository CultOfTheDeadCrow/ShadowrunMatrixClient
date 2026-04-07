export const env = {
  homeserverUrl: import.meta.env.VITE_HOMESERVER_URL || 'https://matrix.infinite-sidequests.dev',
  gitCommit: import.meta.env.VITE_GIT_COMMIT || 'dev',
  isDevelopment: import.meta.env.DEV,
  isProduction: import.meta.env.PROD,
}
