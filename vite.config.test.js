import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AGENT_PROXY_PATH,
  CLOUDFLARE_TUNNEL_ALLOWED_HOST,
  createAgentProxy,
  DEFAULT_CLI_PROXY_TARGET,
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
  const proxy = createAgentProxy({ VITE_CLI_PROXY_TARGET: 'http://172.30.16.1:8317' });

  assert.deepEqual(Object.keys(proxy), [AGENT_PROXY_PATH]);
  assert.equal(proxy[AGENT_PROXY_PATH].target, 'http://172.30.16.1:8317');
  assert.equal(resolveCliProxyTarget({ VITE_CLI_PROXY_TARGET: 'http://172.30.16.1:8317' }), 'http://172.30.16.1:8317');
});

test('Vite dev server allows Cloudflare quick tunnel hostnames only by suffix', async () => {
  const { default: config } = await import('./vite.config.js');

  assert.equal(CLOUDFLARE_TUNNEL_ALLOWED_HOST, '.trycloudflare.com');
  assert.deepEqual(config.server.allowedHosts, [CLOUDFLARE_TUNNEL_ALLOWED_HOST]);
});
