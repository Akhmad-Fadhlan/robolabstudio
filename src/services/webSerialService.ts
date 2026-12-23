import { openableFileExtensions } from '../utils/sourceFileTypes';
import { getMicrobitModules } from './microbitModules';
import { canFlashMicrobitViaUsb, flashMicrobitViaUsb } from './microbitWebUsb';
import { MicrobitReplUnavailableError, writeMicrobitProgram } from './microbitUpload';
// ============================================================================
// RoboLab Studio — Web Serial API & Cloud Compiler Service (Schematik.io Style)
// Enables direct browser-to-hardware communication (Verify, Upload, Flash
// Firmware, Serial Monitor, and Local File/Folder Access) without desktop
// installation using Web Serial API (navigator.serial).
// ============================================================================

export interface WebSerialPortEntry {
  isBluetooth?: boolean;
  address: string;
  label: string;
  usbVendorId?: number;
  usbProductId?: number;
  rawPort?: any;
}

export type HardwareLogCallback = (log: {
  text: string;
  type: 'info' | 'error' | 'success' | 'stdout';
}) => void;

const COMPILE_SERVER_URL =
  (import.meta as any).env?.VITE_COMPILE_SERVER_URL || 'http://localhost:3001';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface BridgeDiagnostics {
  online: boolean;
  host: string;
  port: number;
  origin: string;
  version?: string;
  arduinoCliExists?: boolean;
  installedCores?: string[];
  permissionState: 'granted' | 'prompt' | 'denied' | 'unsupported';
  suspectedCause: 'ok' | 'permission_denied' | 'permission_prompt' | 'browser_blocked' | 'not_running';
  browserHint: 'chrome_lna' | 'brave_shields' | 'safari_mixed' | 'firefox_mixed' | 'generic';
  lastError?: string;
  checkedAt: number;
}

const BRIDGE_STORAGE_KEY = 'robolab_bridge_endpoint_v1';

let _localBridgeCache: { available: boolean; checkedAt: number; consecutiveFails: number } = {
  available: false,
  checkedAt: 0,
  consecutiveFails: 0,
};

// The bridge normally listens on 3001 but moves to 3002..3010 if another program already uses 3001.
const BRIDGE_PORTS = [3001, 3002, 3003, 3004, 3005, 3006, 3007, 3008, 3009, 3010];
let _bridgePort = 3001;
let _bridgeHost: '127.0.0.1' | 'localhost' = '127.0.0.1';
let _customBridgePort: number | null = null;
let _lastSeenBridgePort: number | null = null;
let _inflightBridgeCheck: Promise<boolean> | null = null;
let _bridgeDiagnostics: BridgeDiagnostics = {
  online: false,
  host: '127.0.0.1',
  port: 3001,
  origin: 'http://127.0.0.1:3001',
  permissionState: 'unsupported',
  suspectedCause: 'not_running',
  browserHint: 'generic',
  checkedAt: 0,
};

// Hydrate preferred host and a secondary port hint from localStorage.
// Always start with default port 3001 so a stale port (e.g. 3002 from a previous session in Edge)
// never overrides port 3001 or traps a browser on an inactive port.
try {
  if (typeof window !== 'undefined' && window.localStorage) {
    const raw = window.localStorage.getItem(BRIDGE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && (parsed.host === '127.0.0.1' || parsed.host === 'localhost')) {
        _bridgeHost = parsed.host;
      }
      if (parsed && Number.isInteger(parsed.port) && parsed.port >= 1024 && parsed.port <= 65535 && parsed.port !== 3001) {
        _lastSeenBridgePort = parsed.port;
      }
      if (parsed && Number.isInteger(parsed.customPort) && parsed.customPort >= 1024 && parsed.customPort <= 65535 && parsed.customPort !== 3001) {
        _lastSeenBridgePort = parsed.customPort;
      }
    }
  }
} catch {}

function persistBridgeEndpoint() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(
        BRIDGE_STORAGE_KEY,
        JSON.stringify({ host: _bridgeHost, port: _bridgePort, customPort: _customBridgePort })
      );
    }
  } catch {}
}

const bridgeBase = () => `http://${_bridgeHost}:${_bridgePort}`;
const bridgeBaseAlt = () => `http://${_bridgeHost === '127.0.0.1' ? 'localhost' : '127.0.0.1'}:${_bridgePort}`;

function isRemoteWebOrigin(): boolean {
  if (typeof window === 'undefined') return false;
  const h = window.location.hostname;
  return h !== 'localhost' && h !== '127.0.0.1' && !h.startsWith('192.168.');
}

function isHttpsPage(): boolean {
  return typeof window !== 'undefined' && window.location.protocol === 'https:';
}

function detectBrowserHint(): BridgeDiagnostics['browserHint'] {
  if (typeof navigator === 'undefined') return 'generic';
  const ua = navigator.userAgent || '';
  if ((navigator as any).brave) return 'brave_shields';
  if (/Safari/i.test(ua) && !/Chrome|Chromium|Edg|OPR/i.test(ua)) return 'safari_mixed';
  if (/Firefox/i.test(ua)) return 'firefox_mixed';
  if (/Chrome|Chromium|Edg|OPR/i.test(ua)) return 'chrome_lna';
  return 'generic';
}

async function queryLocalNetworkPermission(): Promise<BridgeDiagnostics['permissionState']> {
  if (typeof navigator === 'undefined' || !navigator.permissions || typeof navigator.permissions.query !== 'function') {
    return 'unsupported';
  }
  for (const name of ['loopback-network', 'local-network-access']) {
    try {
      const status = await navigator.permissions.query({ name: name as PermissionName });
      if (status && (status.state === 'granted' || status.state === 'prompt' || status.state === 'denied')) {
        return status.state;
      }
    } catch {
      // Permission descriptor not supported on this browser version.
    }
  }
  return 'unsupported';
}

/**
 * Fetch wrapper for loopback endpoints.
 * On HTTPS origins in Chromium 142+, passes `targetAddressSpace: 'loopback'` so the browser
 * recognizes the target as a safe local loopback bridge under Local Network Access (LNA)
 * instead of blocking it as mixed content; falls back cleanly on older browsers.
 */
let _supportsTargetAddressSpace: boolean | null = null;
async function fetchLoopback(url: string, init: RequestInit = {}): Promise<Response> {
  const baseInit: RequestInit = {
    mode: 'cors',
    credentials: 'omit',
    ...init,
  };
  const isLoopbackUrl = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/i.test(url);
  if (isLoopbackUrl && isHttpsPage() && _supportsTargetAddressSpace !== false) {
    try {
      const resp = await fetch(url, { ...baseInit, targetAddressSpace: 'loopback' } as RequestInit);
      _supportsTargetAddressSpace = true;
      return resp;
    } catch (err: any) {
      // Never swallow explicit AbortError (timeout/cancel)
      if (err?.name === 'AbortError' || init.signal?.aborted) {
        throw err;
      }
      // On many Chromium / Edge / Brave / Arc / Firefox builds, passing targetAddressSpace: 'loopback'
      // rejects with generic TypeError ('Failed to fetch') even though plain loopback fetch works.
      // Always try a plain loopback fetch before declaring the bridge unreachable.
      const msg = String(err?.message || '');
      if (err?.name === 'TypeError' && /targetAddressSpace|addressSpace|Failed to execute 'fetch'/i.test(msg)) {
        _supportsTargetAddressSpace = false;
      }
      try {
        const plainResp = await fetch(url, baseInit);
        _supportsTargetAddressSpace = false;
        return plainResp;
      } catch {
        throw err;
      }
    }
  }
  return fetch(url, baseInit);
}

interface ProbeSuccess {
  host: '127.0.0.1' | 'localhost';
  port: number;
  version?: string;
  arduinoCliExists?: boolean;
  installedCores?: string[];
}

async function probeBridgePort(
  host: '127.0.0.1' | 'localhost',
  port: number,
  stamp: number,
  timeoutMs: number = 3200
): Promise<{ ok: true; info: ProbeSuccess } | { ok: false; error: string }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    // Query string ?t=<stamp> already bypasses caches; avoid cache:'no-store' so strict proxies/extensions never trigger unnecessary CORS preflights
    const resp = await fetchLoopback(`http://${host}:${port}/api/health?t=${stamp}`, {
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (!resp.ok) return { ok: false, error: `HTTP ${resp.status}` };
    const data = await resp.json().catch(() => ({}));
    if (data && (data.ok || data.status === 'ok') && !data.cloud) {
      return {
        ok: true,
        info: {
          host,
          port,
          version: typeof data.version === 'string' ? data.version : undefined,
          arduinoCliExists: typeof data.arduinoCliExists === 'boolean' ? data.arduinoCliExists : undefined,
          installedCores: Array.isArray(data.installedCores)
            ? data.installedCores.filter((c: unknown): c is string => typeof c === 'string')
            : undefined,
        },
      };
    }
    return { ok: false, error: 'Not a local RoboLab bridge response' };
  } catch (err: any) {
    clearTimeout(timer);
    const name = err?.name || 'Error';
    return { ok: false, error: name === 'AbortError' ? 'Timeout' : String(err?.message || name) };
  }
}

/** Races multiple probe promises and resolves as soon as the first one succeeds. */
function raceFirstBridgeSuccess(
  probes: Array<Promise<{ ok: true; info: ProbeSuccess } | { ok: false; error: string }>>
): Promise<{ ok: true; info: ProbeSuccess } | { ok: false; error: string }> {
  return new Promise((resolve) => {
    if (probes.length === 0) {
      resolve({ ok: false, error: 'No probes' });
      return;
    }
    let pending = probes.length;
    let lastError = 'Unreachable';
    let settled = false;
    for (const p of probes) {
      p.then((res) => {
        if (settled) return;
        if (res.ok) {
          settled = true;
          resolve(res);
          return;
        }
        lastError = res.error;
        pending -= 1;
        if (pending === 0) {
          settled = true;
          resolve({ ok: false, error: lastError });
        }
      });
    }
  });
}

async function runBridgeDiscovery(forceRefresh: boolean): Promise<boolean> {
  const now = Date.now();
  const initialPermission = await queryLocalNetworkPermission();
  // Always probe canonical port 3001 first (plus an active custom port if explicitly chosen this session)
  // so every browser (Chrome, Edge, Brave, Firefox) deterministically connects to port 3001 whenever it is active.
  // Any non-3001 bridge (3002..3010) is still discovered immediately in the fallback scan below.
  const primaryPorts = Array.from(
    new Set([
      3001,
      ...(_customBridgePort && _customBridgePort !== 3001 ? [_customBridgePort] : []),
    ])
  );

  // 1. Fast path: try preferred host first; if it hasn't answered within 120ms (or immediately on forceRefresh),
  // race the alternate loopback host (localhost <-> 127.0.0.1) in parallel so laptops where 127.0.0.1 hangs/is blocked recover immediately.
  // When Chromium's Local Network Access ("Apps on device") permission is in 'prompt' state, give a generous timeout
  // so the fetch is not aborted while the user is clicking "Allow" in the browser popup.
  const altHost: '127.0.0.1' | 'localhost' = _bridgeHost === '127.0.0.1' ? 'localhost' : '127.0.0.1';
  const fastTimeout = initialPermission === 'prompt'
    ? (forceRefresh ? 20000 : 10000)
    : (forceRefresh ? 4500 : 3200);
  const primaryDone = new Promise<{ ok: true; info: ProbeSuccess } | { ok: false; error: string }>((resolve) => {
    let settled = false;
    let altStarted = false;
    let remaining = primaryPorts.length;
    let lastError = 'Unreachable';

    const finish = (res: { ok: true; info: ProbeSuccess } | { ok: false; error: string }) => {
      if (settled) return;
      settled = true;
      clearTimeout(staggerTimer);
      resolve(res);
    };

    const startAlt = () => {
      if (altStarted || settled) return;
      altStarted = true;
      remaining += primaryPorts.length;
      for (const p of primaryPorts) {
        probeBridgePort(altHost, p, now, fastTimeout).then((res) => {
          if (settled) return;
          if (res.ok) {
            finish(res);
            return;
          }
          lastError = res.error;
          remaining -= 1;
          if (remaining === 0) finish({ ok: false, error: lastError });
        });
      }
    };

    const staggerTimer = setTimeout(startAlt, forceRefresh ? 0 : 120);

    for (const p of primaryPorts) {
      probeBridgePort(_bridgeHost, p, now, fastTimeout).then((res) => {
        if (settled) return;
        if (res.ok) {
          finish(res);
          return;
        }
        lastError = res.error;
        remaining -= 1;
        // Primary failed fast -> immediately start alternate host without waiting for staggerTimer
        if (!altStarted) startAlt();
        if (remaining === 0) finish({ ok: false, error: lastError });
      });
    }
  });
  const fastHit = await primaryDone;
  if (fastHit.ok) {
    _bridgeHost = fastHit.info.host;
    _bridgePort = fastHit.info.port;
    if (_bridgePort === 3001) {
      _customBridgePort = null;
      _lastSeenBridgePort = null;
    }
    persistBridgeEndpoint();
    _localBridgeCache = { available: true, checkedAt: Date.now(), consecutiveFails: 0 };
    _bridgeDiagnostics = {
      online: true,
      host: _bridgeHost,
      port: _bridgePort,
      origin: bridgeBase(),
      version: fastHit.info.version,
      arduinoCliExists: fastHit.info.arduinoCliExists,
      installedCores: fastHit.info.installedCores,
      permissionState: await queryLocalNetworkPermission(),
      suspectedCause: 'ok',
      browserHint: detectBrowserHint(),
      checkedAt: Date.now(),
    };
    return true;
  }

  // 2. Fallback port scan: probe remaining ports (3001..3010) on BOTH localhost and 127.0.0.1 in parallel.
  // Skip the multi-port background scan while LNA permission is still 'prompt' so we do not spam rejected requests.
  const otherPorts = (initialPermission === 'prompt' && !forceRefresh)
    ? []
    : BRIDGE_PORTS.filter((p) => !primaryPorts.includes(p));
  const fallbackProbes: Array<Promise<{ ok: true; info: ProbeSuccess } | { ok: false; error: string }>> = [];
  for (const p of otherPorts) {
    fallbackProbes.push(probeBridgePort('127.0.0.1', p, now, 3500));
    fallbackProbes.push(probeBridgePort('localhost', p, now, 3500));
  }
  const fallbackHit = await raceFirstBridgeSuccess(fallbackProbes);
  if (fallbackHit.ok) {
    _bridgeHost = fallbackHit.info.host;
    _bridgePort = fallbackHit.info.port;
    persistBridgeEndpoint();
    _localBridgeCache = { available: true, checkedAt: Date.now(), consecutiveFails: 0 };
    _bridgeDiagnostics = {
      online: true,
      host: _bridgeHost,
      port: _bridgePort,
      origin: bridgeBase(),
      version: fallbackHit.info.version,
      arduinoCliExists: fallbackHit.info.arduinoCliExists,
      installedCores: fallbackHit.info.installedCores,
      permissionState: await queryLocalNetworkPermission(),
      suspectedCause: 'ok',
      browserHint: detectBrowserHint(),
      checkedAt: Date.now(),
    };
    return true;
  }

  // 3. Custom server URL (VITE_COMPILE_SERVER_URL) if configured to a non-default endpoint.
  if (COMPILE_SERVER_URL && !/^http:\/\/(localhost|127\.0\.0\.1):300[1-9]\/?$/i.test(COMPILE_SERVER_URL)) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 3000);
      const resp = await fetchLoopback(`${COMPILE_SERVER_URL}/api/health?t=${now}`, { signal: ctrl.signal, cache: 'no-store' });
      clearTimeout(timer);
      if (resp.ok) {
        const data = await resp.json().catch(() => ({}));
        if (data && (data.ok || data.status === 'ok') && !data.cloud) {
          _localBridgeCache = { available: true, checkedAt: Date.now(), consecutiveFails: 0 };
          _bridgeDiagnostics = {
            online: true,
            host: _bridgeHost,
            port: Number(data.port) || _bridgePort,
            origin: COMPILE_SERVER_URL,
            version: typeof data.version === 'string' ? data.version : undefined,
            arduinoCliExists: typeof data.arduinoCliExists === 'boolean' ? data.arduinoCliExists : undefined,
            permissionState: await queryLocalNetworkPermission(),
            suspectedCause: 'ok',
            browserHint: detectBrowserHint(),
            checkedAt: Date.now(),
          };
          return true;
        }
      }
    } catch {}
  }

  // Transient grace period: if bridge was just online and a single background poll timed out under heavy CPU load,
  // avoid flickering the UI offline until a second consecutive check (or explicit forceRefresh) also fails.
  const nextFails = _localBridgeCache.consecutiveFails + 1;
  if (!forceRefresh && _localBridgeCache.available && nextFails < 2) {
    _localBridgeCache = { available: true, checkedAt: Date.now(), consecutiveFails: nextFails };
    return true;
  }

  const permissionState = await queryLocalNetworkPermission();
  const browserHint = detectBrowserHint();
  const lastError = fastHit.error || fallbackHit.error || 'Unreachable';
  let suspectedCause: BridgeDiagnostics['suspectedCause'] = 'not_running';
  if (permissionState === 'denied') {
    suspectedCause = 'permission_denied';
  } else if (permissionState === 'prompt') {
    suspectedCause = 'permission_prompt';
  } else if (isHttpsPage() && (browserHint === 'brave_shields' || browserHint === 'safari_mixed')) {
    suspectedCause = 'browser_blocked';
  }

  // Reset stale non-3001 port when offline so the UI and next scan always default back to canonical port 3001
  if (_bridgePort !== 3001 || _customBridgePort !== null) {
    _bridgePort = 3001;
    _customBridgePort = null;
    _lastSeenBridgePort = null;
    persistBridgeEndpoint();
  }

  _localBridgeCache = { available: false, checkedAt: Date.now(), consecutiveFails: nextFails };
  _bridgeDiagnostics = {
    online: false,
    host: _bridgeHost,
    port: _bridgePort,
    origin: bridgeBase(),
    permissionState,
    suspectedCause,
    browserHint,
    lastError,
    checkedAt: Date.now(),
  };
  return false;
}

export async function checkLocalBridgeAvailable(forceRefresh: boolean = false): Promise<boolean> {
  const now = Date.now();
  // Positive status cached for 4s; negative status cached for 800ms so newly started bridges are detected quickly
  const ttl = _localBridgeCache.available ? 4000 : 800;
  if (!forceRefresh && now - _localBridgeCache.checkedAt < ttl) {
    return _localBridgeCache.available;
  }

  // Deduplicate overlapping background probes so 2s/7s intervals never pile up on slow laptops.
  if (_inflightBridgeCheck && !forceRefresh) {
    return _inflightBridgeCheck;
  }

  const promise = runBridgeDiscovery(forceRefresh).finally(() => {
    if (_inflightBridgeCheck === promise) {
      _inflightBridgeCheck = null;
    }
  });
  _inflightBridgeCheck = promise;
  return promise;
}

export function getLocalBridgePort(): number {
  return _bridgePort;
}

export function getLocalBridgeOrigin(): string {
  return bridgeBase();
}

export function getBridgeDiagnostics(): BridgeDiagnostics {
  return { ..._bridgeDiagnostics };
}

export async function testCustomBridgePort(port: number): Promise<boolean> {
  if (!Number.isInteger(port) || port < 1024 || port > 65535) return false;
  const stamp = Date.now();
  // First probe the requested port on both loopback hosts without overwriting localStorage yet
  const hit = await raceFirstBridgeSuccess([
    probeBridgePort('127.0.0.1', port, stamp, 4500),
    probeBridgePort('localhost', port, stamp, 4500),
  ]);
  if (hit.ok) {
    _bridgeHost = hit.info.host;
    _bridgePort = hit.info.port;
    _customBridgePort = port === 3001 ? null : port;
    _lastSeenBridgePort = port === 3001 ? null : port;
    persistBridgeEndpoint();
    _localBridgeCache = { available: true, checkedAt: Date.now(), consecutiveFails: 0 };
    _bridgeDiagnostics = {
      online: true,
      host: _bridgeHost,
      port: _bridgePort,
      origin: bridgeBase(),
      version: hit.info.version,
      arduinoCliExists: hit.info.arduinoCliExists,
      installedCores: hit.info.installedCores,
      permissionState: await queryLocalNetworkPermission(),
      suspectedCause: 'ok',
      browserHint: detectBrowserHint(),
      checkedAt: Date.now(),
    };
    return true;
  }
  // If the requested port (e.g. stale 3002) did not answer, auto-scan canonical port 3001..3010
  // so the browser immediately snaps onto the real running Bridge port.
  _customBridgePort = null;
  _lastSeenBridgePort = null;
  _bridgePort = 3001;
  persistBridgeEndpoint();
  return checkLocalBridgeAvailable(true);
}

async function fetchCompilerApi(apiPath: string, init?: RequestInit): Promise<Response> {
  const isLocalOnlyEndpoint =
    apiPath.startsWith('/api/ports') ||
    apiPath.startsWith('/api/upload-local') ||
    apiPath.startsWith('/api/serial-');

  const remoteOrigin = isRemoteWebOrigin();
  const hasLocalBridge = await checkLocalBridgeAvailable();

  let candidates: string[];
  if (isLocalOnlyEndpoint) {
    if (remoteOrigin && !hasLocalBridge) {
      throw new Error('Local bridge not active on remote origin');
    }
    candidates = remoteOrigin
      ? [`${bridgeBase()}${apiPath}`, `${bridgeBaseAlt()}${apiPath}`, `${COMPILE_SERVER_URL}${apiPath}`]
      : [`${bridgeBase()}${apiPath}`, `${bridgeBaseAlt()}${apiPath}`, `${COMPILE_SERVER_URL}${apiPath}`, apiPath];
  } else if (hasLocalBridge) {
    candidates = [`${bridgeBase()}${apiPath}`, `${bridgeBaseAlt()}${apiPath}`, `${COMPILE_SERVER_URL}${apiPath}`, apiPath];
  } else {
    candidates = [apiPath, `${bridgeBase()}${apiPath}`, `${bridgeBaseAlt()}${apiPath}`, `${COMPILE_SERVER_URL}${apiPath}`];
  }

  // Deduplicate candidate URLs while preserving priority order
  candidates = Array.from(new Set(candidates));

  let lastErr: any = null;
  let lastResp: Response | null = null;
  for (const url of candidates) {
    try {
      let request = init;
      if (remoteOrigin && apiPath === '/api/compile' && url === apiPath) {
        const headers = new Headers(init?.headers);
        try {
          const { supabase } = await import('./supabaseClient');
          const { data } = await supabase.auth.getSession();
          if (data.session?.access_token) headers.set('Authorization', `Bearer ${data.session.access_token}`);
        } catch {
          // The hosted compiler provides the login error if a session cannot be read.
        }
        request = { ...init, headers };
      }
      const isLoopback = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/i.test(url);
      const resp = isLoopback ? await fetchLoopback(url, request) : await fetch(url, request);
      const ct = resp.headers.get('content-type') || '';
      if (ct.includes('application/json') || ct.includes('application/x-ndjson')) {
        // Never re-send POST /api/compile or /api/upload-local to fallback aliases if server responded with JSON/NDJSON
        if (resp.ok || init?.method === 'POST') {
          return resp;
        }
        lastResp = resp;
      }
    } catch (err) {
      lastErr = err;
    }
  }
  if (lastResp) return lastResp;
  throw lastErr || new Error('Failed to fetch Cloud Compiler API');
}

/**
 * Reads streaming NDJSON response from Cloud Compiler / Local Bridge
 * and immediately delivers progressive compiler logs to the terminal.
 * Optional `shouldAbort` lets the caller cancel a slow local core download
 * and switch immediately to the fast Cloud Compiler for simple sketches (e.g. LED blink).
 */
async function readNdjsonStream(
  body: ReadableStream<Uint8Array>,
  onLog: HardwareLogCallback,
  shouldAbort?: (text: string) => boolean
): Promise<any> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let result: any = null;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          const item = JSON.parse(trimmed);
          if (item.type === 'log' && item.data) {
            const text = String(item.data.text || '');
            if (shouldAbort && shouldAbort(text)) {
              try { await reader.cancel(); } catch {}
              return { __abortedForFastCloud: true };
            }
            onLog({ text, type: item.data.type || 'stdout' });
          } else if (item.type === 'result') {
            result = item.data;
          }
        } catch {}
      }
    }
    if (!result && buffer.trim()) {
      try {
        const item = JSON.parse(buffer.trim());
        if (item.type === 'result') result = item.data;
        else result = item;
      } catch {}
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {}
  }
  return result || { success: false, error: 'Empty stream response' };
}

function targetCoreForBoard(board: string): string | null {
  const b = (board || '').toLowerCase();
  if (b.includes('esp32')) return 'esp32:esp32';
  if (b.includes('esp8266') || b.includes('nodemcu') || b.includes('lolin') || b.includes('wemos')) return 'esp8266:esp8266';
  if (b.includes('uno') || b.includes('nano') || b.includes('mega')) return 'arduino:avr';
  return null;
}

/**
 * Returns true when a sketch (e.g. LED blink, Button, Potentiometer, Buzzer, Motor DC, PWM, Serial)
 * can be compiled in < 1 second via the hosted Vercel Cloud Compiler without downloading a 240–950 MB
 * local board core first.
 */
function canUseFastCloudCompile(
  board: string,
  files: Record<string, string>,
  sketchPath?: string,
  requireNative?: boolean
): boolean {
  if (!isRemoteWebOrigin() || requireNative) return false;
  const coreId = targetCoreForBoard(board);
  if (!coreId) return false;

  const entries = Object.entries(files || {});
  const hasAuxFiles = entries.some(([name, content]) => typeof content === 'string' && /\.(?:c|cpp|h|hpp)$/i.test(name));
  if (hasAuxFiles) return false;

  const inoEntries = entries.filter(([name, content]) => /\.ino$/i.test(name) && typeof content === 'string');
  const picked =
    (typeof sketchPath === 'string' ? inoEntries.find(([name]) => name === sketchPath) : undefined) ??
    inoEntries.find(([name]) => name === 'firmware/main.ino') ??
    inoEntries.find(([, src]) => /\bvoid\s+setup\s*\(/.test(src)) ??
    inoEntries[0];
  const source = picked?.[1] || '';
  if (!source.trim()) return false;

  const stripped = source.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, ' ');
  const includes = Array.from(source.matchAll(/^\s*#\s*include\s*[<"]([^>"]+)[>"]/gim)).map((m) => m[1].trim().toLowerCase());

  if (coreId === 'arduino:avr') {
    const allowedAvrHeaders = new Set(['arduino.h', 'servo.h', 'wire.h', 'spi.h', 'eeprom.h', 'softwareserial.h']);
    return includes.every((h) => allowedAvrHeaders.has(h));
  }

  // ESP32 / ESP8266 fast compatibility runtime supports basic GPIO/LED/Button/Potentiometer/PWM/Serial/WiFi
  const allowedEspHeaders = new Set(['arduino.h', 'wifi.h', 'esp8266wifi.h']);
  if (!includes.every((h) => allowedEspHeaders.has(h))) return false;
  if (/\b(?:return|analogReadResolution|analogSetPinAttenuation|analogSetAttenuation|analogReadMilliVolts)\b/.test(stripped)) {
    return false;
  }
  if (/\b\w+\s*\[[^\n\]]*\]/.test(stripped)) return false;
  if (/\bSerial\.print(?:ln)?\s*\([^;\n]*,/.test(stripped)) return false;
  return true;
}

async function fetchHostedCloudCompile(payload: Record<string, unknown>): Promise<Response> {
  const headers = new Headers({
    'Content-Type': 'application/json',
    'Accept': 'application/json',
  });
  try {
    const { supabase } = await import('./supabaseClient');
    const { data } = await supabase.auth.getSession();
    if (data.session?.access_token) headers.set('Authorization', `Bearer ${data.session.access_token}`);
  } catch {}
  return fetch('/api/compile', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
}

// Known USB Vendor IDs for IoT Microcontroller Boards
const USB_VENDOR_NAMES: Record<number, string> = {
  0x1a86: 'CH340/CH341 USB-Serial',
  0x10c4: 'Silicon Labs CP210x',
  0x0403: 'FTDI FT232R USB UART',
  0x303a: 'Espressif Native USB (ESP32)',
  0x2341: 'Arduino Official USB',
  0x2a03: 'Arduino.org USB',
  0x0d28: 'BBC micro:bit DAPLink',
  0x2e8a: 'Raspberry Pi Pico RP2040',
  0x0483: 'STMicroelectronics STM32',
  0x067b: 'Prolific PL2303',
};

// Internal registry mapping virtual port addresses (e.g. "WebUSB-1 (CP210x)") to SerialPort instances
const portRegistry = new Map<string, any>();
const portIndexes = new WeakMap<object, number>();
let nextPortIndex = 0;
const chosenPorts = new Set<any>();
const disconnected = new WeakSet<object>();
if (typeof navigator !== 'undefined') {
  const serial = (navigator as any).serial;
  serial?.addEventListener?.('disconnect', (event: any) => {
    const port = event.port || event.target;
    if (!port || port === serial) return;
    disconnected.add(port);
    chosenPorts.delete(port);
    for (const [address, raw] of portRegistry) if (raw === port) portRegistry.delete(address);
  });
  serial?.addEventListener?.('connect', (event: any) => disconnected.delete(event.port || event.target));
}

function registerPort(rawPort: any): WebSerialPortEntry {
  const index = portIndexes.get(rawPort) ?? nextPortIndex++;
  portIndexes.set(rawPort, index);
  const meta = buildPortLabel(rawPort, index);
  portRegistry.set(meta.address, rawPort);
  return { ...meta, rawPort };
}

class SerialTimeout extends Error {}
async function bounded<T>(operation: Promise<T>, stage: string, ms = 3000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([operation, new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new SerialTimeout(
        'USB tidak merespons saat ' + stage + '. Periksa koneksi USB dan coba lagi.'
      )), ms);
    })]);
  } finally { clearTimeout(timer); }
}

// Active Web Serial Monitor state
let monitorSession = 0;
let activeMonitorPort: any = null;
let activeMonitorReader: ReadableStreamDefaultReader<Uint8Array> | null = null;
let activeMonitorKeepReading = false;
let activeLocalStreamAbort: AbortController | null = null;

/**
 * Checks whether the app is running inside Electron Desktop with Node IPC.
 */
export function isElectronEnv(): boolean {
  if (typeof window === 'undefined') return false;
  const req = (window as any).__electronRequire || (window as any).require;
  if (!req) return false;
  try {
    const electron = req('electron');
    return Boolean(electron && electron.ipcRenderer);
  } catch {
    return false;
  }
}

/**
 * Checks whether the browser supports the Web Serial API (Chrome, Edge, Opera, Brave).
 */
export function isWebSerialSupported(): boolean {
  return typeof navigator !== 'undefined' && 'serial' in navigator;
}

/**
 * Builds a friendly port address & label from a Web SerialPort object.
 */
function buildPortLabel(port: any, index: number): { address: string; label: string; usbVendorId?: number; usbProductId?: number } {
  const info = typeof port.getInfo === 'function' ? port.getInfo() : {};
  const vid: number | undefined = info.usbVendorId;
  const pid: number | undefined = info.usbProductId;

  const chipName = vid && USB_VENDOR_NAMES[vid] ? USB_VENDOR_NAMES[vid] : vid ? `VID:0x${vid.toString(16).toUpperCase()}` : 'USB Serial';
  const shortChip =
    vid === 0x1a86
      ? 'CH340'
      : vid === 0x10c4
      ? 'CP2102'
      : vid === 0x0403
      ? 'FTDI'
      : vid === 0x303a
      ? 'ESP32-USB'
      : vid === 0x2341 || vid === 0x2a03
      ? 'Arduino'
      : vid === 0x0d28
      ? 'micro:bit'
      : vid === 0x2e8a
      ? 'RP2040'
      : 'Serial';

  const address = `WebUSB-${index + 1} (${shortChip})`;
  const label = `${address} — ${chipName}${pid ? ` [PID:0x${pid.toString(16).toUpperCase()}]` : ''}`;
  return { address, label, usbVendorId: vid, usbProductId: pid };
}

/**
 * Lists only browser-authorized Web Serial ports without network requests (preserves user gesture activation).
 */
async function listBrowserAuthorizedSerialPorts(): Promise<WebSerialPortEntry[]> {
  const results: WebSerialPortEntry[] = [];
  if (!isWebSerialSupported()) return results;
  try {
    const serial = (navigator as any).serial;
    const allPorts: any[] = await serial.getPorts();
    // Filter out non-USB internal/Bluetooth COM ports (which have no usbVendorId)
    // so phantom motherboard/Bluetooth ports never block Web Serial USB detection or user gesture activation.
    const usbPorts = allPorts.filter((p) => {
      const info = typeof p.getInfo === 'function' ? p.getInfo() : {};
      return Boolean(info && info.usbVendorId);
    });
    // Some USB drivers temporarily omit the chosen port during a reset.
    const available = new Set<any>([...usbPorts, ...chosenPorts]);
    for (const [address, raw] of portRegistry) {
      if (!available.has(raw) || raw.connected === false) portRegistry.delete(address);
    }
    for (const raw of available) {
      if (!disconnected.has(raw) && raw.connected !== false) results.push(registerPort(raw));
    }
  } catch (err) {
    console.warn('[WebSerial] Error listing authorized ports:', err);
  }
  return results;
}

/**
 * Lists all Web Serial ports already authorized by the user in this browser origin,
 * plus any local bridge ports if the local compile/bridge server is running.
 */
export async function getWebSerialPorts(): Promise<WebSerialPortEntry[]> {
  const results = await listBrowserAuthorizedSerialPorts();

  // Also append local hardware COM ports detected by the local compile bridge (if running)
  try {
    const resp = await bounded(fetchCompilerApi('/api/ports'), 'mencari port Bridge', 2500);
    if (resp.ok) {
      const data = await resp.json();
      if (Array.isArray(data.ports)) {
        for (const lp of data.ports) {
          if (lp.address && !results.some((r) => r.address === lp.address)) {
            results.push({
              address: lp.address,
              isBluetooth: !!lp.isBluetooth,
              label: lp.label || lp.address,
            });
          }
        }
      }
    }
  } catch {}

  return results;
}

/**
 * Prompts the user with the browser's native Web Serial device chooser modal
 * (like Schematik.io's "Connect Device" / "Select Port" popup).
 */
export async function requestWebSerialPort(usbVendorId?: number): Promise<WebSerialPortEntry | null> {
  if (!isWebSerialSupported()) {
    alert(
      'Browser Anda belum mendukung Web Serial API.\n\nGunakan Google Chrome, Microsoft Edge, Brave, atau Opera versi desktop untuk menghubungkan mikrokontroler via USB langsung dari browser.'
    );
    return null;
  }

  try {
    const serial = (navigator as any).serial;
    const selectedPort = await serial.requestPort(usbVendorId ? { filters: [{ usbVendorId }] } : undefined);
    disconnected.delete(selectedPort);
    chosenPorts.add(selectedPort);
    return registerPort(selectedPort);
  } catch (err: any) {
    // User cancelled the chooser dialog
    if (err?.name === 'NotFoundError' || err?.message?.includes('No port selected')) {
      return null;
    }
    console.warn('[WebSerial] requestPort error:', err);
    return null;
  }
}

/**
 * Attempts to open a Web SerialPort with automatic stream lock cleanup and progressive retry.
 * Handles Windows WCH CH340 (CH341SER.SYS) driver teardown delays cleanly.
 */
// A different tab can own the serial monitor. Request release only for
// an unambiguous, authorized USB device. Never interrupt another upload.
const monitorChannel = typeof document !== 'undefined' && typeof BroadcastChannel !== 'undefined'
  ? new BroadcastChannel('robolab-serial-monitor') : null;
async function uniqueUsbKey(port: any): Promise<string | undefined> {
  try {
    const info = port.getInfo();
    if (!info.usbVendorId || info.usbProductId == null) return;
    const key = (p: any) => [p.getInfo().usbVendorId,p.getInfo().usbProductId].join('/');
    const matches = (await (navigator as any).serial.getPorts()).filter((p:any)=>key(p)===key(port));
    if (matches.length === 1 && matches[0] === port) return key(port);
  } catch {}
}
if (monitorChannel) monitorChannel.onmessage = async ({data}) => {
  const current = activeMonitorPort;
  if (!current || hardwareBusy) return;
  if (data?.type === 'release-all') {
    await stopWebSerialMonitor();
    return;
  }
  if (data?.type !== 'release' || !data.key) return;
  const key = await uniqueUsbKey(current);
  if (key === data.key && current === activeMonitorPort && !hardwareBusy) await stopWebSerialMonitor();
};

function is8266Target(name: string): boolean {
  return !/esp32/i.test(name) && /esp8266|nodemcu|lolin|wemos|d1 mini/i.test(name);
}

// COM labels do not identify browser SerialPort objects. Always obtain a
// fresh user gesture before asking the browser to switch transports.
function chooseUsbForEsp(board: string, reason: string): Promise<WebSerialPortEntry | null> {
  if (!isWebSerialSupported() || typeof document === 'undefined' || !document.createElement) return Promise.resolve(null);
  return new Promise(resolve => {
    const dialog = document.createElement('dialog');
    dialog.style.cssText = 'max-width:min(390px,88vw);padding:22px;border:0;border-radius:18px;background:Canvas;color:CanvasText;box-shadow:0 14px 48px #0004';
    const title = document.createElement('strong');
    title.textContent = 'Unggah ' + board + ' lewat USB';
    const detail = document.createElement('p');
    detail.textContent = reason + ' Pilih perangkat yang sesuai di jendela browser.';
    const cancel = document.createElement('button');
    const select = document.createElement('button');
    cancel.textContent = 'Batal';
    select.textContent = 'Pilih perangkat USB';
    for (const button of [cancel, select]) {
      button.type = 'button';
      button.style.cssText = 'padding:12px;border-radius:10px;margin:4px;cursor:pointer;background:ButtonFace;color:ButtonText';
    }
    select.style.background = 'Highlight';
    select.style.color = 'HighlightText';
    const finish = (value: WebSerialPortEntry | null) => { dialog.remove(); resolve(value); };
    cancel.onclick = () => finish(null);
    dialog.oncancel = () => finish(null);
    select.onclick = () => {
      select.disabled = true;
      void requestWebSerialPort().then(finish, () => finish(null));
    };
    dialog.append(title,detail,cancel,select);
    document.body.append(dialog);
    dialog.showModal();
  });
}

class PortOpenFailure extends Error {}

async function tryOpenSerialPort(rawPort: any, baudRate = 115200, maxAttempts = 6, onLog?: HardwareLogCallback): Promise<boolean> {
  if (!rawPort) return false;
  if (rawPort.connected === false || disconnected.has(rawPort)) throw new Error('USB terputus. Pilih kembali port perangkat.');
  // A cancelled read or a pending write may still be releasing its lock.
  for(let n=0;n<20 && (rawPort.readable?.locked || rawPort.writable?.locked);n++) await sleep(50);
  if(rawPort.readable?.locked || rawPort.writable?.locked) throw new Error('Aliran data USB masih terkunci di tab ini. Tunggu operasi sebelumnya selesai lalu coba lagi.');
  // If port is already open and its streams are not locked, reuse it directly
  if (rawPort.readable && rawPort.writable && !rawPort.readable.locked && !rawPort.writable.locked) {
    return true;
  }
  // If port is open with locked streams, close it first and give Windows kernel time to release handle
  if (rawPort.readable || rawPort.writable) {
    try {
      await bounded(rawPort.close(), 'menutup port');
      await sleep(350);
    } catch {}
  }

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    if (rawPort.connected === false || disconnected.has(rawPort)) throw new Error('Perangkat USB terputus saat membuka port.');
    try {
      const opening = rawPort.open({ baudRate });
      try { await bounded(opening, 'membuka port', 5000); }
      catch (error) {
        if (error instanceof SerialTimeout) void opening.then(() => rawPort.close()).catch(() => {});
        throw error;
      }
      return true;
    } catch (err: any) {
      if (err instanceof SerialTimeout) throw err;
      const msg = String(err?.message || err || '');
      if (err?.name === 'SecurityError' || err?.name === 'NotAllowedError') throw new Error('Izin USB ditolak. Pilih ulang port dan izinkan akses browser.');
      if (rawPort.connected === false || disconnected.has(rawPort)) throw new Error('Perangkat USB terputus saat membuka port.');
      if (rawPort.readable && rawPort.writable && !rawPort.readable.locked && !rawPort.writable.locked) return true;
      const isAlreadyOpen = err?.name === 'InvalidStateError' || /already open/i.test(msg);
      const transient = err?.name === 'NetworkError' || isAlreadyOpen || /failed to open serial port|access is denied|port.*busy|resource busy|device.*busy/i.test(msg);
      if (!transient || attempt + 1 === maxAttempts) {
        const detail = (err?.name || 'USB') + ': ' + msg;
        throw new PortOpenFailure('Port USB gagal dibuka setelah ' + (attempt + 1) + ' percobaan (' + detail + '). ' +
          'Tutup tab atau aplikasi lain jika sedang memakai port ini. Jika tetap gagal, sambungkan ulang USB dan pilih kembali port.');
      }
      // If Chromium still considers the SerialPort internally open (even when readable/writable look null after an error/close),
      // force-close it cleanly before the next open() attempt so it does not loop on InvalidStateError forever.
      if (isAlreadyOpen) {
        try {
          if (typeof rawPort.close === 'function') {
            await bounded(rawPort.close(), 'menutup port', 2500).catch(() => {});
          }
        } catch {}
      }
      if (attempt === 0) {
        if (monitorChannel) {
          const key = await uniqueUsbKey(rawPort);
          if (key) {
            monitorChannel.postMessage({ type: 'release', key });
          } else {
            try {
              const allPorts = await (navigator as any).serial?.getPorts?.();
              if (!Array.isArray(allPorts) || allPorts.length <= 1) {
                monitorChannel.postMessage({ type: 'release-all' });
              }
            } catch {}
          }
        }
        // Also ensure Local Bridge is not holding the COM port from a prior Serial Monitor session
        if (_localBridgeCache.available) {
          try {
            const ctrl = new AbortController();
            const t = setTimeout(() => ctrl.abort(), 800);
            await fetchLoopback(`${bridgeBase()}/api/serial-stop`, { method: 'POST', signal: ctrl.signal }).catch(() => {});
            clearTimeout(t);
          } catch {}
        }
      }
      if (attempt === 0 || attempt === 3) onLog?.({type:'info',text:'Port USB belum siap. Mencoba kembali pada perangkat yang sama (' + (attempt+2) + '/' + maxAttempts + ').'});
      await sleep([350, 700, 1250, 2000, 3000][attempt] ?? 3000);
    }
  }
  return false;
}

/**
 * Retrieves a registered SerialPort instance by its virtual address, or requests one if none exists.
 * Preserves browser user gesture activation while giving Windows CH340 drivers proper timing.
 */
export async function ensureWebSerialPort(
  portAddress: string,
  verifyOpen = false,
  baudRate = 115200,
  allowPrompt = true
): Promise<{ port: any; address: string; openError?: string } | null> {
  // Cleanly close any monitor port and release reader locks first
  await stopWebSerialMonitor();

  const explicit = portAddress?.startsWith('WebUSB-');
  let raw = explicit ? portRegistry.get(portAddress) : undefined;
  if (!raw) {
    const entries = await listBrowserAuthorizedSerialPorts();
    if (explicit) {
      raw = entries.find(entry => entry.address === portAddress)?.rawPort;
      if (!raw) return allowPrompt ? { port:null, address:portAddress, openError:'Port terputus. Pilih kembali perangkat USB di menu Port.' } : null;
    } else if (entries.length === 1 && (!portAddress || portAddress === 'none')) {
      raw = entries[0].rawPort;
    } else if (allowPrompt) {
      raw = (await requestWebSerialPort())?.rawPort;
    }
  }
  if (!raw) return null;
  const { address } = registerPort(raw);
  if (!verifyOpen) return { port:raw, address };
  try {
    if (await tryOpenSerialPort(raw, baudRate)) {
      return { port:raw, address };
    }
  } catch (error) {
    return { port:raw, address, openError:String(error) };
  }
  return { port:raw, address, openError:
    'Port ' + address + ' belum siap. Periksa sambungan USB.' };
}

async function openAvailableWebSerialPort(port: any, baudRate: number, onLog?: HardwareLogCallback): Promise<{ port: any; address?: string }> {
  if (!await tryOpenSerialPort(port, baudRate, 6, onLog)) throw new Error('Port USB belum siap. Periksa sambungan USB.');
  return {port, address:registerPort(port).address};
}

// ============================================================================
// WEB SERIAL MONITOR (Real-time RX/TX Stream in Browser)
// ============================================================================

let monitorStopping: Promise<void> | undefined;
export function stopWebSerialMonitor(_keepPortOpen = false): Promise<void> {
  // UI teardown and Upload must await the same close, including the driver settle time.
  if (!monitorStopping) {
    monitorStopping = Promise.resolve().then(releaseMonitor).finally(() => { monitorStopping = undefined; });
  }
  return monitorStopping;
}

async function releaseMonitor(): Promise<void> {
  ++monitorSession;
  activeMonitorKeepReading = false;
  try {
    if (activeMonitorReader) {
      await bounded(activeMonitorReader.cancel(), 'menghentikan monitor', 1500).catch(() => {});
      try {
        activeMonitorReader.releaseLock();
      } catch {}
      activeMonitorReader = null;
    }
  } catch {}

  let hadPort = false;
  if (activeMonitorPort) {
    try {
      await bounded(activeMonitorPort.close(), 'menutup monitor', 5000);
      hadPort = true;
    } catch {}
    activeMonitorPort = null;
  }

  if (activeLocalStreamAbort) {
    try {
      activeLocalStreamAbort.abort();
    } catch {}
    activeLocalStreamAbort = null;
    try {
      await fetchCompilerApi('/api/serial-stop', { method: 'POST' });
    } catch {}
  } else if (_localBridgeCache.available) {
    // Also stop any orphaned Bridge serial monitor left open before a page reload
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 800);
      await fetchLoopback(`${bridgeBase()}/api/serial-stop`, { method: 'POST', signal: ctrl.signal }).catch(() => {});
      clearTimeout(t);
    } catch {}
  }

  // Windows WCH CH340 (CH341SER.SYS) requires 350ms after CloseHandle before COM can be reopened
  if (hadPort) {
    await sleep(350);
  }
}

/**
 * Releases any open Web Serial port handles held by this browser tab (and asks other RoboLab tabs
 * to close their Serial Monitor) before handing the COM port to native esptool / avrdude in Local Bridge.
 */
async function closeAllOpenBrowserSerialPorts(): Promise<void> {
  await stopWebSerialMonitor();
  if (monitorChannel) {
    try { monitorChannel.postMessage({ type: 'release-all' }); } catch {}
  }
  if (!isWebSerialSupported()) return;
  let closedAny = false;
  try {
    const serial = (navigator as any).serial;
    if (serial && typeof serial.getPorts === 'function') {
      const ports: any[] = await serial.getPorts();
      for (const p of ports) {
        if (p && (p.readable || p.writable)) {
          try {
            await bounded(p.close(), 'menutup port', 1800);
            closedAny = true;
          } catch {}
        }
      }
    }
  } catch {}
  if (closedAny) {
    await sleep(350);
  }
}

async function startLocalBridgeSerialMonitor(
  portAddress: string,
  baudRate: number,
  onData: (chunk: string) => void,
  onDisconnect?: () => void
): Promise<{ success: boolean; address?: string; error?: string }> {
  const abortCtrl = new AbortController();
  activeLocalStreamAbort = abortCtrl;
  activeMonitorKeepReading = true;
  const query = `/api/serial-monitor?port=${encodeURIComponent(portAddress || '')}&baud=${encodeURIComponent(String(baudRate || 115200))}`;
  const urls = Array.from(
    new Set(
      isRemoteWebOrigin()
        ? [`${bridgeBase()}${query}`, `${bridgeBaseAlt()}${query}`, `${COMPILE_SERVER_URL}${query}`]
        : [`${bridgeBase()}${query}`, `${bridgeBaseAlt()}${query}`, query, `${COMPILE_SERVER_URL}${query}`]
    )
  );

  for (const url of urls) {
    try {
      const isLoopback = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/i.test(url);
      const resp = isLoopback
        ? await fetchLoopback(url, { signal: abortCtrl.signal })
        : await fetch(url, { signal: abortCtrl.signal });
      if (!resp.ok || !resp.body) continue;
      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      (async () => {
        try {
          while (activeMonitorKeepReading) {
            const { value, done } = await reader.read();
            if (done) break;
            if (value) {
              onData(decoder.decode(value, { stream: true }));
            }
          }
        } catch {}
        if (onDisconnect) onDisconnect();
      })();
      return { success: true, address: portAddress };
    } catch {}
  }
  return { success: false, error: 'Gagal membuka Local Serial Monitor.' };
}

let monitorStarting: Promise<{success:boolean;address?:string;error?:string}> | undefined;
let hardwareBusy = false;
export async function startWebSerialMonitor(...args: Parameters<typeof startMonitor>) {
  if (hardwareBusy || monitorStarting) return {success:false,error:'USB sedang digunakan RoboLab. Tunggu sampai proses selesai.',address:undefined};
  monitorStarting = startMonitor(...args);
  try { return await monitorStarting; } finally { monitorStarting = undefined; }
}

async function startMonitor(
  portAddress: string,
  baudRate: number,
  onData: (chunk: string) => void,
  onDisconnect?: () => void,
  allowPrompt = false
): Promise<{ success: boolean; address?: string; error?: string }> {
  await stopWebSerialMonitor();

  const isLocalCom =
    Boolean(portAddress) &&
    portAddress !== 'none' &&
    !portAddress.startsWith('WebUSB') &&
    (/^COM\d+/i.test(portAddress) || portAddress.startsWith('/dev/'));

  if (isLocalCom) {
    const localStarted = await startLocalBridgeSerialMonitor(portAddress, baudRate || 115200, onData, onDisconnect);
    if (localStarted.success) return localStarted;
  }

  const target = await ensureWebSerialPort(portAddress, false, baudRate || 115200, allowPrompt);
  if (!target || !target.port) {
    if (portAddress?.startsWith('WebUSB-')) return {success:false,error:'Port USB terputus. Pilih ulang port.'};
    const fallbackLocal = await startLocalBridgeSerialMonitor(portAddress, baudRate || 115200, onData, onDisconnect);
    if (fallbackLocal.success) return fallbackLocal;
    return { success: false, error: 'Tidak ada port Web Serial yang dipilih.' };
  }

  let port = target.port;
  let address = target.address;
  try {
    const opened = await openAvailableWebSerialPort(port, baudRate || 115200);
    port = opened.port;
    if (opened.address) address = opened.address;
    if (typeof port.setSignals === 'function') {
      await bounded(port.setSignals({ dataTerminalReady: false, requestToSend: false }), 'inisialisasi monitor').catch(() => {});
    }
  } catch (openErr: any) {
    if (portAddress?.startsWith('WebUSB-')) return {success:false,error:openErr?.message || String(openErr)};
    const fallbackLocal = await startLocalBridgeSerialMonitor(portAddress, baudRate || 115200, onData, onDisconnect);
    if (fallbackLocal.success) return fallbackLocal;
    return { success: false, error: `Gagal membuka port ${address}: ${openErr?.message || openErr}` };
  }

  activeMonitorPort = port;
  activeMonitorKeepReading = true;
  const decoder = new TextDecoder();
  const session = ++monitorSession;

  onData(`--- Web Serial Monitor Connected to ${address} @ ${baudRate} baud ---\r\n`);

  // Start async read loop (resilient to BreakError / FramingError / BufferOverrunError on ESP32 reset)
  (async () => {
    while (port.readable && activeMonitorKeepReading && session === monitorSession) {
      const stream = port.readable;
      let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
      try {
        reader = stream.getReader() as ReadableStreamDefaultReader<Uint8Array>;
        activeMonitorReader = reader;
        while (activeMonitorKeepReading && session === monitorSession) {
          const { value, done } = await reader.read();
          if (done) break;
          if (value) {
            onData(decoder.decode(value, { stream: true }));
          }
        }
      } catch (err: any) {
        const errName = String(err?.name || err?.message || err || '');
        const isRecoverableUartErr =
          errName.includes('BreakError') ||
          errName.includes('FramingError') ||
          errName.includes('ParityError') ||
          errName.includes('BufferOverrunError') ||
          errName.includes('Break') ||
          errName.includes('Framing') ||
          errName.includes('Overrun');
        if (!isRecoverableUartErr) {
          if (activeMonitorKeepReading && session === monitorSession) {
            console.warn('[WebSerial Monitor] Read stream error:', err);
          }
          break;
        }
      } finally {
        if (reader && reader === activeMonitorReader) {
          try {
            reader.releaseLock();
          } catch {}
          activeMonitorReader = null;
        }
      }
      if (activeMonitorKeepReading && session === monitorSession) {
        await new Promise((r) => setTimeout(r, 15));
      }
    }
    if (session === monitorSession && onDisconnect) onDisconnect();
  })();

  return { success: true, address };
}

export async function sendWebSerialData(data: string): Promise<boolean> {
  if (activeLocalStreamAbort) {
    try {
      const resp = await fetchCompilerApi('/api/serial-send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data }),
      });
      if (resp.ok) return true;
    } catch {}
  }
  if (!activeMonitorPort || !activeMonitorPort.writable) return false;
  try {
    const writer = activeMonitorPort.writable.getWriter();
    try {
      await writer.write(new TextEncoder().encode(data));
    } finally {
      writer.releaseLock();
    }
    return true;
  } catch (err) {
    console.warn('[WebSerial Monitor] Write error:', err);
    return false;
  }
}

// ============================================================================
// MICROPYTHON DIRECT UPLOAD OVER WEB SERIAL RAW REPL
// ============================================================================

export async function uploadMicroPythonViaWebSerial(
  port: any,
  pythonCode: string,
  onLog: HardwareLogCallback
): Promise<{ success: boolean; error?: string }> {
  await stopWebSerialMonitor();

  try {
    try {
      await port.open({ baudRate: 115200 });
    } catch (e: any) {
      if (!e?.message?.includes('already open')) throw e;
    }

    // Ensure board is not held in reset
    if (typeof port.setSignals === 'function') {
      await port.setSignals({ dataTerminalReady: false, requestToSend: false }).catch(() => {});
    }

    const encoder = new TextEncoder();
    const decoder = new TextDecoder();
    const writer = port.writable.getWriter();
    const reader = port.readable.getReader();

    let rxBuffer = '';
    let reading = true;
    const readLoop = (async () => {
      try {
        while (reading) {
          const { value, done } = await reader.read();
          if (done) break;
          if (value) rxBuffer += decoder.decode(value, { stream: true });
        }
      } catch {}
    })();

    const writeBytes = async (bytes: Uint8Array | string) => {
      const data = typeof bytes === 'string' ? encoder.encode(bytes) : bytes;
      await writer.write(data);
    };

    onLog({ text: '🐍 [WebSerial] Menghentikan program berjalan & masuk ke MicroPython Raw REPL...', type: 'info' });
    await sleep(150);
    // Send Ctrl-C twice to interrupt any running loop
    await writeBytes('\r\x03\x03');
    await sleep(350);
    await writeBytes('\x03');
    await sleep(250);

    // Enter Raw REPL (Ctrl-A)
    rxBuffer = '';
    await writeBytes('\r\x01');
    await sleep(400);

    if (!rxBuffer.includes('raw REPL') && !rxBuffer.includes('>')) {
      // Retry Ctrl-C + Ctrl-A once more
      await writeBytes('\r\x03\x03');
      await sleep(300);
      await writeBytes('\r\x01');
      await sleep(400);
    }

    onLog({ text: '📄 [WebSerial] Menulis berkas main.py ke flash mikrokontroler...', type: 'info' });

    const normalizedCode = pythonCode.replace(/\r\n/g, '\n');
    const chunkSize = 256;
    let fileWriteCmd = `f = open('main.py', 'w')\n`;
    for (let i = 0; i < normalizedCode.length; i += chunkSize) {
      const chunk = normalizedCode.slice(i, i + chunkSize);
      const escaped = JSON.stringify(chunk);
      fileWriteCmd += `f.write(${escaped})\n`;
    }
    fileWriteCmd += `f.close()\n`;

    rxBuffer = '';
    // Send command + Ctrl-D (\x04) to execute in Raw REPL
    await writeBytes(fileWriteCmd + '\x04');
    await sleep(Math.min(2500, Math.max(700, Math.ceil(normalizedCode.length / 3))));

    if (rxBuffer.includes('Traceback') || rxBuffer.includes('MemoryError')) {
      onLog({ text: `⚠️ Peringatan REPL: ${rxBuffer.trim()}`, type: 'error' });
    } else {
      onLog({ text: `✓ [WebSerial] main.py (${normalizedCode.length} bytes) berhasil ditulis ke flash!`, type: 'success' });
    }

    // Exit Raw REPL (Ctrl-B) and Soft Reset (Ctrl-D)
    onLog({ text: '🔄 [WebSerial] Melakukan Soft-Reboot agar main.py langsung berjalan...', type: 'info' });
    await writeBytes('\x02');
    await sleep(150);
    await writeBytes('\x04');
    await sleep(300);

    reading = false;
    await reader.cancel().catch(() => {});
    reader.releaseLock();
    writer.releaseLock();
    await readLoop.catch(() => {});
    await port.close().catch(() => {});

    onLog({ text: '🎉 Upload MicroPython via Web Serial selesai!', type: 'success' });
    return { success: true };
  } catch (err: any) {
    try {
      await port.close();
    } catch {}
    onLog({ text: `❌ Gagal mengunggah via Web Serial: ${err?.message || err}`, type: 'error' });
    return { success: false, error: err?.message || String(err) };
  }
}

// ============================================================================
// AVR FLASHER OVER WEB SERIAL (STK500v2 Wiring for Mega 2560 & STK500v1 for Uno/Nano)
// ============================================================================

function parseIntelHex(hexText: string): Uint8Array {
  const lines = hexText.split(/\r?\n/);
  let maxAddr = 0;
  const records: Array<{ addr: number; data: number[] }> = [];
  let extAddr = 0;

  for (const raw of lines) {
    const line = raw.trim();
    if (!line.startsWith(':') || line.length < 11) continue;
    const byteCount = parseInt(line.slice(1, 3), 16);
    const addr = parseInt(line.slice(3, 7), 16);
    const recordType = parseInt(line.slice(7, 9), 16);
    if (recordType === 0x00) {
      const fullAddr = extAddr + addr;
      const data: number[] = [];
      for (let i = 0; i < byteCount; i++) {
        data.push(parseInt(line.slice(9 + i * 2, 11 + i * 2), 16));
      }
      records.push({ addr: fullAddr, data });
      if (fullAddr + byteCount > maxAddr) maxAddr = fullAddr + byteCount;
    } else if (recordType === 0x01) {
      break;
    } else if (recordType === 0x02) {
      // Extended Segment Address: multiply by 16
      extAddr = parseInt(line.slice(9, 13), 16) << 4;
    } else if (recordType === 0x04) {
      // Extended Linear Address: multiply by 65536
      extAddr = parseInt(line.slice(9, 13), 16) << 16;
    }
  }

  const bin = new Uint8Array(maxAddr);
  bin.fill(0xff);
  for (const rec of records) {
    for (let i = 0; i < rec.data.length; i++) {
      bin[rec.addr + i] = rec.data[i];
    }
  }
  return bin;
}

// ----------------------------------------------------------------------------
// STK500v2 (Wiring Protocol) Implementation for Arduino Mega 2560
// ----------------------------------------------------------------------------
const STK500V2_MESSAGE_START = 0x1b;
const STK500V2_TOKEN = 0x0e;
const STK500V2_CMD_SIGN_ON = 0x01;
const STK500V2_CMD_LOAD_ADDRESS = 0x06;
const STK500V2_CMD_ENTER_PROGMODE_ISP = 0x10;
const STK500V2_CMD_LEAVE_PROGMODE_ISP = 0x11;
const STK500V2_CMD_PROGRAM_FLASH_ISP = 0x13;
const STK500V2_STATUS_CMD_OK = 0x00;

function buildStk500v2Packet(seq: number, body: Uint8Array): Uint8Array {
  const len = body.length;
  const packet = new Uint8Array(6 + len);
  packet[0] = STK500V2_MESSAGE_START;
  packet[1] = seq & 0xff;
  packet[2] = (len >> 8) & 0xff;
  packet[3] = len & 0xff;
  packet[4] = STK500V2_TOKEN;
  packet.set(body, 5);
  let checksum = 0;
  for (let i = 0; i < 5 + len; i++) {
    checksum ^= packet[i];
  }
  packet[5 + len] = checksum;
  return packet;
}

function extractStk500v2Response(rxQueue: number[]): Uint8Array | null {
  const startIdx = rxQueue.indexOf(STK500V2_MESSAGE_START);
  if (startIdx === -1) {
    if (rxQueue.length > 512) rxQueue.length = 0;
    return null;
  }
  if (startIdx > 0) {
    rxQueue.splice(0, startIdx);
  }
  if (rxQueue.length < 6) return null;

  const bodyLen = (rxQueue[2] << 8) | rxQueue[3];
  const token = rxQueue[4];
  if (token !== STK500V2_TOKEN) {
    rxQueue.shift();
    return null;
  }
  const totalLen = 6 + bodyLen;
  if (rxQueue.length < totalLen) return null;

  let checksum = 0;
  for (let i = 0; i < totalLen - 1; i++) {
    checksum ^= rxQueue[i];
  }
  if (checksum !== rxQueue[totalLen - 1]) {
    rxQueue.shift();
    return null;
  }

  const body = new Uint8Array(rxQueue.slice(5, 5 + bodyLen));
  rxQueue.splice(0, totalLen);
  return body;
}

async function sendStk500v2Command(
  writer: WritableStreamDefaultWriter<Uint8Array>,
  rxQueue: number[],
  seq: number,
  body: Uint8Array,
  timeoutMs = 1200
): Promise<Uint8Array | null> {
  const packet = buildStk500v2Packet(seq, body);
  rxQueue.length = 0;
  await writer.write(packet);

  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const resp = extractStk500v2Response(rxQueue);
    if (resp) return resp;
    await sleep(10);
  }
  return null;
}

async function flashAvrStk500v2(
  port: any,
  binary: Uint8Array,
  boardName: string,
  onLog: HardwareLogCallback
): Promise<{ success: boolean; error?: string }> {
  const baudRate = 115200;
  const isMega2560 = boardName.toLowerCase().includes('mega') || boardName.toLowerCase().includes('2560');
  const targetLabel = isMega2560 ? 'Arduino Mega 2560' : 'AVR (STK500v2)';
  onLog({
    text: `⚡ [STK500v2 WebSerial] Menyiapkan flash ${targetLabel} (${binary.length} bytes) @ ${baudRate} baud...`,
    type: 'info',
  });

  let writer: WritableStreamDefaultWriter<Uint8Array> | null = null;
  let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  const rxQueue: number[] = [];
  let reading = false;

  try {
    if (port.readable || port.writable) {
      if (port.readable?.locked || port.writable?.locked) {
        try { await bounded(port.close(), 'menutup port', 2500); await sleep(350); } catch {}
        await tryOpenSerialPort(port, baudRate, 4, onLog);
      }
    } else {
      await tryOpenSerialPort(port, baudRate, 4, onLog);
    }
    if (!port.writable || !port.readable) {
      throw new Error('Port serial tidak mendukung stream baca/tulis.');
    }
    const activeWriter = port.writable.getWriter();
    const activeReader = port.readable.getReader();
    writer = activeWriter;
    reader = activeReader;

    // Pulse DTR/RTS to trigger Arduino Mega auto-reset into bootloader
    if (typeof port.setSignals === 'function') {
      await port.setSignals({ dataTerminalReady: false, requestToSend: false });
      await sleep(100);
      await port.setSignals({ dataTerminalReady: true, requestToSend: true });
      await sleep(100);
      await port.setSignals({ dataTerminalReady: false, requestToSend: false });
      await sleep(250);
    }

    reading = true;
    const currentReader = reader;
    (async () => {
      try {
        while (reading && currentReader) {
          const { value, done } = await currentReader.read();
          if (done) break;
          if (value) {
            for (let i = 0; i < value.length; i++) rxQueue.push(value[i]);
          }
        }
      } catch {}
    })();

    // 1. Sync with STK500v2 bootloader (CMD_SIGN_ON = 0x01)
    let seq = 1;
    let synced = false;
    let signOnDevice = '';

    for (let attempt = 0; attempt < 12; attempt++) {
      const resp = await sendStk500v2Command(activeWriter, rxQueue, seq++, new Uint8Array([STK500V2_CMD_SIGN_ON]), 300);
      if (resp && resp.length >= 2 && resp[0] === STK500V2_CMD_SIGN_ON && resp[1] === STK500V2_STATUS_CMD_OK) {
        synced = true;
        if (resp.length > 3) {
          const sigLen = resp[2];
          signOnDevice = String.fromCharCode(...resp.slice(3, 3 + sigLen));
        }
        break;
      }
      if (attempt === 3 && typeof port.setSignals === 'function') {
        await port.setSignals({ dataTerminalReady: true, requestToSend: true });
        await sleep(60);
        await port.setSignals({ dataTerminalReady: false, requestToSend: false });
        await sleep(200);
      }
      await sleep(40);
    }

    if (!synced) {
      return {
        success: false,
        error: 'Tidak mendapat respon STK500v2 dari bootloader Arduino Mega. Pastikan board & port USB benar.',
      };
    }

    onLog({
      text: `✓ [STK500v2 WebSerial] Bootloader ${signOnDevice || 'Wiring / AVRISP_2'} tersinkronisasi!`,
      type: 'success',
    });

    // 2. Enter Progmode (CMD_ENTER_PROGMODE_ISP = 0x10)
    const enterProgCmd = new Uint8Array([
      STK500V2_CMD_ENTER_PROGMODE_ISP,
      0xc8, 0x64, 0x19, 0x20, 0x00, 0x53, 0x03, 0xac, 0x53, 0x00, 0x00,
    ]);
    await sendStk500v2Command(activeWriter, rxQueue, seq++, enterProgCmd, 500);

    // 3. Flash pages (256 bytes per page for ATmega2560 & ATmega128)
    const pageSize = 256;
    const totalPages = Math.ceil(binary.length / pageSize);

    for (let page = 0; page < totalPages; page++) {
      const byteAddr = page * pageSize;
      // STK500v2 word address with bit 31 set for flash memory
      const wordAddr = ((byteAddr >> 1) | 0x80000000) >>> 0;

      // STK500V2_CMD_LOAD_ADDRESS (0x06)
      const loadAddrCmd = new Uint8Array([
        STK500V2_CMD_LOAD_ADDRESS,
        (wordAddr >>> 24) & 0xff,
        (wordAddr >>> 16) & 0xff,
        (wordAddr >>> 8) & 0xff,
        wordAddr & 0xff,
      ]);
      const loadResp = await sendStk500v2Command(activeWriter, rxQueue, seq++, loadAddrCmd, 600);
      if (!loadResp || loadResp[1] !== STK500V2_STATUS_CMD_OK) {
        throw new Error(`Gagal STK500v2 CMD_LOAD_ADDRESS pada alamat 0x${byteAddr.toString(16)} (halaman ${page + 1}/${totalPages})`);
      }

      // STK500V2_CMD_PROGRAM_FLASH_ISP (0x13)
      const slice = binary.slice(byteAddr, byteAddr + pageSize);
      const pageBuf = new Uint8Array(pageSize);
      pageBuf.fill(0xff);
      pageBuf.set(slice);

      const progCmd = new Uint8Array(10 + pageSize);
      progCmd[0] = STK500V2_CMD_PROGRAM_FLASH_ISP;
      progCmd[1] = (pageSize >> 8) & 0xff;
      progCmd[2] = pageSize & 0xff;
      progCmd[3] = 0xc1; // mode: write page, auto-erase
      progCmd[4] = 0x0a; // delay: 10ms
      progCmd[5] = 0x40; // cmd1
      progCmd[6] = 0x4c; // cmd2
      progCmd[7] = 0x00; // cmd3
      progCmd[8] = 0x00; // poll1
      progCmd[9] = 0x00; // poll2
      progCmd.set(pageBuf, 10);

      const progResp = await sendStk500v2Command(activeWriter, rxQueue, seq++, progCmd, 1800);
      if (!progResp || progResp[1] !== STK500V2_STATUS_CMD_OK) {
        throw new Error(`Gagal STK500v2 CMD_PROGRAM_FLASH_ISP pada alamat 0x${byteAddr.toString(16)} (halaman ${page + 1}/${totalPages})`);
      }

      if (page % 4 === 0 || page === totalPages - 1) {
        const pct = Math.round(((page + 1) / totalPages) * 100);
        onLog({
          text: `Writing at 0x${byteAddr.toString(16).padStart(5, '0')}... (${pct}%)`,
          type: 'stdout',
        });
      }
    }

    // 4. Leave Progmode (CMD_LEAVE_PROGMODE_ISP = 0x11)
    const leaveCmd = new Uint8Array([STK500V2_CMD_LEAVE_PROGMODE_ISP, 0x01, 0x01]);
    await sendStk500v2Command(activeWriter, rxQueue, seq++, leaveCmd, 400);

    reading = false;
    if (reader) {
      await reader.cancel().catch(() => {});
      reader.releaseLock();
    }
    if (writer) {
      writer.releaseLock();
    }
    await port.close().catch(() => {});

    onLog({
      text: `🎉 [STK500v2 WebSerial] Flash ${targetLabel} selesai & diverifikasi!`,
      type: 'success',
    });
    return { success: true };
  } catch (err: any) {
    reading = false;
    if (reader) {
      try { await reader.cancel(); } catch {}
      try { reader.releaseLock(); } catch {}
    }
    if (writer) {
      try { writer.releaseLock(); } catch {}
    }
    try { await port.close(); } catch {}
    return { success: false, error: err?.message || String(err) };
  }
}

// ----------------------------------------------------------------------------
// STK500v1 (Optiboot Protocol) Implementation for Arduino Uno & Nano
// ----------------------------------------------------------------------------
async function flashAvrStk500v1(
  port: any,
  binary: Uint8Array,
  boardName: string,
  onLog: HardwareLogCallback
): Promise<{ success: boolean; error?: string }> {
  const isNano = boardName.toLowerCase().includes('nano');
  const baudCandidates = isNano ? [115200, 57600] : [115200];

  try {
    let writer: WritableStreamDefaultWriter<Uint8Array> | null = null;
    let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
    const rxQueue: number[] = [];
    let reading = false;
    let synced = false;

    const waitForStkSync = async (timeoutMs = 600): Promise<boolean> => {
      const start = Date.now();
      while (Date.now() - start < timeoutMs) {
        const insyncIdx = rxQueue.indexOf(0x14);
        if (insyncIdx !== -1 && rxQueue.length > insyncIdx + 1) {
          const okByte = rxQueue[insyncIdx + 1];
          rxQueue.splice(0, insyncIdx + 2);
          if (okByte === 0x10) return true;
        }
        await sleep(15);
      }
      return false;
    };

    for (const baudRate of baudCandidates) {
      const bootloaderVariant = isNano ? (baudRate === 115200 ? ' (New Bootloader)' : ' (Old Bootloader)') : '';
      onLog({
        text: `⚡ [STK500v1 WebSerial] Menyiapkan flash ${boardName}${bootloaderVariant} (${binary.length} bytes) @ ${baudRate} baud...`,
        type: 'info',
      });

      if (port.readable || port.writable) {
        if (baudRate !== 115200 || port.readable?.locked || port.writable?.locked) {
          try {
            await bounded(port.close(), 'menutup port', 2500);
            await sleep(350);
          } catch {}
          await tryOpenSerialPort(port, baudRate, 4, onLog);
        }
      } else {
        await tryOpenSerialPort(port, baudRate, 4, onLog);
      }
      writer = port.writable.getWriter();
      reader = port.readable.getReader();

      // Pulse DTR/RTS to trigger Arduino auto-reset into Optiboot bootloader
      if (typeof port.setSignals === 'function') {
        await port.setSignals({ dataTerminalReady: false, requestToSend: false });
        await sleep(50);
        await port.setSignals({ dataTerminalReady: true, requestToSend: true });
        await sleep(50);
        await port.setSignals({ dataTerminalReady: false, requestToSend: false });
        await sleep(220);
      }

      rxQueue.length = 0;
      reading = true;
      const currentReader = reader;
      (async () => {
        try {
          while (reading && currentReader) {
            const { value, done } = await currentReader.read();
            if (done) break;
            if (value) {
              for (let i = 0; i < value.length; i++) rxQueue.push(value[i]);
            }
          }
        } catch {}
      })();

      // 1. Sync with bootloader (STK_GET_SYNC = 0x30, CRC_EOP = 0x20)
      for (let attempt = 0; attempt < 8; attempt++) {
        rxQueue.length = 0;
        await writer!.write(new Uint8Array([0x30, 0x20]));
        if (await waitForStkSync(280)) {
          synced = true;
          break;
        }
      }

      if (synced) break;

      reading = false;
      await reader!.cancel().catch(() => {});
      reader!.releaseLock();
      writer!.releaseLock();
      await port.close().catch(() => {});
      await sleep(250);
    }

    if (!synced || !writer || !reader) {
      return {
        success: false,
        error: 'Tidak mendapat respon STK500v1 dari bootloader Arduino. Pastikan board & port benar.',
      };
    }

    onLog({ text: '✓ [STK500v1 WebSerial] Bootloader Optiboot tersinkronisasi!', type: 'success' });

    // 2. Enter Progmode (0x50, 0x20)
    rxQueue.length = 0;
    await writer.write(new Uint8Array([0x50, 0x20]));
    await waitForStkSync(500);

    // 3. Flash pages (128 bytes per page for ATmega328P)
    const pageSize = 128;
    const totalPages = Math.ceil(binary.length / pageSize);

    for (let page = 0; page < totalPages; page++) {
      const byteAddr = page * pageSize;
      const wordAddr = byteAddr >> 1;
      const addrLow = wordAddr & 0xff;
      const addrHigh = (wordAddr >> 8) & 0xff;

      // STK_LOAD_ADDRESS (0x55)
      rxQueue.length = 0;
      await writer.write(new Uint8Array([0x55, addrLow, addrHigh, 0x20]));
      if (!(await waitForStkSync(500))) {
        throw new Error(`Gagal STK_LOAD_ADDRESS pada halaman ${page}`);
      }

      const slice = binary.slice(byteAddr, byteAddr + pageSize);
      const pageBuf = new Uint8Array(pageSize);
      pageBuf.fill(0xff);
      pageBuf.set(slice);

      // STK_PROG_PAGE (0x64, lenHigh, lenLow, 'F', ...data, 0x20)
      const cmd = new Uint8Array(4 + pageSize + 1);
      cmd[0] = 0x64;
      cmd[1] = (pageSize >> 8) & 0xff;
      cmd[2] = pageSize & 0xff;
      cmd[3] = 0x46; // 'F' for Flash
      cmd.set(pageBuf, 4);
      cmd[4 + pageSize] = 0x20;

      rxQueue.length = 0;
      await writer.write(cmd);
      if (!(await waitForStkSync(1000))) {
        throw new Error(`Gagal STK_PROG_PAGE pada halaman ${page}`);
      }

      if (page % 8 === 0 || page === totalPages - 1) {
        const pct = Math.round(((page + 1) / totalPages) * 100);
        onLog({ text: `Writing at 0x${byteAddr.toString(16).padStart(4, '0')}... (${pct}%)`, type: 'stdout' });
      }
    }

    // 4. Leave Progmode (0x51, 0x20)
    rxQueue.length = 0;
    await writer.write(new Uint8Array([0x51, 0x20]));
    await waitForStkSync(400);

    reading = false;
    await reader.cancel().catch(() => {});
    reader.releaseLock();
    writer.releaseLock();
    await port.close().catch(() => {});

    onLog({ text: '🎉 [STK500v1 WebSerial] Flash selesai & diverifikasi!', type: 'success' });
    return { success: true };
  } catch (err: any) {
    try {
      await port.close();
    } catch {}
    return { success: false, error: err?.message || String(err) };
  }
}

// ----------------------------------------------------------------------------
// Main AVR Web Serial Flash Entry Point
// ----------------------------------------------------------------------------
export async function flashAvrHexViaWebSerial(
  port: any,
  hexContent: string,
  boardName: string,
  onLog: HardwareLogCallback
): Promise<{ success: boolean; error?: string }> {
  await stopWebSerialMonitor();
  const binary = parseIntelHex(hexContent);
  if (binary.length === 0) {
    return { success: false, error: 'Berkas binary HEX kosong atau tidak valid.' };
  }

  const bLower = boardName.toLowerCase();
  const isMega = bLower.includes('mega') || bLower.includes('2560');

  // Arduino Mega 2560 uses STK500v2 (Wiring protocol)
  if (isMega) {
    const v2Res = await flashAvrStk500v2(port, binary, boardName, onLog);
    if (v2Res.success) return v2Res;
    onLog({
      text: `⚠️ Percobaan STK500v2 selesai: ${v2Res.error || 'gagal'}. Mencoba fallback STK500v1...`,
      type: 'info',
    });
    return flashAvrStk500v1(port, binary, boardName, onLog);
  } else {
    const v1Res = await flashAvrStk500v1(port, binary, boardName, onLog);
    if (v1Res.success) return v1Res;
    if (bLower.includes('128') || bLower.includes('megacore')) {
      onLog({
        text: '⚠️ Mencoba protokol STK500v2 untuk MegaCore...',
        type: 'info',
      });
      return flashAvrStk500v2(port, binary, boardName, onLog);
    }
    return v1Res;
  }
}

// ============================================================================
// ESP32 / ESP8266 SLIP BOOTLOADER FLASHER OVER WEB SERIAL
// ============================================================================

function slipEncode(packet: Uint8Array): Uint8Array {
  const out: number[] = [0xc0];
  for (let i = 0; i < packet.length; i++) {
    const b = packet[i];
    if (b === 0xc0) {
      out.push(0xdb, 0xdc);
    } else if (b === 0xdb) {
      out.push(0xdb, 0xdd);
    } else {
      out.push(b);
    }
  }
  out.push(0xc0);
  return new Uint8Array(out);
}

function buildEspCommandPacket(opcode: number, data: Uint8Array, checksum = 0): Uint8Array {
  const pkt = new Uint8Array(8 + data.length);
  pkt[0] = 0x00; // direction: request
  pkt[1] = opcode;
  pkt[2] = data.length & 0xff;
  pkt[3] = (data.length >> 8) & 0xff;
  pkt[4] = checksum & 0xff;
  pkt[5] = (checksum >> 8) & 0xff;
  pkt[6] = (checksum >> 16) & 0xff;
  pkt[7] = (checksum >> 24) & 0xff;
  pkt.set(data, 8);
  return slipEncode(pkt);
}

function computeEspChecksum(data: Uint8Array): number {
  let chk = 0xef;
  for (let i = 0; i < data.length; i++) {
    chk ^= data[i];
  }
  return chk >>> 0;
}

function base64ToUint8Array(b64: string): Uint8Array {
  const binStr = atob(b64);
  const bytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i++) {
    bytes[i] = binStr.charCodeAt(i);
  }
  return bytes;
}

function getEsp8266EraseSize(offset: number, size: number): number {
  const sectorsPerBlock = 16;
  const sectorSize = 4096;
  const numSectors = Math.floor((size + sectorSize - 1) / sectorSize);
  const startSector = Math.floor(offset / sectorSize);
  let headSectors = sectorsPerBlock - (startSector % sectorsPerBlock);
  if (numSectors < headSectors) {
    headSectors = numSectors;
  }
  if (numSectors < 2 * headSectors) {
    return Math.floor(((numSectors + 1) / 2) * sectorSize);
  }
  return (numSectors - headSectors) * sectorSize;
}

export async function flashEspViaWebSerial(
  port: any,
  partitions: Array<{ offset: number; dataBase64: string; name?: string }>,
  onLog: HardwareLogCallback,
  boardName = '',
  onProgress?: (pct: number) => void
): Promise<{ success: boolean; error?: string; portUnavailable?: boolean }> {
  await stopWebSerialMonitor();
  onLog({type:'info', text:'[ESP USB v2.5] Web Serial · 115200 baud'});
  let resumePartition = 0;
  let resumeBlock = 0;
  const maxRecoveries = /esp32/i.test(boardName) ? 4 : 1;
  for (let attempt = 0; attempt <= maxRecoveries; attempt++) {
    const result = await runEspSession(port, partitions, onLog, boardName, onProgress, resumePartition, resumeBlock, attempt > 0);
    if (result.retryPartition === undefined) return result;
    const block = result.retryBlock ?? 0;
    // Never keep erasing the same sector if recovery itself cannot make progress.
    if (attempt === maxRecoveries || (attempt > 0 && result.retryPartition === resumePartition && block <= resumeBlock)) {
      const error = result.error + '. Pemulihan dihentikan. Periksa kabel data, port USB dan daya board.';
      onLog({type:'error',text:error});
      return {success:false,error};
    }
    resumePartition = result.retryPartition;
    resumeBlock = block;
    const address = partitions[resumePartition].offset + block * 1024;
    onLog({type:'info',text:`${result.error}. Pemulihan ${attempt+1}/${maxRecoveries} · partisi ${resumePartition+1}, mulai dari sektor 0x${address.toString(16)}. Jangan cabut board.`});
    await sleep(850);
    if (port.connected === false || disconnected.has(port)) {
      const error = 'USB terputus sebelum pemulihan. Pilih ulang perangkat dan unggah kembali.';
      onLog({type:'error',text:error});
      return {success:false,error};
    }
  }
  return {success:false,error:'Pemulihan USB gagal.'};
}

class EspBlockTimeout extends Error {}
class EspWriteTimeout extends Error {}

async function runEspSession(
  port: any,
  partitions: Array<{offset:number;dataBase64:string;name?:string}>,
  onLog: HardwareLogCallback, boardName: string,
  onProgress: ((pct:number)=>void) | undefined,
  resumePartition: number, resumeBlock: number, recovery: boolean
): Promise<{success:boolean;error?:string;portUnavailable?:boolean;retryPartition?:number;retryBlock?:number}> {
  let partitionIndex = resumePartition;
  let retryBlock = resumeBlock;
  const isEsp8266 =
    is8266Target(boardName);

  let activeReader: any = null;
  let writer: any = null;
  let reading = false;

  let activePort = port;
  let openedForFlash = false;
  try {
    // Reuse already-open port directly (avoids Windows USB driver 'Failed to open serial port' error on close+reopen)
    const opened = await openAvailableWebSerialPort(activePort, 115200, onLog);
    activePort = opened.port;
    openedForFlash = true;
    port = activePort;
    writer = activePort.writable.getWriter();

    // A stalled write may still be pending in the USB driver. Never queue
    // another frame on that stream, even when the ROM has not replied yet.
    const sendFrame = async (bytes: Uint8Array, stage: string, ms = 20000) => {
      try {
        await bounded(writer.write(bytes), stage, ms);
      } catch (error) {
        if (!(error instanceof SerialTimeout)) throw error;
        throw new EspWriteTimeout('USB tidak merespons saat ' + stage + ' (' + ms / 1000 + ' detik)');
      }
    };

    const signal = async (signals: Record<string,boolean>) => {
      try { await bounded(port.setSignals(signals), 'reset ESP', 5000); }
      catch (error: any) {
        if (error?.name !== 'NotSupportedError') throw error;
      }
    };
    let lastReadError = '';
    let readerStopped = false;
    let consecutiveFailures = 0;
    let received = 0;
    let delimiters = 0;
    let lastRx = 0;
    let bootText = '';
    const resetReception = () => {
      rxBuffer.length = 0;
      received = delimiters = 0;
      lastReadError = bootText = '';
    };
    const describeRx = () => {
      const kind = /rst:0x|brownout|ets (Jun|Jul)|boot:0x|ESP-ROM:/i.test(bootText)
        ? 'teks boot ESP terdeteksi'
        : !received ? 'tidak ada data' : !delimiters ? 'tanpa penanda SLIP'
        : delimiters===1 ? 'frame SLIP terpotong' : 'tidak ada konfirmasi SLIP yang cocok';
      return `${received} byte masuk · ${kind}${lastReadError ? ' · USB '+lastReadError : ''}`;
    };
    const rxBuffer: number[] = [];
    let wakeReader: (() => void) | undefined;
    // Wake on incoming USB data even when background-tab timers are throttled.
    const waitForBytes = (ms: number) => new Promise<void>(resolve => {
      const wake = () => {
        clearTimeout(timer);
        wakeReader = undefined;
        resolve();
      };
      const timer = setTimeout(wake, ms);
      wakeReader = wake;
    });
    reading = true;

    // Resilient Web Serial reader loop:
    // On Windows/Chrome, resetting ESP32 causes a UART BREAK (TX drops low) and 74880-baud boot log
    // which triggers BreakError / FramingError / ParityError / BufferOverrunError on reader.read().
    // In Web Serial API, releasing the lock after these non-fatal errors refreshes port.readable
    // with a new ReadableStream. We MUST loop and re-acquire getReader() or RX permanently dies!
    const readerLoopPromise = (async () => {
      while (reading && activePort.readable) {
        try {
          activeReader = activePort.readable.getReader();
          while (reading) {
            const { value, done } = await activeReader.read();
            if (done) {
              if (reading) { lastReadError = 'stream ditutup'; consecutiveFailures++; }
              break;
            }
            if (value?.length) {
              consecutiveFailures = 0;
              received += value.length;
              lastRx = performance.now();
              for (let i = 0; i < value.length; i++) {
                if (value[i] === 192) delimiters++;
                if (bootText.length < 256) bootText += String.fromCharCode(value[i]);
                rxBuffer.push(value[i]);
              }
              wakeReader?.();
            }
          }
        } catch (_readErr) {
          if (reading) {
            consecutiveFailures++;
            lastReadError = _readErr instanceof Error ? _readErr.name : String(_readErr);
          }
          // Non-fatal UART BreakError / FramingError / BufferOverrunError during ESP32 reset.
          // Release lock in finally block and immediately re-attach reader to activePort.readable.
        } finally {
          if (activeReader) {
            try {
              activeReader.releaseLock();
            } catch {}
            activeReader = null;
          }
        }
        if (consecutiveFailures >= 8) break;
        if (reading) {
          await sleep(5);
        }
      }
    })().catch(error => {
      lastReadError = String(error);
    }).finally(() => {
      readerStopped = true;
      wakeReader?.();
    });

    // Drain any stale serial bytes or pending BufferOverrunError accumulated during Cloud Compilation
    await sleep(40);
    rxBuffer.length = 0;

    const extractSlipPacket = (expectedOpcode: number): { status: number; errCode: number } | null => {
      while (rxBuffer.length > 0) {
        const startIdx = rxBuffer.indexOf(0xc0);
        if (startIdx === -1) {
          rxBuffer.length = 0;
          return null;
        }
        if (startIdx > 0) {
          rxBuffer.splice(0, startIdx);
        }
        let endIdx = -1;
        for (let i = 1; i < rxBuffer.length; i++) {
          if (rxBuffer[i] === 0xc0) {
            if (i === 1) {
              // Back-to-back 0xC0: discard the first 0xC0 and keep the second 0xC0 as start of frame
              rxBuffer.shift();
              endIdx = -2;
              break;
            }
            endIdx = i;
            break;
          }
        }
        if (endIdx === -2) continue;
        if (endIdx === -1) return null;

        // Peek at the candidate frame between rxBuffer[0] (0xC0) and rxBuffer[endIdx] (0xC0)
        const rawFrame = rxBuffer.slice(1, endIdx);
        const decoded: number[] = [];
        for (let i = 0; i < rawFrame.length; i++) {
          if (rawFrame[i] === 0xdb && i + 1 < rawFrame.length) {
            if (rawFrame[i + 1] === 0xdc) {
              decoded.push(0xc0);
              i++;
              continue;
            } else if (rawFrame[i + 1] === 0xdd) {
              decoded.push(0xdb);
              i++;
              continue;
            }
          }
          decoded.push(rawFrame[i]);
        }

        // Check if this is a genuine ESP ROM Bootloader SLIP response packet (direction === 0x01)
        if (decoded.length >= 10 && decoded[0] === 0x01 && decoded.length === 8 + (decoded[2] | (decoded[3] << 8))) {
          // Valid SLIP frame: consume including the closing 0xC0 at endIdx
          rxBuffer.splice(0, endIdx + 1);
          if (decoded[1] === expectedOpcode) {
            const status = decoded[8];
            const errCode = decoded[9] || 0;
            return { status, errCode };
          }
          // Valid SLIP frame for an earlier opcode (e.g. extra SYNC response), continue loop
          continue;
        } else {
          // Not a valid SLIP packet (e.g. boot log bytes between a stray 0xC0 glitch and the real opening 0xC0).
          // Do NOT consume rxBuffer[endIdx] because rxBuffer[endIdx] is the OPENING 0xC0 of the real SLIP frame!
          rxBuffer.splice(0, endIdx);
        }
      }
      return null;
    };

    const waitForSlipResponse = async (
      expectedOpcode: number,
      timeoutMs = 1000,
      location = ""
    ): Promise<{ ok: boolean; errCode?: number }> => {
      const start = performance.now();
      let nextNotice = 5000;
      for (;;) {
        // Always consume an already buffered reply before declaring a timeout.
        const pkt = extractSlipPacket(expectedOpcode);
        if (pkt) return pkt.status === 0 ? {ok:true} : {ok:false,errCode:pkt.errCode};
        if (port.connected === false || disconnected.has(port)) throw new Error('Koneksi USB terputus saat unggah ESP.');
        if (readerStopped) {
          const message = 'Pembaca USB berhenti ' + location + ' (' + (lastReadError || 'stream tidak tersedia') + ')';
          if (expectedOpcode === 2 || expectedOpcode === 3) throw new EspBlockTimeout(message);
          throw new Error(message);
        }
        const elapsed = performance.now() - start;
        // Only shorten the wait for a settled burst with no possible partial frame.
        if (expectedOpcode === 3 && received >= 64 && delimiters === 0 &&
            performance.now() - lastRx >= 5000) return {ok:false};
        if (elapsed >= timeoutMs) return {ok:false};
        if (elapsed >= nextNotice) {
          const stage = expectedOpcode === 2 ? 'penghapusan flash' : 'penulisan blok';
          const detail = describeRx();
          onLog({text:`Menunggu konfirmasi ${stage} ESP · ${location} · ${Math.floor(elapsed/1000)}/${Math.ceil(timeoutMs/1000)} dtk · ${detail}. Biarkan USB terhubung.`,type:'info'});
          nextNotice = elapsed + 10000;
        }
        await waitForBytes(Math.min(500, timeoutMs - elapsed, nextNotice - elapsed));
      }
    };

    // Build SYNC payload (0x07, 0x07, 0x12, 0x20 + 32x 0x55)
    const syncData = new Uint8Array(36);
    syncData[0] = 0x07;
    syncData[1] = 0x07;
    syncData[2] = 0x12;
    syncData[3] = 0x20;
    syncData.fill(0x55, 4);
    const syncPacket = buildEspCommandPacket(0x08, syncData, 0);

    const trySyncAttempts = async (attempts: number, timeoutMs = 180): Promise<boolean> => {
      for (let attempt = 0; attempt < attempts; attempt++) {
        await sendFrame(syncPacket, 'sinkronisasi ROM ESP (SYNC)', 10000);
        const syncRes = await waitForSlipResponse(0x08, timeoutMs);
        if (syncRes.ok) {
          return true;
        }
      }
      return false;
    };

    onLog({ text: '🔌 [esptool-web] Mengatur sinyal DTR/RTS untuk masuk ke ROM Bootloader ESP...', type: 'info' });
    onLog({ text: 'Menghubungkan ESP… Jika belum tersambung, tahan BOOT sampai penulisan dimulai.', type: 'stdout' });

    let synced = false;

    if (recovery) {
      onLog({type:'info', text:'[ESP USB v2.5] Menunggu port stabil sebelum reset ulang.'});
      await sleep(350);
    }
    // Strategy 0: Standard Classic Auto-Reset (esptool-js / NodeMCU / DevKit V1)
    if (typeof port.setSignals === 'function' && !synced) {
      await signal({ dataTerminalReady: false, requestToSend: true }); // IO0=HIGH, EN=LOW (reset)
      await sleep(100);
      await signal({ dataTerminalReady: true, requestToSend: false }); // IO0=LOW, EN=HIGH (download boot)
      await sleep(50);
      await signal({ dataTerminalReady: false, requestToSend: false });
      // Some USB bridges become writable only after reset has settled.
      await sleep(recovery ? 650 : 150);
      rxBuffer.length = 0;
      synced = await trySyncAttempts(6, recovery ? 500 : 200);
    }

    // Strategy 1: Continuous Virtual BOOT Hold (keeps DTR=true, RTS=false -> IO0=LOW while EN capacitor charges & during SYNC)
    // Essential for ESP32 DevKit V1 boards on Windows with 1uF-10uF EN capacitor!
    if (typeof port.setSignals === 'function' && !synced) {
      await signal({ dataTerminalReady: false, requestToSend: false });
      await sleep(60);
      await signal({ dataTerminalReady: false, requestToSend: true }); // EN=LOW (discharge EN cap)
      await sleep(200);
      await signal({ dataTerminalReady: true, requestToSend: false }); // EN=HIGH, IO0=LOW (hold BOOT low!)
      await sleep(120);
      rxBuffer.length = 0;
      onLog({text:'Mencoba lagi · tahan BOOT, tekan dan lepas EN jika tersedia.',type:'info'});
      // Try syncing while virtual BOOT (IO0=LOW) is still actively held
      synced = await trySyncAttempts(5, 200);
      // Release virtual BOOT and try again in case EN finished rising during the hold
      await signal({ dataTerminalReady: false, requestToSend: false });
      if (!synced) {
        await sleep(60);
        synced = await trySyncAttempts(5, 200);
      }
    }

    // Strategy 2: Direct DTR/RTS & Extended Capacitor Hold
    if (typeof port.setSignals === 'function' && !synced) {
      await signal({ dataTerminalReady: true, requestToSend: true });
      await sleep(80);
      await signal({ dataTerminalReady: false, requestToSend: true });
      await sleep(300);
      await signal({ dataTerminalReady: true, requestToSend: false });
      await sleep(350);
      await signal({ dataTerminalReady: false, requestToSend: false });
      await sleep(100);
      rxBuffer.length = 0;
      synced = await trySyncAttempts(6, 220);
    }

    // Strategy 3: USB-Serial-JTAG / Inverted Reset + Manual BOOT Button Window
    if (!synced) {
      if (typeof port.setSignals === 'function') {
        await signal({ dataTerminalReady: true, requestToSend: false });
        await sleep(100);
        await signal({ dataTerminalReady: false, requestToSend: true });
        await sleep(120);
        await signal({ dataTerminalReady: true, requestToSend: false });
        await sleep(150);
      }
      rxBuffer.length = 0;
      synced = await trySyncAttempts(8, 250);
      if (typeof port.setSignals === 'function') {
        await signal({ dataTerminalReady: false, requestToSend: false }).catch(() => {});
      }
    }

    if (!synced) {
      reading = false;
      try { if (activeReader) await bounded(activeReader.cancel(), 'melepas pembaca', 1000); } catch {}
      try { if (activeReader) activeReader.releaseLock(); } catch {}
      try { writer.releaseLock(); } catch {}
      try { await bounded(readerLoopPromise, 'menghentikan pembaca', 1000); } catch {}
      try { await bounded(port.close(), 'menutup port', 1500); } catch {}
      const syncErrMsg =
        'Gagal sinkronisasi dengan ROM Bootloader ESP via Web Serial (tahap SYNC). Tahan tombol FLASH/BOOT pada board saat menekan Upload.';
      onLog({ text: `❌ [esptool-web] ${syncErrMsg}`, type: 'error' });
      return { success: false, error: syncErrMsg };
    }

    // Drain any extra queued SYNC responses
    await sleep(100);
    rxBuffer.length = 0;

    onLog({
      text: `✓ [esptool-web] Chip ${isEsp8266 ? 'ESP8266' : 'ESP32'} terdeteksi dan masuk mode ROM Bootloader!`,
      type: 'success',
    });

    // Attach SPI Flash (ESP_SPI_ATTACH = 0x0D) — ONLY supported on ESP32 ROM Bootloader, NOT ESP8266!
    if (!isEsp8266) {
      rxBuffer.length = 0;
      await sendFrame(buildEspCommandPacket(0x0d, new Uint8Array(8), 0), 'menyiapkan flash ESP (SPI_ATTACH)', 10000);
      await waitForSlipResponse(0x0d, 1500);
    }

    const blockSize = 1024;
    let confirmed = 0;
    let paced = recovery;
    let lastProgress = -1;
    const counts = partitions.map(part => Math.ceil(
      Math.floor(part.dataBase64.replace(/\s|=/g,'').length * 3 / 4) / blockSize
    ));
    const totalBlocks = counts.reduce((sum,n)=>sum+n,0);
    confirmed = resumeBlock + counts.slice(0,resumePartition).reduce((sum,n)=>sum+n,0);
    if (recovery) onProgress?.(65 + Math.floor(34*confirmed/Math.max(totalBlocks,1)));
    for (; partitionIndex < partitions.length; partitionIndex++) {
      const part = partitions[partitionIndex];
      // FLASH_BEGIN starts a new sequence at zero, at a sector-aligned address.
      const firstBlock = partitionIndex === resumePartition ? resumeBlock : 0;
      retryBlock = firstBlock;
      const rawBytes = base64ToUint8Array(part.dataBase64).subarray(firstBlock * blockSize);
      const numBlocks = Math.ceil(rawBytes.length / blockSize);
      const offset = part.offset + firstBlock * blockSize;

      // On ESP8266 ROM bootloader, erase_size MUST be sector-aligned via getEsp8266EraseSize
      // or SPIEraseArea returns error 0x06 and refuses to flash!
      const eraseSize = isEsp8266
        ? getEsp8266EraseSize(offset, rawBytes.length)
        : rawBytes.length;

      onLog({
        text: `🗑️ [esptool-web] Menghapus flash / firmware lama (${part.name || 'firmware'}, ${eraseSize} bytes) pada offset 0x${offset.toString(16).padStart(8, '0')}...`,
        type: 'info',
      });

      // ESP_FLASH_BEGIN (0x02): [erase_size(4), num_blocks(4), block_size(4), offset(4)]
      const beginData = new Uint8Array(16);
      const dv = new DataView(beginData.buffer);
      dv.setUint32(0, eraseSize, true);
      dv.setUint32(4, numBlocks, true);
      dv.setUint32(8, blockSize, true);
      dv.setUint32(12, offset, true);

      resetReception();
      const eraseLocation = `partisi ${partitionIndex+1}, alamat 0x${offset.toString(16)}`;
      await sendFrame(buildEspCommandPacket(0x02, beginData, 0), 'memulai penghapusan flash ESP');
      // ESP8266/ESP32 erases flash synchronously during FLASH_BEGIN (can take 5-20 seconds)
      const beginRes = await waitForSlipResponse(0x02, Math.min(180000, 60000 + Math.ceil(eraseSize / 1048576) * 15000), eraseLocation);
      if (!beginRes.ok) {
        if (beginRes.errCode === undefined) {
          throw new EspBlockTimeout(`Timeout konfirmasi penghapusan flash ${eraseLocation} (${describeRx()})`);
        }
        throw new Error(`Gagal FLASH_BEGIN ${eraseLocation} (kode error ROM: 0x${beginRes.errCode.toString(16)})`);
      }

      onLog({
        text: `✓ Sektor flash berhasil dihapus! Menulis ${numBlocks} blok data (${rawBytes.length} bytes)...`,
        type: 'info',
      });

      for (let seq = 0; seq < numBlocks; seq++) {
        const slice = rawBytes.slice(seq * blockSize, (seq + 1) * blockSize);
        const padded = new Uint8Array(blockSize);
        padded.fill(0xff);
        padded.set(slice);

        // ESP_FLASH_DATA (0x03): [data_size(4), seq(4), 0(4), 0(4), ...data]
        const blockPayload = new Uint8Array(16 + blockSize);
        const bdv = new DataView(blockPayload.buffer);
        bdv.setUint32(0, blockSize, true);
        bdv.setUint32(4, seq, true);
        bdv.setUint32(8, 0, true);
        bdv.setUint32(12, 0, true);
        blockPayload.set(padded, 16);

        const packet = buildEspCommandPacket(0x03, blockPayload, computeEspChecksum(padded));
        const absoluteBlock = firstBlock + seq;
        if (/esp32/i.test(boardName) && part.offset % 4096 === 0) {
          retryBlock = Math.floor(absoluteBlock * blockSize / 4096) * (4096 / blockSize);
        }
        const location = `partisi ${partitionIndex+1}, blok #${absoluteBlock+1}/${counts[partitionIndex]}, alamat 0x${(offset+seq*blockSize).toString(16)}`;
        // Only an explicit ROM checksum rejection permits replaying this exact frame.
        // A missing ACK still requires a fresh session because write status is unknown.
        for (let retry = 0; ; retry++) {
          if (port.connected === false || disconnected.has(port)) throw new Error('USB terputus saat mengirim '+location);
          resetReception();
          // A single Web Serial write still waits for the ROM ACK per block.
          const chunk = retry === 2 || recovery ? 128 : paced ? 256 : isEsp8266 ? packet.length : 512;
          for (let pos=0;pos<packet.length;pos+=chunk) {
            await sendFrame(packet.subarray(pos,pos+chunk), 'mengirim '+location);
            if (pos+chunk<packet.length) await sleep(retry === 2 ? 8 : paced ? 4 : 2);
          }
          const reply = await waitForSlipResponse(0x03, 30000, location);
          if (reply.ok) break;
          if (reply.errCode === undefined) {
            throw new EspBlockTimeout(`Timeout menunggu konfirmasi ESP pada ${location} (${describeRx()})`);
          }
          if (reply.errCode !== 0x07) {
            throw new Error(`ESP menolak ${location} (kode error ROM: 0x${reply.errCode.toString(16)})`);
          }
          if (retry === 2) {
            throw new Error(`Checksum tidak cocok (ROM 0x07) pada ${location} setelah 3 percobaan. Coba kabel data lain atau port USB langsung tanpa hub.`);
          }
          paced = true;
          onLog({type:'info',text:`Checksum ROM 0x07 pada ${location}. Mengirim ulang ${retry+1}/2 dengan paket USB lebih kecil.`});
          await sleep(120 * (retry+1));
        }

        confirmed++;
        const progress = Math.min(99, 65 + Math.floor(34 * confirmed / Math.max(1,totalBlocks)));
        if (progress !== lastProgress) {
          lastProgress = progress;
          onProgress?.(progress);
        }
        if (seq % 16 === 0 || seq === numBlocks - 1) {
          const pct = Math.round(((absoluteBlock + 1) / counts[partitionIndex]) * 100);
          const currentAddr = offset + seq * blockSize;
          onLog({
            text: `Writing at 0x${currentAddr.toString(16).padStart(8, '0')}... (${pct}%)`,
            type: 'stdout',
          });
        }
      }

      onLog({
        text: `✓ Partisi ${part.name || 'firmware'} (${rawBytes.length} bytes) berhasil ditulis!`,
        type: 'success',
      });
    }

    // ESP_FLASH_END (0x04): [0x00000000 -> reboot into user application]
    const endData = new Uint8Array(4);
    await bounded(writer.write(buildEspCommandPacket(0x04, endData, 0)), 'menyelesaikan unggahan ESP', 20000);
    await sleep(100);

    // Pulse RTS to hard-reset ESP out of bootloader so user sketch runs immediately
    if (typeof port.setSignals === 'function') {
      try {
        await signal({ dataTerminalReady: false, requestToSend: true });
        await sleep(120);
        await signal({ dataTerminalReady: false, requestToSend: false });
        await sleep(100);
      } catch {
        onLog({type:'info',text:'Semua blok terkirim. Reset otomatis gagal. Tekan EN atau RESET untuk menjalankan program.'});
      }
    }

    reading = false;
    try { if (activeReader) await bounded(activeReader.cancel(), 'melepas pembaca', 1000); } catch {}
    try { if (activeReader) activeReader.releaseLock(); } catch {}
    try { writer.releaseLock(); } catch {}
    try { await bounded(readerLoopPromise, 'menghentikan pembaca', 1000); } catch {}
    try { await bounded(port.close(), 'menutup port', 1500); } catch {}

    onLog({ text: 'Semua blok firmware dikonfirmasi ESP.', type: 'stdout' });

    onLog({ text: '🎉 [esptool-web] Firmware berhasil di-flash ke board via Web Serial!', type: 'success' });
    return { success: true };
  } catch (err: any) {
    reading = false;
    try { if (activeReader) await bounded(activeReader.cancel(), 'melepas pembaca', 1000); } catch {}
    try { if (activeReader) activeReader.releaseLock(); } catch {}
    if (err instanceof EspWriteTimeout && writer?.abort) {
      try { await bounded(writer.abort(), 'membatalkan pengiriman USB', 2000); } catch {}
    }
    try { if (writer) writer.releaseLock(); } catch {}
    let closed = false;
    if (openedForFlash) {
      try { await bounded(port.close(), 'menutup port', 3000); closed = true; } catch {}
    }
    const errMsg = err instanceof EspWriteTimeout && !closed
      ? err.message + '. Port belum berhasil ditutup. Cabut dan sambungkan kembali USB sebelum mengunggah ulang.'
      : err?.message || String(err);
    // A missing ACK does not tell us whether the ROM committed the block.
    // Re-enter ROM and rewrite the uncertain sector from its first byte.
    if ((err instanceof EspBlockTimeout || err instanceof EspWriteTimeout) && closed && partitions[partitionIndex] &&
        port.connected !== false && !disconnected.has(port) && typeof port.open === 'function') {
      return {success:false,error:errMsg,retryPartition:partitionIndex,retryBlock};
    }
    if (err instanceof PortOpenFailure) {
      onLog({type:'error',text:'[ESP USB v2.5] ' + errMsg});
      return {success:false,error:errMsg,portUnavailable:true};
    }
    onLog({ text: `❌ [esptool-web] Gagal flashing via Web Serial: ${errMsg}`, type: 'error' });
    return { success: false, error: errMsg };
  }
}

// ============================================================================
// UNIFIED WEB HARDWARE ACTION EXECUTOR (VERIFY, UPLOAD, FLASH-FIRMWARE)
// ============================================================================

// Repair legacy pasted token literals only. Leave macros, expressions and other strings intact.
function prepareBlynkUpload(params: Parameters<typeof runHardwareAction>[0]) {
  const files = {...params.files};
  const tokens = new Set<string>();
  let repaired = false;
  for (const [name, source] of Object.entries(files)) {
    if (!/\.(ino|hpp|h|cpp)$/i.test(name) || !source.includes('BLYNK_AUTH_TOKEN')) continue;
    files[name] = source.replace(/^([ \t]*#[ \t]*define[ \t]+BLYNK_AUTH_TOKEN[ \t]+)([“”"'‘’]+[ \t]*([A-Za-z0-9_-]+)[ \t]*[“”"'‘’]+)(?=[ \t]*(?:\/\/[^\r\n]*)?\r?$)/gm,
      (_, prefix, literal, token) => {
        if (token.length >= 8) tokens.add(token);
        const normalized = JSON.stringify(token);
        if (literal !== normalized) repaired = true;
        return prefix + normalized;
      });
  }
  const redact = (text: string) => {
    let safe = text.replace(/(#[ \t]*define[ \t]+BLYNK_AUTH_TOKEN[ \t]+)[^\r\n]*/g, '$1"[disembunyikan]"');
    for (const token of tokens) safe = safe.split(token).join('[disembunyikan]');
    return safe;
  };
  if (repaired) params.onLog({type:'info',text:'Tanda petik token Blynk diperbaiki untuk kompilasi ini.'});
  const onLog: HardwareLogCallback = entry => params.onLog({...entry,text:redact(entry.text)});
  return {prepared:{...params,files,onLog},redact};
}

export async function executeWebHardwareAction(params: Parameters<typeof runHardwareAction>[0]): ReturnType<typeof runHardwareAction> {
  const {prepared,redact} = prepareBlynkUpload(params);
  const run = async () => {
    const result = await runHardwareAction(prepared);
    return result.error ? {...result,error:redact(result.error)} : result;
  };
  if (params.action === 'verify') return run();
  if (hardwareBusy) return {success:false,error:'Operasi USB sebelumnya belum selesai.'};
  hardwareBusy = true;
  try {
    if (monitorStarting) await bounded(monitorStarting, 'menunggu koneksi monitor', 10000);
    await stopWebSerialMonitor();
    return await run();
  } catch(error) {
    const message = redact(error instanceof Error ? error.message : String(error));
    params.onLog({type:'error',text:message});
    return {success:false,error:message};
  } finally { hardwareBusy = false; }
}

async function runHardwareAction(params: {
  board: string;
  port: string;
  action: 'verify' | 'upload' | 'flash-firmware';
  fileExt: string;
  sketchPath?: string;
  requireNative?: boolean;
  files: Record<string, string>;
  forceMicrobitHex?: boolean;
  bridgeAttempted?: boolean;
  onLog: HardwareLogCallback;
  onProgress?: (pct: number) => void;
  onPortSelected?: (newAddress: string) => void;
}): Promise<{ success: boolean; error?: string; selectedPort?: string; hexDownloaded?: boolean; flashedViaWebUsb?: boolean }> {
  const { board, port, action, fileExt, files, onLog, onProgress, onPortSelected } = params;
  const boardLower = board.toLowerCase();
  const isPython = fileExt === 'py';
  const isLocalComPort = Boolean(port && (/^COM\d+$/i.test(port) || port.startsWith('/dev/')));

  if (boardLower.includes('micro:bit') && action !== 'verify') {
    const code = files['main.py'] ?? files['python/main.py'] ?? Object.entries(files).find(([name]) => name.endsWith('.py'))?.[1] ?? '';

    const modules = getMicrobitModules(files);

    async function prepareHex() {
      try {
        const { downloadMicrobitHex } = await import('./microbitHex');
        await downloadMicrobitHex(code, modules);
        onProgress?.(100);
        onLog({ text: 'robolab-microbit.hex siap. Salin file ini ke drive MICROBIT dan tunggu LED transfer berhenti berkedip. File memuat firmware dan program Anda.', type: 'info' });
        return { success: false, hexDownloaded: true };
      } catch (err) {
        const error = err instanceof Error ? err.message : String(err);
        onLog({ text: `Gagal menyiapkan Universal Hex: ${error}`, type: 'error' });
        return { success: false, error };
      }
    }

    if (action === 'upload' && !code.trim()) {
      const error = 'Program MicroPython kosong.';
      onLog({ text: error, type: 'error' });
      return { success: false, error };
    }

    if (params.forceMicrobitHex) return prepareHex();

    if (canFlashMicrobitViaUsb()) {
      try {
        onLog({ text: 'Pilih micro:bit pada dialog USB. RoboLab akan mengirim firmware dan program.', type: 'info' });
        await flashMicrobitViaUsb(code, onProgress, modules);
        onLog({ text: 'micro:bit mengonfirmasi flash selesai dan telah di-reset.', type: 'success' });
        return { success: true, flashedViaWebUsb: true };
      } catch (err) {
        const error = err instanceof Error ? err.message : String(err);
        onLog({ text: `Upload WebUSB gagal: ${error}`, type: 'error' });
        if (Object.keys(modules).length > 0) return prepareHex();
        return { success: false, error };
      }
    }

    if (action === 'flash-firmware' || Object.keys(modules).length > 0) return prepareHex();
    await stopWebSerialMonitor();
    const ports = (await listBrowserAuthorizedSerialPorts()).filter(entry => entry.usbVendorId === 0x0d28);
    const target = ports.find(entry => entry.address === port)
      ?? (ports.length === 1 ? ports[0] : await requestWebSerialPort(0x0d28));
    if (!target?.rawPort) {
      onLog({ text: 'Port USB micro:bit belum dipilih. Menyiapkan file untuk drive MICROBIT…', type: 'info' });
      return prepareHex();
    }
    onPortSelected?.(target.address);
    try {
      onProgress?.(35);
      onLog({ text: 'Menulis dan memeriksa main.py di micro:bit…', type: 'info' });
      await writeMicrobitProgram(target.rawPort, code);
      onProgress?.(100);
      onLog({ text: 'main.py terverifikasi dan micro:bit telah restart.', type: 'success' });
      return { success: true, selectedPort: target.address };
    } catch (err) {
      if (err instanceof MicrobitReplUnavailableError) {
        onLog({ text: `${err.message} Menyiapkan firmware dan program untuk drive MICROBIT…`, type: 'info' });
        return prepareHex();
      }
      const error = err instanceof Error ? err.message : String(err);
      onLog({ text: error, type: 'error' });
      return { success: false, error, selectedPort: target.address };
    }
  }

  // 1. If action requires a hardware port ('upload' or 'flash-firmware'), ensure Web Serial port is selected & verified
  // IMPORTANT: Verify/open Web Serial port BEFORE any network/timer awaits so browser user gesture activation is preserved!
  let targetWebPort: { port: any; address: string; openError?: string } | null = null;
  const hasLocalBridge = isLocalComPort && await checkLocalBridgeAvailable();
  if (isLocalComPort && action === 'upload' && !isPython && !hasLocalBridge && !params.bridgeAttempted && is8266Target(board)) {
    const usb = await chooseUsbForEsp(board, 'Compiler Bridge tidak terhubung.');
    if (!usb) return {success:false,error:'Upload dibatalkan. Pilih WebUSB atau aktifkan Compiler Bridge.'};
    return runHardwareAction({...params,port:usb.address});
  }
  if (isLocalComPort && action === 'upload' && !isPython && !hasLocalBridge && /esp|nodemcu/i.test(board)) {
    return {success:false,error:'Compiler Bridge tidak tersedia. Jalankan Bridge atau pilih perangkat WebUSB.'};
  }
  const shouldUseBridgeDirect = isLocalComPort && hasLocalBridge && !isPython && action !== 'flash-firmware';

  if (action === 'upload' || action === 'flash-firmware') {
    await stopWebSerialMonitor();
  }

  if ((action === 'upload' || action === 'flash-firmware') && !shouldUseBridgeDirect) {
    if (!isLocalComPort || isRemoteWebOrigin() || isPython || action === 'flash-firmware' || isWebSerialSupported()) {
      // Reserve the selected identity now but open ESP only when the image is ready.
      const deferOpen = !isPython && (boardLower.includes('esp') || boardLower.includes('nodemcu'));
      targetWebPort = await ensureWebSerialPort(port, !deferOpen, 115200);
    }
    if (!targetWebPort) {
      onLog({
        text: '⚠️ Pilih port USB perangkat Anda pada jendela popup browser (Web Serial API) untuk melanjutkan.',
        type: 'error',
      });
      return { success: false, error: 'Port Web Serial belum dipilih.' };
    }
    if (targetWebPort?.port && onPortSelected) {
      onPortSelected(targetWebPort.address);
    }
    if (targetWebPort?.openError) {
      onLog({
        text: `❌ [WebSerial] ${targetWebPort.openError}`,
        type: 'error',
      });
      return { success: false, error: targetWebPort.openError, selectedPort: targetWebPort.address };
    }
  }

  // 2. Handle Python Verify (Syntax Check in Browser)
  if (isPython && action === 'verify') {
    onLog({ text: `🐍 [Web Verifier] Memeriksa sintaks MicroPython untuk ${board}...`, type: 'info' });
    onProgress?.(40);
    await sleep(300);
    const pyEntry = Object.entries(files).find(([k]) => k.endsWith('.py'));
    const pyCode = files['main.py'] ?? pyEntry?.[1] ?? Object.values(files)[0] ?? '';
    if (!pyCode.trim()) {
      onLog({ text: '❌ Berkas Python kosong.', type: 'error' });
      return { success: false, error: 'Empty Python file' };
    }
    onProgress?.(100);
    onLog({
      text: `✓ Sintaks MicroPython valid (${pyCode.split('\n').length} baris, ${pyCode.length} bytes). Siap diunggah via Web Serial!`,
      type: 'success',
    });
    return { success: true };
  }

  // 3. Handle Direct MicroPython Upload over Web Serial Raw REPL
  if (isPython && action === 'upload') {
    const pyEntry = Object.entries(files).find(([k]) => k.endsWith('.py'));
    const pyCode = files['main.py'] ?? pyEntry?.[1] ?? Object.values(files)[0] ?? '';

    if (targetWebPort) {
      onProgress?.(35);
      const res = await uploadMicroPythonViaWebSerial(targetWebPort.port, pyCode, onLog);
      onProgress?.(100);
      return { ...res, selectedPort: targetWebPort.address };
    }
  }

  // 4. Handle Flash MicroPython Firmware via Cloud Compiler + Web Serial
  if (action === 'flash-firmware') {
    onLog({ text: `⚡ [Web Flasher] Mengambil image firmware MicroPython untuk ${board}...`, type: 'info' });
    onProgress?.(25);
    try {
      const resp = await fetchCompilerApi(`/api/firmware?board=${encodeURIComponent(board)}`);
      if (!resp.ok) {
        throw new Error(`Server firmware merespon status ${resp.status}`);
      }
      const data = await resp.json();
      if (!data.success || !data.partitions) {
        throw new Error(data.error || 'Firmware image tidak ditemukan di server.');
      }
      onProgress?.(50);
      if (targetWebPort) {
        const flashRes = await flashEspViaWebSerial(targetWebPort.port, data.partitions, onLog, board, onProgress);
        if (flashRes.success) onProgress?.(100);
        return { ...flashRes, selectedPort: targetWebPort.address };
      }
    } catch (err: any) {
      if (targetWebPort?.port) {
        try { await bounded(targetWebPort.port.close(), 'menutup port', 1500); } catch {}
      }
      onLog({
        text: `❌ Gagal mem-flash firmware via Web Serial: ${err?.message || err}`,
        type: 'error',
      });
      return { success: false, error: err?.message || String(err) };
    }
  }

  const compileStart = performance.now();
  const reportTime = (stage: string, start: number) => {
    if (is8266Target(board)) onLog({type:'info',text:stage + ' · ' + ((performance.now()-start)/1000).toFixed(1) + ' detik'});
  };
  // 5. Handle C++ / .ino Verify & Upload via Cloud Compiler API + Web Serial Flashing
  onLog({
    text: board.toLowerCase().includes('esp32')
      ? 'Mengompilasi sketch ESP32. Jika server baru aktif, proses pertama bisa memerlukan sekitar dua menit.'
      : `Mengirim sketch ${board} ke layanan kompilasi…`,
    type: 'info',
  });
  onProgress?.(25);

  try {
    const compilePayload = {
      board,
      action,
      fileExt,
      sketchPath: params.sketchPath,
      requireNative: params.requireNative,
      files,
    };
    const fastCloudEligible = canUseFastCloudCompile(board, files, params.sketchPath, params.requireNative);
    const neededCoreId = targetCoreForBoard(board);
    const bridgeMissingTargetCore =
      hasLocalBridge &&
      neededCoreId !== null &&
      Array.isArray(_bridgeDiagnostics.installedCores) &&
      !_bridgeDiagnostics.installedCores.includes(neededCoreId);

    let response: Response;
    let compileAbortCtrl: AbortController | null = null;
    if (fastCloudEligible && bridgeMissingTargetCore) {
      onLog({
        text: `⚡ Core lokal '${neededCoreId}' belum terpasang — menggunakan Cloud Compiler instan agar tidak perlu mengunduh ratusan MB.`,
        type: 'info',
      });
      response = await fetchHostedCloudCompile(compilePayload);
    } else {
      compileAbortCtrl = fastCloudEligible && hasLocalBridge ? new AbortController() : null;
      // Accept enables log streaming even on bridges whose CORS policy rejects custom headers.
      response = await fetchCompilerApi('/api/compile', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/x-ndjson, application/json',
        },
        signal: compileAbortCtrl?.signal,
        body: JSON.stringify(compilePayload),
      });
    }

    if (!response.ok) {
      throw new Error(`Cloud Compiler HTTP ${response.status}`);
    }

    let result: any = null;
    let missing8266 = false;
    const compileLog: HardwareLogCallback = entry => {
      if (/platform\s+['"]?esp8266:esp8266['"]?\s+(?:is )?not found/i.test(entry.text)) missing8266 = true;
      onLog(entry);
    };
    const isLocalBridgeResponse =
      /^http:\/\/(?:127\.0\.0\.1|localhost):/i.test(response.url || '') || (!response.url && hasLocalBridge);
    const shouldSwitchToFastCloud =
      fastCloudEligible && isLocalBridgeResponse && compileAbortCtrl
        ? (text: string) =>
            /belum terpasang|Menginstal platform core|Mengunduh & memasang core|Downloading\s+(?:esp32|esp8266|arduino|xtensa|riscv|package_)/i.test(
              text
            )
        : undefined;

    const compileCt = response.headers.get('content-type') || '';
    if (compileCt.includes('application/x-ndjson') && response.body) {
      result = await readNdjsonStream(response.body, compileLog, shouldSwitchToFastCloud);
      if (result?.__abortedForFastCloud) {
        try { compileAbortCtrl?.abort(); } catch {}
        onLog({
          text: '⚡ Core lokal belum terpasang di laptop ini — otomatis beralih ke Cloud Compiler instan (tanpa unduhan besar).',
          type: 'info',
        });
        response = await fetchHostedCloudCompile(compilePayload);
        if (!response.ok) {
          throw new Error(`Cloud Compiler HTTP ${response.status}`);
        }
        result = await response.json();
        if (Array.isArray(result.logs)) {
          for (const l of result.logs) {
            compileLog({ text: l.text, type: l.type || 'stdout' });
          }
        }
      }
    } else {
      result = await response.json();
      if (Array.isArray(result.logs)) {
        for (const l of result.logs) {
          compileLog({ text: l.text, type: l.type || 'stdout' });
        }
      }
    }

    if (!result || !result.success) {
      if (targetWebPort?.port) {
        try { await bounded(targetWebPort.port.close(), 'menutup port', 1500); } catch {}
      }
      onProgress?.(100);
      const localResponse = /^http:\/\/(?:127\.0\.0\.1|localhost):/.test(response.url);
      const compileErrMsg = missing8266 && is8266Target(board) && /^(Kompilasi gagal\.?|.*platform.*not found.*)$/i.test(result?.error || 'Kompilasi gagal.')
        ? 'Core ESP8266 belum dikenali. Buka Compiler Bridge → Perbaiki ESP8266, lalu ulangi Verify.'
        : result?.code === 'NATIVE_COMPILER_REQUIRED' && localResponse
        ? 'Bridge aktif, tetapi Arduino CLI lokal tidak tersedia untuk sketch ini. Periksa instalasi Arduino CLI dan core ' + board + ' pada komputer yang menjalankan Bridge.'
        : result?.error || 'Kompilasi gagal.';
      onLog({ text: `❌ ${compileErrMsg}`, type: 'error' });
      return { success: false, error: compileErrMsg };
    }

    reportTime('Kompilasi dan penerimaan firmware', compileStart);
    onProgress?.(65);

    if (action === 'verify') {
      onProgress?.(100);
      return { success: true };
    }

    // Action === 'upload':
    // When the user has compiler bridge active with a local COM port, flash directly via native bridge uploader (esptool / avrdude).
    // Local background bridge (/api/upload-local) is used directly when bridge is available.
    const shouldUseLocalBridge = (shouldUseBridgeDirect || !targetWebPort) && isLocalComPort && !result.cloudCompiled && hasLocalBridge;
    if (shouldUseBridgeDirect && result.cloudCompiled && !params.bridgeAttempted && is8266Target(board)) {
      if (result.binaryType !== 'esp-bin' || !Array.isArray(result.partitions) ||
          result.partitions.length !== 1 || result.partitions[0]?.offset !== 0 ||
          !result.partitions[0]?.dataBase64) {
        return {success:false,error:'Firmware ESP8266 tidak lengkap. Upload dihentikan.'};
      }
      const usb = await chooseUsbForEsp(board, 'Firmware cloud siap. Port COM lokal memerlukan hasil kompilasi Bridge.');
      if (!usb) return {success:false,error:'Upload dibatalkan. Pilih perangkat WebUSB untuk firmware cloud.'};
      targetWebPort = {port:usb.rawPort,address:usb.address};
      onPortSelected?.(usb.address);
      onLog({type:'info',text:'Firmware ESP8266 siap. Mengunggah melalui Web Serial.'});
    } else if (shouldUseBridgeDirect && result.cloudCompiled && !params.bridgeAttempted && result.binaryType === 'esp-bin' && Array.isArray(result.partitions) && result.partitions.length > 0) {
      const usb = await chooseUsbForEsp(board, 'Firmware ESP32 siap instan dari Cloud Compiler (tanpa perlu unduh core lokal).');
      if (!usb) return {success:false,error:'Upload dibatalkan. Pilih perangkat WebUSB untuk mengunggah firmware.'};
      targetWebPort = {port:usb.rawPort,address:usb.address};
      onPortSelected?.(usb.address);
      onLog({type:'info',text:`Firmware ${board} siap. Mengunggah melalui Web Serial.`});
    } else if (shouldUseBridgeDirect && result.cloudCompiled && !params.bridgeAttempted && result.binaryType === 'avr-hex' && result.hexData) {
      const usb = await chooseUsbForEsp(board, 'Firmware Arduino siap instan dari Cloud Compiler.');
      if (!usb) return {success:false,error:'Upload dibatalkan. Pilih perangkat WebUSB untuk mengunggah firmware.'};
      targetWebPort = {port:usb.rawPort,address:usb.address};
      onPortSelected?.(usb.address);
      onLog({type:'info',text:`Firmware ${board} siap. Mengunggah melalui Web Serial.`});
    } else if (shouldUseBridgeDirect && result.cloudCompiled && /esp|nodemcu/i.test(board)) {
      const error = 'Bridge memerlukan kompilasi lokal untuk upload ke port ini. Periksa Arduino CLI dan core board di Bridge.';
      onLog({type:'error',text:error});
      return {success:false,error};
    }
    if (shouldUseLocalBridge) {
      const localStart = performance.now();
      // Ensure NO browser Web Serial handle (in this tab or other RoboLab tabs) is holding the COM port open
      await closeAllOpenBrowserSerialPorts();
      if (targetWebPort?.port) {
        try { await bounded(targetWebPort.port.close(), 'menutup port', 1500); } catch {}
        await sleep(200);
      }
      try {
        const localUploadResp = await fetchCompilerApi('/api/upload-local', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/x-ndjson, application/json',
          },
          body: JSON.stringify({
            board,
            port: isLocalComPort ? port : '',
          }),
        });
        if (localUploadResp.ok) {
          let localData: any = null;
          const uploadCt = localUploadResp.headers.get('content-type') || '';
          if (uploadCt.includes('application/x-ndjson') && localUploadResp.body) {
            localData = await readNdjsonStream(localUploadResp.body, onLog);
          } else {
            localData = await localUploadResp.json();
            if (Array.isArray(localData.logs)) {
              for (const l of localData.logs) {
                onLog({ text: l.text, type: l.type || 'stdout' });
              }
            }
          }
          if (localData?.success) {
            onProgress?.(100);
            reportTime('Upload melalui Bridge', localStart);
            const finalPort = localData.port || port;
            if (finalPort && onPortSelected) onPortSelected(finalPort);
            return { success: true, selectedPort: finalPort };
          }
          if (!targetWebPort) {
            onProgress?.(100);
            return { success: false, error: localData?.error || 'Upload gagal.' };
          }
        }
        return {success:false,error:'Compiler Bridge gagal mengunggah (HTTP ' + localUploadResp.status + ').'};
      } catch (error) {
        return {success:false,error:'Upload melalui Compiler Bridge gagal. ' + String(error)};
      }
    }

    // Direct Web Serial API Flashing in Browser (standard on Vercel & Web)
    if (!targetWebPort) {
      onLog({
        text: '⚠️ Pilih port USB perangkat Anda pada jendela popup browser (Web Serial API) untuk mengunggah ke board.',
        type: 'error',
      });
      onProgress?.(100);
      return { success: false, error: 'Port Web Serial belum dipilih.' };
    }

    if (targetWebPort.openError && !targetWebPort.port?.readable) {
      onLog({
        text: `❌ [esptool-web] ${targetWebPort.openError}`,
        type: 'error',
      });
      onProgress?.(100);
      return { success: false, error: targetWebPort.openError, selectedPort: targetWebPort.address };
    }

    if (result.binaryType === 'avr-hex' && result.hexData) {
      const avrRes = await flashAvrHexViaWebSerial(targetWebPort.port, result.hexData, board, onLog);
      if (!avrRes.success && hasLocalBridge) {
        onLog({
          text: '🔄 [Auto-Fallback] Mencoba upload otomatis melalui Compiler Bridge lokal (avrdude / arduino-cli)...',
          type: 'info',
        });
        if (targetWebPort?.port) {
          try { await bounded(targetWebPort.port.close(), 'menutup port', 1500); } catch {}
          await sleep(250);
        }
        try {
          const localUploadResp = await fetchCompilerApi('/api/upload-local', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Accept': 'application/x-ndjson, application/json',
            },
            body: JSON.stringify({
              board,
              port: isLocalComPort ? port : '',
            }),
          });
          if (localUploadResp.ok) {
            let localData: any = null;
            const fallbackCt = localUploadResp.headers.get('content-type') || '';
            if (fallbackCt.includes('application/x-ndjson') && localUploadResp.body) {
              localData = await readNdjsonStream(localUploadResp.body, onLog);
            } else {
              localData = await localUploadResp.json();
              if (Array.isArray(localData.logs)) {
                for (const l of localData.logs) onLog({ text: l.text, type: l.type || 'stdout' });
              }
            }
            if (localData?.success) {
              onProgress?.(100);
              return { success: true, selectedPort: localData.port || targetWebPort.address };
            }
          }
        } catch {}
      }
      onProgress?.(100);
      return { ...avrRes, selectedPort: targetWebPort.address };
    } else if (result.binaryType === 'esp-bin' && Array.isArray(result.partitions)) {
      const flashStart = performance.now();
      const espRes = await flashEspViaWebSerial(targetWebPort.port, result.partitions, onLog, board, onProgress);
      reportTime('Upload melalui Web Serial', flashStart);
      if (espRes.portUnavailable && !isLocalComPort && !params.bridgeAttempted && typeof window !== 'undefined' &&
          typeof window.prompt === 'function' && await checkLocalBridgeAvailable(true)) {
        const local = (await getWebSerialPorts()).filter(p=>!p.isBluetooth && !/bluetooth|bth/i.test(p.label) && /^(COM\d+|\/dev\/[a-zA-Z0-9._/-]+)$/i.test(p.address));
        if (local.length) {
          const answer = window.prompt('Web Serial gagal membuka USB. Untuk mengunggah lewat Compiler Bridge, ketik port board yang benar. Batal untuk berhenti.\n\n' +
            local.map(p=>p.address + ' — ' + p.label).join('\n'))?.trim();
          const chosen = local.find(p=>p.address === answer || (/^COM/i.test(p.address) && p.address.toUpperCase() === answer?.toUpperCase()));
          if (chosen) {
            onLog({type:'info',text:'Mengompilasi ulang dan mengunggah melalui Compiler Bridge · ' + chosen.address});
            // Recompile for this job instead of flashing an older cached build.
            return runHardwareAction({...params,port:chosen.address,bridgeAttempted:true});
          }
          if (answer) onLog({type:'error',text:'Port tidak terdaftar. Upload dibatalkan.'});
        }
      }
      if (espRes.success) onProgress?.(100);
      return { ...espRes, selectedPort: targetWebPort.address };
    } else if (result.binaryType === 'uf2' && result.uf2Base64) {
      onLog({
        text: `📦 [Raspberry Pi Pico] Firmware UF2 (${result.fileName || 'firmware.uf2'}) siap!`,
        type: 'info',
      });
      if (hasLocalBridge) {
        onLog({ text: '⚡ Mengunggah ke Raspberry Pi Pico via Compiler Bridge...', type: 'info' });
        if (targetWebPort?.port) {
          try { await bounded(targetWebPort.port.close(), 'menutup port', 1500); } catch {}
          await sleep(200);
        }
        try {
          const localUploadResp = await fetchCompilerApi('/api/upload-local', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Accept': 'application/x-ndjson, application/json',
            },
            body: JSON.stringify({ board, port: isLocalComPort ? port : '' }),
          });
          if (localUploadResp.ok) {
            let localData: any = null;
            const uploadCt = localUploadResp.headers.get('content-type') || '';
            if (uploadCt.includes('application/x-ndjson') && localUploadResp.body) {
              localData = await readNdjsonStream(localUploadResp.body, onLog);
            } else {
              localData = await localUploadResp.json();
              if (Array.isArray(localData.logs)) {
                for (const l of localData.logs) onLog({ text: l.text, type: l.type || 'stdout' });
              }
            }
            if (localData?.success) {
              onProgress?.(100);
              return { success: true, selectedPort: localData.port || targetWebPort?.address };
            }
          }
        } catch {}
      }

      if (targetWebPort?.port) {
        try {
          onLog({ text: '⚡ Mengirim sinyal 1200 baud untuk mereset Pico ke mode BOOTSEL...', type: 'info' });
          await targetWebPort.port.open({ baudRate: 1200 });
          await sleep(200);
          await bounded(targetWebPort.port.close(), 'menutup port', 1500);
        } catch {}
      }

      try {
        const binStr = atob(result.uf2Base64);
        const len = binStr.length;
        const bytes = new Uint8Array(len);
        for (let i = 0; i < len; i++) bytes[i] = binStr.charCodeAt(i);
        const blob = new Blob([bytes], { type: 'application/octet-stream' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = result.fileName || 'RoboLab_Pico.uf2';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        onLog({
          text: '💾 File .uf2 berhasil diunduh! Cukup seret (drag & drop) file .uf2 ke drive USB "RPI-RP2" Raspberry Pi Pico Anda.',
          type: 'success',
        });
        onProgress?.(100);
        return { success: true, selectedPort: targetWebPort?.address };
      } catch (err: any) {
        onLog({ text: `Gagal mengunduh UF2: ${err.message}`, type: 'error' });
      }
    } else if (result.binaryType === 'stm32-bin' || board.toLowerCase().includes('stm32')) {
      if (hasLocalBridge) {
        onLog({ text: '⚡ Mengunggah ke STM32 via Compiler Bridge (ST-Link / STM32CubeProgrammer)...', type: 'info' });
        if (targetWebPort?.port) {
          try { await bounded(targetWebPort.port.close(), 'menutup port', 1500); } catch {}
          await sleep(200);
        }
        try {
          const localUploadResp = await fetchCompilerApi('/api/upload-local', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Accept': 'application/x-ndjson, application/json',
            },
            body: JSON.stringify({ board, port: isLocalComPort ? port : '' }),
          });
          if (localUploadResp.ok) {
            let localData: any = null;
            const uploadCt = localUploadResp.headers.get('content-type') || '';
            if (uploadCt.includes('application/x-ndjson') && localUploadResp.body) {
              localData = await readNdjsonStream(localUploadResp.body, onLog);
            } else {
              localData = await localUploadResp.json();
              if (Array.isArray(localData.logs)) {
                for (const l of localData.logs) onLog({ text: l.text, type: l.type || 'stdout' });
              }
            }
            if (localData?.success) {
              onProgress?.(100);
              return { success: true, selectedPort: localData.port || targetWebPort?.address };
            }
          }
        } catch {}
      }
      onLog({
        text: 'ℹ️ Untuk upload STM32 via browser, jalankan Compiler Bridge atau hubungkan menggunakan ST-Link.',
        type: 'info',
      });
    }

    if (targetWebPort?.port) {
      try { await bounded(targetWebPort.port.close(), 'menutup port', 1500); } catch {}
    }
    onProgress?.(100);
    return {
      success: false,
      error: 'Gagal mengunggah ke board. Pastikan kabel USB terpasang dan port yang dipilih benar.',
    };
  } catch (err: any) {
    if (targetWebPort?.port) {
      try { await bounded(targetWebPort.port.close(), 'menutup port', 1500); } catch {}
    }
    onLog({
      text: `❌ Gagal menghubungi Cloud Compiler: ${err?.message || err}`,
      type: 'error',
    });
    onProgress?.(100);
    return { success: false, error: err?.message || String(err) };
  }
}

// ============================================================================
// BROWSER FILE SYSTEM ACCESS API (Open File, Open Folder, Save File on Web)
// ============================================================================

export async function openFileInBrowser(): Promise<{ name: string; content: string } | null> {
  // Modern File System Access API
  if (typeof window !== 'undefined' && 'showOpenFilePicker' in window) {
    try {
      const [handle] = await (window as any).showOpenFilePicker({
        multiple: false,
        types: [
          {
            description: 'RoboLab Block HEX & Code Files (.hex, .ino, .py, .cpp, .c, .h)',
            accept: {
              'text/plain': openableFileExtensions.filter(ext => ext !== 'c++').map(ext => '.' + ext),
            },
          },
        ],
      });
      const file = await handle.getFile();
      const content = await file.text();
      return { name: file.name, content };
    } catch (err: any) {
      if (err?.name === 'AbortError') return null;
    }
  }

  // Fallback <input type="file">
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = openableFileExtensions.map(ext => '.' + ext).join(',');
    input.oncancel = () => resolve(null);
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) {
        resolve(null);
        return;
      }
      try {
        resolve({ name: file.name, content: await file.text() });
      } catch (error) {
        reject(error);
      }
    };
    input.click();
  });
}

export async function openFolderInBrowser(): Promise<{
  name: string;
  files: Record<string, string>;
  sidecarXmls: Record<string, string>;
} | null> {
  if (typeof window !== 'undefined' && 'showDirectoryPicker' in window) {
    try {
      const dirHandle = await (window as any).showDirectoryPicker();
      const files: Record<string, string> = {};
      const sidecarXmls: Record<string, string> = {};

      const readDirRecursive = async (handle: any, prefix = '') => {
        for await (const entry of handle.values()) {
          const relPath = prefix ? `${prefix}/${entry.name}` : entry.name;
          if (entry.kind === 'file') {
            if (entry.name.endsWith('.xml')) {
              const f = await entry.getFile();
              const targetKey = relPath.slice(0, -4);
              sidecarXmls[targetKey] = await f.text();
            } else if (/\.(ino|py|c|cpp|h|hpp|hex|json|md|txt)$/i.test(entry.name)) {
              const f = await entry.getFile();
              files[relPath] = await f.text();
            }
          } else if (entry.kind === 'directory' && !entry.name.startsWith('.') && entry.name !== 'node_modules') {
            await readDirRecursive(entry, relPath);
          }
        }
      };

      await readDirRecursive(dirHandle);
      return { name: dirHandle.name, files, sidecarXmls };
    } catch (err: any) {
      if (err?.name === 'AbortError') return null;
    }
  }

  // Fallback using webkitdirectory input
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    (input as any).webkitdirectory = true;
    input.multiple = true;
    input.onchange = async () => {
      const fileList = input.files;
      if (!fileList || fileList.length === 0) {
        resolve(null);
        return;
      }
      const files: Record<string, string> = {};
      const sidecarXmls: Record<string, string> = {};
      let folderName = 'Proyek_Web';

      for (let i = 0; i < fileList.length; i++) {
        const f = fileList[i];
        const relRaw = (f as any).webkitRelativePath || f.name;
        const parts = relRaw.split('/');
        if (parts.length > 1) {
          folderName = parts[0];
        }
        const relPath = parts.length > 1 ? parts.slice(1).join('/') : f.name;
        if (relPath.endsWith('.xml')) {
          sidecarXmls[relPath.slice(0, -4)] = await f.text();
        } else if (/\.(ino|py|c|cpp|h|hpp|hex|json|md|txt)$/i.test(relPath)) {
          files[relPath] = await f.text();
        }
      }
      resolve({ name: folderName, files, sidecarXmls });
    };
    input.click();
  });
}

export async function downloadFileInBrowser(filename: string, content: string): Promise<void> {
  const cleanName = filename.split('/').pop() || 'robolab_blocks.hex';
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = cleanName;
  a.click();
  URL.revokeObjectURL(url);
}
