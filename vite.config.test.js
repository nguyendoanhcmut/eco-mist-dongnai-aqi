import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AGENT_PROXY_PATH,
  CLOUDFLARE_TUNNEL_ALLOWED_HOST,
  createAgentProxy,
  createAgentProxyHeaders,
  DEFAULT_CLI_PROXY_TARGET,
  resolveServerCliProxyAuthorization,
  resolveCliProxyTarget,
} from './vite.config.js';

test('Vite Agent proxy targets reachable WSL CLIProxy by default', () => {
  assert.equal(AGENT_PROXY_PATH, '/v1/chat/completions');
  assert.equal(resolveCliProxyTarget({}), DEFAULT_CLI_PROXY_TARGET);
  assert.equal(DEFAULT_CLI_PROXY_TARGET, 'http://172.30.16.1:8317');
  assert.doesNotMatch(DEFAULT_CLI_PROXY_TARGET, /127\.0\.0\.1:8317/);

  const proxy = createAgentProxy({});
  assert.equal(proxy[AGENT_PROXY_PATH].target, 'http://172.30.16.1:8317');
  assert.equal(proxy[AGENT_PROXY_PATH].changeOrigin, true);
  assert.equal(proxy[AGENT_PROXY_PATH].secure, false);
});

test('Vite Agent proxy can use an explicit CLIProxy target without changing the browser path', () => {
  const proxy = createAgentProxy({ CLI_PROXY_TARGET: 'http://172.30.16.1:8317' });

  assert.deepEqual(Object.keys(proxy), [AGENT_PROXY_PATH]);
  assert.equal(proxy[AGENT_PROXY_PATH].target, 'http://172.30.16.1:8317');
  assert.equal(proxy[AGENT_PROXY_PATH].headers, undefined);
  assert.equal(resolveCliProxyTarget({ CLI_PROXY_TARGET: 'http://172.30.16.1:8317' }), 'http://172.30.16.1:8317');
});

test('Vite Agent proxy injects credentials only from server-side env', () => {
  const proxy = createAgentProxy({
    CLI_PROXY_TARGET: 'http://172.30.16.1:8317',
    CLI_PROXY_AUTHORIZATION: 'Bearer server-side-only',
    VITE_CLI_PROXY_AUTHORIZATION: 'Bearer browser-env-must-be-ignored',
  });

  assert.equal(resolveServerCliProxyAuthorization({
    CLI_PROXY_AUTHORIZATION: 'Bearer server-side-only',
  }), 'Bearer server-side-only');
  assert.deepEqual(createAgentProxyHeaders({
    CLI_PROXY_AUTHORIZATION: 'Bearer server-side-only',
  }), { Authorization: 'Bearer server-side-only' });
  assert.equal(createAgentProxyHeaders({
    VITE_CLI_PROXY_AUTHORIZATION: 'Bearer browser-env-must-be-ignored',
  }), undefined);
  assert.equal(proxy[AGENT_PROXY_PATH].target, 'http://172.30.16.1:8317');
  assert.deepEqual(proxy[AGENT_PROXY_PATH].headers, { Authorization: 'Bearer server-side-only' });
});

test('Vite Agent proxy can derive server-only bearer token without exposing it to browser config', () => {
  assert.equal(resolveServerCliProxyAuthorization({ CLI_PROXY_BEARER_TOKEN: 'server-token' }), 'Bearer server-token');
  assert.equal(resolveServerCliProxyAuthorization({ CLIPROXY_API_KEY: 'server-key' }), 'Bearer server-key');
  assert.equal(resolveServerCliProxyAuthorization({ VITE_CLI_PROXY_BEARER_TOKEN: 'browser-token' }), '');
});

test('Vite Agent proxy target ignores browser-exposed VITE env names', () => {
  assert.equal(resolveCliProxyTarget({ VITE_CLI_PROXY_TARGET: 'http://172.30.16.1:8317' }), DEFAULT_CLI_PROXY_TARGET);
  assert.equal(createAgentProxy({ VITE_CLI_PROXY_TARGET: 'http://browser-visible.invalid' })[AGENT_PROXY_PATH].target, DEFAULT_CLI_PROXY_TARGET);
});

test('Vite dev server allows Cloudflare quick tunnel hostnames only by suffix', async () => {
  const { default: config } = await import('./vite.config.js');

  assert.equal(CLOUDFLARE_TUNNEL_ALLOWED_HOST, '.trycloudflare.com');
  assert.deepEqual(config.server.allowedHosts, [CLOUDFLARE_TUNNEL_ALLOWED_HOST]);
});
