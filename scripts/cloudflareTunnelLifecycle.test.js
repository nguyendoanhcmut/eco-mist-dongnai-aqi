import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AGENT_PROXY_PATH,
  APP_PATH,
  assertPortBoundary,
  createCleanupCommand,
  createLifecycleEvidence,
  DEFAULT_LOCAL_URL,
  extractTryCloudflareUrl,
  findMissingKeepRunningFields,
  OFF_LIMITS_PORT,
  redactSensitiveText,
  validateKeepRunningHandoff,
  VALIDATION_PORT,
} from './cloudflareTunnelLifecycle.js';

test('tunnel lifecycle helper enforces mission port boundaries', () => {
  assert.equal(VALIDATION_PORT, 5179);
  assert.equal(OFF_LIMITS_PORT, 5178);
  assert.equal(APP_PATH, '/eco-mist-dongnai-aqi/');
  assert.equal(AGENT_PROXY_PATH, '/v1/chat/completions');

  assert.equal(assertPortBoundary(DEFAULT_LOCAL_URL).port, '5179');
  assert.throws(
    () => assertPortBoundary('http://127.0.0.1:5178'),
    /off-limits/,
  );
  assert.throws(
    () => assertPortBoundary('http://127.0.0.1:5180'),
    /must use port 5179/,
  );
  assert.throws(
    () => assertPortBoundary('http://192.168.1.25:5179'),
    /must target local Vite/,
  );
});

test('tunnel lifecycle helper extracts trycloudflare URL from logs', () => {
  const log = [
    'INF Starting tunnel tunnelID=dev',
    'INF +--------------------------------------------------------------------------------------------+',
    'INF |  Your quick Tunnel has been created! Visit it at (it may take some time to be reachable): |',
    'INF |  https://gentle-park-hcm.trycloudflare.com                                                 |',
    'INF +--------------------------------------------------------------------------------------------+',
  ].join('\n');

  assert.equal(extractTryCloudflareUrl(log), 'https://gentle-park-hcm.trycloudflare.com');
  assert.equal(extractTryCloudflareUrl('no public url yet'), null);
});

test('cleanup evidence records validation-owned PIDs and a proof command without port 5178', () => {
  const command = createCleanupCommand({
    pids: [12345, 12345, 12346],
    logPath: '/tmp/eco-mist-mapmat-tunnel-evidence/cloudflared.log',
  });

  assert.match(command, /kill -TERM -12345/);
  assert.match(command, /ps -p 12345 12346/);
  assert.match(command, /cloudflared\.log/);
  assert.doesNotMatch(command, /5178/);
});

test('keep-running handoff is rejected unless all required demo ownership fields are present', () => {
  const incomplete = {
    url: 'https://gentle-park-hcm.trycloudflare.com',
    pids: [12345],
    logPath: '/tmp/cloudflared.log',
    owner: 'worker-session',
  };

  assert.deepEqual(
    findMissingKeepRunningFields(incomplete),
    ['purpose', 'expectedExpiry', 'cleanupCommand', 'healthStatus'],
  );
  assert.throws(() => validateKeepRunningHandoff(incomplete), /missing required evidence/);

  const complete = validateKeepRunningHandoff({
    ...incomplete,
    purpose: 'phone demo',
    expectedExpiry: '2026-05-14T06:00:00Z',
    cleanupCommand: 'kill -TERM -12345',
    healthStatus: 'public app healthcheck passed',
  });

  assert.equal(complete.mode, 'keep-running');
  assert.equal(complete.url, 'https://gentle-park-hcm.trycloudflare.com');
  assert.deepEqual(complete.pids, [12345]);
});

test('lifecycle evidence is secret-safe and defaults to cleanup proof', () => {
  const evidence = createLifecycleEvidence({
    mode: 'cleanup',
    localUrl: DEFAULT_LOCAL_URL,
    url: 'https://gentle-park-hcm.trycloudflare.com',
    pids: [12345],
    logPath: '/tmp/cloudflared.log',
    appHealth: {
      public: {
        ok: true,
        status: 200,
        authorization: 'Bearer should-not-leak',
      },
    },
    agentProxyHealth: {
      ok: false,
      status: 404,
      error: 'token=super-secret endpoint failed',
    },
    cleanup: {
      beforePids: [12345],
      survivorsAfterTerm: [],
      aliveAfterCleanup: [],
    },
    keepAwake: {
      status: 'recorded',
      proof: 'systemd-inhibit --what=sleep --why=validation sleep 180 pid=123',
    },
  });

  const serialized = JSON.stringify(evidence);
  assert.equal(evidence.mode, 'cleanup');
  assert.equal(evidence.boundaries.requiredPort, 5179);
  assert.equal(evidence.boundaries.offLimitsPort, 5178);
  assert.deepEqual(evidence.cleanup.aliveAfterCleanup, []);
  assert.equal(evidence.keepAwake.status, 'recorded');
  assert.match(evidence.commands.vite, /--port 5179 --strictPort/);
  assert.match(evidence.commands.cloudflared, /127\.0\.0\.1:5179/);
  assert.doesNotMatch(serialized, /should-not-leak|super-secret|Bearer/);
  assert.equal(redactSensitiveText('Authorization: Bearer abc.def token=top-secret').includes('top-secret'), false);
});
