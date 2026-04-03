export const env = {
  homeserverUrl: import.meta.env.VITE_HOMESERVER_URL || 'https://matrix.infinite-sidequests.dev',
  isDevelopment: import.meta.env.DEV,
  isProduction: import.meta.env.PROD,
}
