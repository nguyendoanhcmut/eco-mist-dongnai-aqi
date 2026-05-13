import { spawn } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';

export const VALIDATION_PORT = 5179;
export const OFF_LIMITS_PORT = 5178;
export const DEFAULT_LOCAL_URL = `http://127.0.0.1:${VALIDATION_PORT}`;
export const APP_PATH = '/eco-mist-dongnai-aqi/';
export const AGENT_PROXY_PATH = '/v1/chat/completions';
export const TRYCLOUDFLARE_URL_PATTERN = /https:\/\/[a-z0-9-]+\.trycloudflare\.com\b/i;

const SENSITIVE_KEY_PATTERN = /(authorization|bearer|api[-_]?key|token|password|secret|credential|cookie|set-cookie|x-api-key)/i;
const SENSITIVE_VALUE_PATTERNS = [
  /\bBearer\s+[A-Za-z0-9._~+/=-]+/gi,
  /\b(api[-_]?key|token|password|secret|credential)\s*[:=]\s*['"]?[^'",\s}]+/gi,
  /\b[A-Za-z0-9._%+-]+:[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\b/g,
];

function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export function redactSensitiveText(value) {
  return SENSITIVE_VALUE_PATTERNS.reduce(
    (safeValue, pattern) => safeValue.replace(pattern, '[redacted]'),
    String(value),
  );
}

export function sanitizeEvidenceValue(value, key = '') {
  if (SENSITIVE_KEY_PATTERN.test(key)) return '[redacted]';
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return redactSensitiveText(value);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (Array.isArray(value)) return value.map((item) => sanitizeEvidenceValue(item, key));
  if (typeof value !== 'object') return String(value);

  return Object.fromEntries(
    Object.entries(value)
      .filter(([entryKey]) => !SENSITIVE_KEY_PATTERN.test(entryKey))
      .map(([entryKey, entryValue]) => [entryKey, sanitizeEvidenceValue(entryValue, entryKey)]),
  );
}

export function assertPortBoundary(localUrl = DEFAULT_LOCAL_URL) {
  const parsedUrl = new URL(localUrl);
  const hostname = parsedUrl.hostname;
  const port = Number(parsedUrl.port || (parsedUrl.protocol === 'https:' ? 443 : 80));

  if (!['127.0.0.1', 'localhost'].includes(hostname)) {
    throw new Error(`Cloudflare tunnel validation must target local Vite on 127.0.0.1:${VALIDATION_PORT}`);
  }

  if (port === OFF_LIMITS_PORT) {
    throw new Error(`Port ${OFF_LIMITS_PORT} is off-limits for this mission`);
  }

  if (port !== VALIDATION_PORT) {
    throw new Error(`Cloudflare tunnel validation must use port ${VALIDATION_PORT}, received ${port}`);
  }

  return parsedUrl;
}

export function extractTryCloudflareUrl(logText = '') {
  return String(logText).match(TRYCLOUDFLARE_URL_PATTERN)?.[0] || null;
}

function uniqueNumbers(values) {
  return [...new Set(values.map((value) => Number(value)).filter((value) => Number.isInteger(value) && value > 0))];
}

export function createCleanupCommand({ pids = [], logPath = '' } = {}) {
  const safePids = uniqueNumbers(pids);
  if (safePids.length === 0) return '';

  const pidList = safePids.join(' ');
  const rootPid = safePids[0];
  const logNote = logPath ? ` # log: ${logPath}` : '';
  return `kill -TERM -${rootPid} 2>/dev/null || kill -TERM ${pidList}; sleep 2; ps -p ${pidList} >/dev/null || true${logNote}`;
}

export function findMissingKeepRunningFields(record = {}) {
  const requiredFields = [
    'url',
    'pids',
    'logPath',
    'owner',
    'purpose',
    'expectedExpiry',
    'cleanupCommand',
    'healthStatus',
  ];

  return requiredFields.filter((field) => {
    const value = record[field];
    if (Array.isArray(value)) return value.length === 0;
    if (typeof value === 'object' && value !== null) return Object.keys(value).length === 0;
    return !String(value || '').trim();
  });
}

export function validateKeepRunningHandoff(record = {}) {
  const missingFields = findMissingKeepRunningFields(record);
  const safeUrl = String(record.url || '');

  if (safeUrl && !TRYCLOUDFLARE_URL_PATTERN.test(safeUrl)) {
    missingFields.push('url.trycloudflare');
  }

  if (missingFields.length > 0) {
    throw new Error(`Keep-running tunnel handoff is missing required evidence: ${missingFields.join(', ')}`);
  }

  return sanitizeEvidenceValue({
    ...record,
    mode: 'keep-running',
  });
}

export function createLifecycleEvidence({
  mode = 'cleanup',
  localUrl = DEFAULT_LOCAL_URL,
  url = null,
  pids = [],
  logPath = '',
  appHealth = null,
  agentProxyHealth = null,
  cleanup = null,
  keepAwake = null,
  keepRunningHandoff = null,
  startedAt = new Date().toISOString(),
  endedAt = new Date().toISOString(),
} = {}) {
  assertPortBoundary(localUrl);

  const safePids = uniqueNumbers(pids);
  const cleanupCommand = createCleanupCommand({ pids: safePids, logPath });
  const baseEvidence = {
    feature: 'fix-cloudflare-tunnel-lifecycle-evidence',
    mode,
    startedAt,
    endedAt,
    commands: {
      vite: `CLI_PROXY_TARGET=\${CLI_PROXY_TARGET:-http://172.30.16.1:8317} npm run dev -- --host 127.0.0.1 --port ${VALIDATION_PORT} --strictPort`,
      cloudflared: `\${CLOUDFLARED:-cloudflared} tunnel --url ${DEFAULT_LOCAL_URL}`,
      cleanup: cleanupCommand,
    },
    boundaries: {
      requiredPort: VALIDATION_PORT,
      offLimitsPort: OFF_LIMITS_PORT,
      localUrl,
    },
    url,
    pids: safePids,
    logPath,
    appHealth,
    agentProxyHealth,
    keepAwake: keepAwake || {
      status: 'not-started',
      reason: 'Cleanup validation did not leave a phone-demo tunnel running.',
    },
    cleanup,
  };

  if (mode === 'keep-running') {
    baseEvidence.keepRunningHandoff = validateKeepRunningHandoff({
      ...keepRunningHandoff,
      url,
      pids: safePids,
      logPath,
      cleanupCommand: keepRunningHandoff?.cleanupCommand || cleanupCommand,
    });
  }

  return sanitizeEvidenceValue(baseEvidence);
}

async function fetchStatus(url, { method = 'GET', body, timeoutMs = 10000 } = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method,
      body,
      headers: body ? { 'content-type': 'application/json' } : undefined,
      signal: controller.signal,
    });

    return {
      ok: response.ok,
      status: response.status,
      url,
    };
  } catch (error) {
    return {
      ok: false,
      status: 'error',
      url,
      error: error.name === 'AbortError' ? 'request timed out' : error.message,
    };
  } finally {
    clearTimeout(timeout);
  }
}

async function waitForHealth(url, {
  method = 'GET',
  body,
  timeoutMs = 60000,
  requestTimeoutMs = 10000,
  accept = (health) => health.ok,
} = {}) {
  const deadline = Date.now() + timeoutMs;
  let latestHealth = null;

  while (Date.now() < deadline) {
    latestHealth = await fetchStatus(url, { method, body, timeoutMs: requestTimeoutMs });
    if (accept(latestHealth)) return latestHealth;
    await sleep(1500);
  }

  return latestHealth || {
    ok: false,
    status: 'error',
    url,
    error: 'healthcheck timed out before first attempt completed',
  };
}

async function readLogText(logPath) {
  try {
    return await readFile(logPath, 'utf8');
  } catch {
    return '';
  }
}

async function waitForTryCloudflareUrl(logPath, child, timeoutMs) {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    const logText = await readLogText(logPath);
    const url = extractTryCloudflareUrl(logText);
    if (url) return url;

    if (!isProcessAlive(child.pid)) {
      throw new Error(`cloudflared exited before producing a trycloudflare URL; see ${logPath}`);
    }

    await sleep(1000);
  }

  throw new Error(`Timed out waiting for trycloudflare URL; see ${logPath}`);
}

export function isProcessAlive(pid) {
  try {
    process.kill(Number(pid), 0);
    return true;
  } catch {
    return false;
  }
}

async function collectDescendantPids(rootPid) {
  const entries = await readdir('/proc', { withFileTypes: true }).catch(() => []);
  const parentByPid = new Map();

  await Promise.all(entries
    .filter((entry) => entry.isDirectory() && /^\d+$/.test(entry.name))
    .map(async (entry) => {
      const statPath = `/proc/${entry.name}/stat`;
      const stat = await readFile(statPath, 'utf8').catch(() => '');
      const parts = stat.trim().split(/\s+/);
      if (parts.length > 4) parentByPid.set(Number(entry.name), Number(parts[3]));
    }));

  const descendants = [];
  let changed = true;

  while (changed) {
    changed = false;
    for (const [pid, ppid] of parentByPid.entries()) {
      if (pid === rootPid || descendants.includes(pid)) continue;
      if (ppid === rootPid || descendants.includes(ppid)) {
        descendants.push(pid);
        changed = true;
      }
    }
  }

  return descendants;
}

async function stopValidationOwnedProcessGroup(rootPid) {
  const beforePids = uniqueNumbers([rootPid, ...(await collectDescendantPids(rootPid))]);

  try {
    process.kill(-rootPid, 'SIGTERM');
  } catch {
    try {
      process.kill(rootPid, 'SIGTERM');
    } catch {
      // The process may already be gone; cleanup proof below records final state.
    }
  }

  await sleep(2500);

  const survivorsAfterTerm = beforePids.filter(isProcessAlive);
  if (survivorsAfterTerm.length > 0) {
    try {
      process.kill(-rootPid, 'SIGKILL');
    } catch {
      survivorsAfterTerm.forEach((pid) => {
        try {
          process.kill(pid, 'SIGKILL');
        } catch {
          // The process may have exited between the liveness check and SIGKILL.
        }
      });
    }
  }

  await sleep(1000);

  return {
    beforePids,
    survivorsAfterTerm,
    aliveAfterCleanup: beforePids.filter(isProcessAlive),
  };
}

function parseArgs(argv) {
  const options = {
    mode: 'cleanup',
    localUrl: DEFAULT_LOCAL_URL,
    appPath: APP_PATH,
    agentProxyPath: AGENT_PROXY_PATH,
    urlTimeoutMs: 90000,
    logDir: path.join(os.tmpdir(), 'eco-mist-mapmat-tunnel-evidence'),
    cloudflared: process.env.CLOUDFLARED || 'cloudflared',
    output: '',
    owner: '',
    purpose: '',
    expectedExpiry: '',
    healthStatus: '',
    keepAwakeProof: '',
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    const next = () => argv[index += 1];

    if (arg === '--keep-running') options.mode = 'keep-running';
    else if (arg === '--local-url') options.localUrl = next();
    else if (arg === '--app-path') options.appPath = next();
    else if (arg === '--agent-proxy-path') options.agentProxyPath = next();
    else if (arg === '--url-timeout-ms') options.urlTimeoutMs = Number(next());
    else if (arg === '--log-dir') options.logDir = next();
    else if (arg === '--cloudflared') options.cloudflared = next();
    else if (arg === '--output') options.output = next();
    else if (arg === '--owner') options.owner = next();
    else if (arg === '--purpose') options.purpose = next();
    else if (arg === '--expected-expiry') options.expectedExpiry = next();
    else if (arg === '--health-status') options.healthStatus = next();
    else if (arg === '--keep-awake-proof') options.keepAwakeProof = next();
    else throw new Error(`Unknown option: ${arg}`);
  }

  return options;
}

export async function runCloudflareTunnelLifecycle(rawOptions = {}) {
  const options = { ...parseArgs([]), ...rawOptions };
  const startedAt = new Date().toISOString();
  const localUrl = assertPortBoundary(options.localUrl).origin;
  const timestamp = startedAt.replace(/[:.]/g, '-');
  const logPath = path.join(options.logDir, `cloudflared-${timestamp}.log`);
  const evidencePath = options.output || path.join(options.logDir, `cloudflare-lifecycle-${timestamp}.json`);

  await mkdir(options.logDir, { recursive: true });

  const localAppHealth = await fetchStatus(new URL(options.appPath, localUrl).toString());
  if (!localAppHealth.ok) {
    throw new Error(`Local app healthcheck failed before starting tunnel: ${JSON.stringify(localAppHealth)}`);
  }

  const logStream = createWriteStream(logPath, { flags: 'a' });
  const child = spawn(options.cloudflared, ['tunnel', '--url', localUrl], {
    detached: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: process.env,
  });

  child.stdout.pipe(logStream);
  child.stderr.pipe(logStream);
  child.unref();

  let evidence;

  try {
    const publicUrl = await waitForTryCloudflareUrl(logPath, child, options.urlTimeoutMs);
    const publicAppHealth = await waitForHealth(new URL(options.appPath, publicUrl).toString(), {
      timeoutMs: 70000,
      requestTimeoutMs: 15000,
    });
    if (!publicAppHealth.ok) {
      throw new Error(`Public tunnel app healthcheck failed: ${JSON.stringify(publicAppHealth)}`);
    }

    const agentProxyHealth = await waitForHealth(new URL(options.agentProxyPath, publicUrl).toString(), {
      method: 'OPTIONS',
      timeoutMs: 30000,
      requestTimeoutMs: 10000,
      accept: (health) => health.ok || (Number.isInteger(health.status) && health.status < 500),
    });
    const pids = uniqueNumbers([child.pid, ...(await collectDescendantPids(child.pid))]);
    let cleanup = null;

    if (options.mode === 'cleanup') {
      cleanup = await stopValidationOwnedProcessGroup(child.pid);
    }

    evidence = createLifecycleEvidence({
      mode: options.mode,
      localUrl,
      url: publicUrl,
      pids,
      logPath,
      appHealth: {
        local: localAppHealth,
        public: publicAppHealth,
      },
      agentProxyHealth,
      cleanup,
      keepAwake: options.keepAwakeProof
        ? {
            status: 'recorded',
            proof: options.keepAwakeProof,
          }
        : null,
      keepRunningHandoff: options.mode === 'keep-running'
        ? {
            owner: options.owner,
            purpose: options.purpose,
            expectedExpiry: options.expectedExpiry,
            healthStatus: options.healthStatus || (publicAppHealth.ok ? 'public app healthcheck passed' : 'public app healthcheck failed'),
          }
        : null,
      startedAt,
      endedAt: new Date().toISOString(),
    });
  } catch (error) {
    if (child.pid && isProcessAlive(child.pid)) {
      await stopValidationOwnedProcessGroup(child.pid);
    }
    throw error;
  } finally {
    logStream.end();
  }

  await writeFile(evidencePath, `${JSON.stringify(evidence, null, 2)}\n`, 'utf8');

  return {
    evidencePath,
    evidence,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runCloudflareTunnelLifecycle(parseArgs(process.argv.slice(2)))
    .then(({ evidencePath, evidence }) => {
      console.log(JSON.stringify({ evidencePath, evidence }, null, 2));
    })
    .catch((error) => {
      console.error(redactSensitiveText(error.message));
      process.exitCode = 1;
    });
}
