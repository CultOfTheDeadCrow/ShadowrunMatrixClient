export const env = {
  homeserverUrl: import.meta.env.VITE_HOMESERVER_URL || 'https://matrix.org',
  isDevelopment: import.meta.env.DEV,
  isProduction: import.meta.env.PROD,
}
