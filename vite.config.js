import process from 'node:process'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export const AGENT_PROXY_PATH = '/v1/chat/completions'
export const DEFAULT_CLI_PROXY_TARGET = 'http://172.30.16.1:8317'
export const CLOUDFLARE_TUNNEL_ALLOWED_HOST = '.trycloudflare.com'

export function resolveCliProxyTarget(env = process.env) {
  return env.CLI_PROXY_TARGET || DEFAULT_CLI_PROXY_TARGET
}

export function resolveServerCliProxyAuthorization(env = process.env) {
  const explicitAuthorization = env.CLI_PROXY_AUTHORIZATION?.trim()
  if (explicitAuthorization) return explicitAuthorization

  const bearerToken = env.CLI_PROXY_BEARER_TOKEN?.trim() || env.CLIPROXY_API_KEY?.trim()
  return bearerToken ? `Bearer ${bearerToken}` : ''
}

export function createAgentProxyHeaders(env = process.env) {
  const authorization = resolveServerCliProxyAuthorization(env)
  return authorization ? { Authorization: authorization } : undefined
}

export function createAgentProxy(env = process.env) {
  const headers = createAgentProxyHeaders(env)
  return {
    [AGENT_PROXY_PATH]: {
      target: resolveCliProxyTarget(env),
      changeOrigin: true,
      secure: false,
      ...(headers ? { headers } : {}),
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  base: '/eco-mist-dongnai-aqi/',
  server: {
    allowedHosts: [CLOUDFLARE_TUNNEL_ALLOWED_HOST],
    proxy: createAgentProxy(),
  },
})
