import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  AGENT_CHAT_PROXY_PATH,
  API_CONFIG,
  DEFAULT_DEMO_DESTINATION,
  DEFAULT_DEMO_ORIGIN,
  getUserLocation,
  HCM_CENTER,
  resolveAgentChatEndpoint,
  USER_LOCATION,
} from './config.js';

test('getUserLocation returns the default demo origin without passive browser geolocation', async () => {
  const originalNavigator = globalThis.navigator;
  let geolocationCalls = 0;

  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      geolocation: {
        getCurrentPosition() {
          geolocationCalls += 1;
          throw new Error('browser geolocation must not be requested');
        },
        watchPosition() {
          geolocationCalls += 1;
          throw new Error('browser geolocation must not be watched');
        },
      },
    },
  });

  try {
    const location = await getUserLocation();

    assert.equal(geolocationCalls, 0);
    assert.deepEqual(HCM_CENTER, [106.7009, 10.7769]);
    assert.equal(location.lat, DEFAULT_DEMO_ORIGIN.lat);
    assert.equal(location.lng, DEFAULT_DEMO_ORIGIN.lng);
    assert.equal(location.label, 'Ga Metro Thảo Điền');
    assert.equal(DEFAULT_DEMO_DESTINATION.label, 'ĐH Bách Khoa TP.HCM cơ sở Lý Thường Kiệt');
    assert.notEqual(location.label, 'Bến Thành');
    assert.equal(location.label, USER_LOCATION.label);
    assert.equal(location.fallback, true);
  } finally {
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: originalNavigator,
    });
  }
});

test('Agent chat defaults to a same-origin path instead of browser localhost', () => {
  assert.equal(AGENT_CHAT_PROXY_PATH, '/v1/chat/completions');
  assert.equal(API_CONFIG.cliProxy, AGENT_CHAT_PROXY_PATH);
  assert.equal(API_CONFIG.cliProxy.startsWith('/'), true);
  assert.doesNotMatch(API_CONFIG.cliProxy, /127\.0\.0\.1:8317/);
  assert.doesNotMatch(API_CONFIG.cliProxy, /^http:\/\/localhost:8317/);
});

test('Agent chat endpoint can be overridden with a browser-reachable Vite env value', () => {
  assert.equal(resolveAgentChatEndpoint({}), AGENT_CHAT_PROXY_PATH);
  assert.equal(
    resolveAgentChatEndpoint({ VITE_AGENT_CHAT_ENDPOINT: 'https://demo-phone.example.test/agent/chat' }),
    'https://demo-phone.example.test/agent/chat',
  );
  assert.equal(resolveAgentChatEndpoint({ VITE_AGENT_CHAT_ENDPOINT: '   ' }), AGENT_CHAT_PROXY_PATH);
});

test('browser config exposes no CLIProxy credential material', () => {
  assert.equal(Object.hasOwn(API_CONFIG, 'cliProxyKey'), false);

  const source = readFileSync(new URL('./config.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /cliProxyKey|CLI_PROXY_AUTHORIZATION|CLI_PROXY_BEARER_TOKEN|CLIPROXY_API_KEY/);
  assert.doesNotMatch(source, /Bearer\s+[A-Za-z0-9._~+/=-]+|Authorization\s*['"]?\s*:/);
});
