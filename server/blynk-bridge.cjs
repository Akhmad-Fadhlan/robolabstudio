// ============================================================================
// RoboLab Studio — Real Blynk Cloud Hardware TCP Bridge
// Maintains a real Blynk Binary Protocol TCP connection (port 80) to
// blynk.cloud / regional Blynk servers (e.g., sgp1.blynk.cloud, fra1.blynk.cloud,
// ny3.blynk.cloud, lon1.blynk.cloud, blr1.blynk.cloud) so that the user's real
// Blynk IoT device turns ONLINE (isHardwareConnected = true) in Blynk Console
// and Mobile App, with bidirectional Virtual Pin synchronization.
// ============================================================================

const net = require('net');
const https = require('https');

const BLYNK_CMD_RESPONSE = 0;
const BLYNK_CMD_PING = 17;
const BLYNK_CMD_HARDWARE = 20;
const BLYNK_CMD_HW_LOGIN = 29;

const BLYNK_REGIONS = [
  'sgp1.blynk.cloud',
  'blynk.cloud',
  'fra1.blynk.cloud',
  'ny3.blynk.cloud',
  'lon1.blynk.cloud',
  'blr1.blynk.cloud',
];

// Active hardware sessions keyed by clean 32-char Blynk Auth Token
const sessions = global.__robolabBlynkSessions || (global.__robolabBlynkSessions = new Map());

function createBlynkFrame(cmd, msgId, body) {
  const bodyBuf = Buffer.isBuffer(body) ? body : Buffer.from(String(body || ''), 'utf8');
  const id = ((msgId || 1) & 0xffff) || 1;
  const header = Buffer.alloc(5);
  header.writeUInt8(cmd, 0);
  header.writeUInt16BE(id, 1);
  header.writeUInt16BE(bodyBuf.length, 3);
  return Buffer.concat([header, bodyBuf]);
}

const dns = require('dns');
try {
  if (typeof dns.setDefaultResultOrder === 'function') {
    dns.setDefaultResultOrder('ipv4first');
  }
} catch {}

async function httpsGetText(url, timeoutMs = 6000) {
  return new Promise((resolve) => {
    const req = https.get(url, { family: 4, timeout: timeoutMs }, (res) => {
      if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers && res.headers.location) {
        res.resume();
        httpsGetText(res.headers.location, timeoutMs).then(resolve);
        return;
      }
      let data = '';
      res.on('data', (chunk) => {
        data += chunk;
      });
      res.on('end', () => {
        resolve({ status: res.statusCode || 0, body: data.trim() });
      });
    });
    req.on('timeout', () => {
      try { req.destroy(); } catch {}
      resolve({ status: 0, body: '' });
    });
    req.on('error', () => {
      resolve({ status: 0, body: '' });
    });
  });
}

async function resolveBlynkHostForToken(token) {
  for (const host of BLYNK_REGIONS) {
    const res = await httpsGetText(
      `https://${host}/external/api/isHardwareConnected?token=${encodeURIComponent(token)}`,
      5000
    );
    if (res.status === 200 && (res.body === 'true' || res.body === 'false')) {
      return host;
    }
  }
  return 'sgp1.blynk.cloud';
}

function destroySession(token) {
  const s = sessions.get(token);
  if (!s) return;
  if (s.pingTimer) clearInterval(s.pingTimer);
  if (s.idleTimer) clearInterval(s.idleTimer);
  if (s.socket) {
    try { s.socket.destroy(); } catch {}
  }
  sessions.delete(token);
}

function parseIncomingBlynkFrames(session, chunk) {
  session.rxBuffer = Buffer.concat([session.rxBuffer, chunk]);
  while (session.rxBuffer.length >= 5) {
    const cmd = session.rxBuffer.readUInt8(0);
    const msgId = session.rxBuffer.readUInt16BE(1);
    const lenOrStatus = session.rxBuffer.readUInt16BE(3);

    if (cmd === BLYNK_CMD_RESPONSE) {
      session.rxBuffer = session.rxBuffer.subarray(5);
      if (msgId === 1) {
        if (lenOrStatus === 200) {
          session.authenticated = true;
          if (session.onLoginResolve) {
            session.onLoginResolve({ ok: true, status: 200 });
            session.onLoginResolve = null;
          }
        } else if (session.onLoginResolve) {
          session.onLoginResolve({ ok: false, status: lenOrStatus });
          session.onLoginResolve = null;
        }
      }
      continue;
    }

    const payloadLen = lenOrStatus;
    if (session.rxBuffer.length < 5 + payloadLen) {
      break;
    }
    const payloadBuf = session.rxBuffer.subarray(5, 5 + payloadLen);
    session.rxBuffer = session.rxBuffer.subarray(5 + payloadLen);

    if (cmd === BLYNK_CMD_HARDWARE) {
      const parts = payloadBuf.toString('utf8').split('\0');
      if (parts[0] === 'vw' && parts.length >= 3) {
        const pin = `V${String(parts[1]).replace(/^[vV]/, '')}`;
        const value = parts.slice(2).join('\0');
        session.values[pin] = value;
        session.events.push({ pin, value, ts: Date.now() });
        if (session.events.length > 100) session.events.shift();
      }
    } else if (cmd === BLYNK_CMD_PING) {
      try {
        session.socket.write(createBlynkFrame(BLYNK_CMD_RESPONSE, msgId, ''));
      } catch {}
    }
  }
}

async function connectBlynkHardware(token, requestedPins = ['v0', 'v1', 'v2', 'v3']) {
  const cleanToken = String(token || '').trim();
  if (!cleanToken || cleanToken.length < 15 || cleanToken === 'YourAuthToken' || cleanToken === 'AUTH_TOKEN') {
    return { success: false, connected: false, error: 'Invalid Blynk Auth Token' };
  }

  const existing = sessions.get(cleanToken);
  if (existing && existing.authenticated && existing.socket && !existing.socket.destroyed) {
    existing.lastActivity = Date.now();
    return {
      success: true,
      connected: true,
      host: existing.host,
      values: existing.values,
    };
  }

  destroySession(cleanToken);

  const host = await resolveBlynkHostForToken(cleanToken);
  if (!host) {
    return {
      success: false,
      connected: false,
      error: 'Invalid auth token or unreachable blynk.cloud region',
    };
  }

  return new Promise((resolve) => {
    const session = {
      token: cleanToken,
      host,
      socket: null,
      authenticated: false,
      msgId: 2,
      rxBuffer: Buffer.alloc(0),
      events: [],
      values: {},
      validPins: new Set(),
      invalidPins: new Set(),
      lastActivity: Date.now(),
      pingTimer: null,
      idleTimer: null,
      onLoginResolve: null,
    };

    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    const loginTimeout = setTimeout(() => {
      destroySession(cleanToken);
      finish({ success: false, connected: false, host, error: 'Blynk TCP hardware login timeout' });
    }, 6000);

    session.onLoginResolve = async (loginRes) => {
      clearTimeout(loginTimeout);
      if (!loginRes.ok) {
        destroySession(cleanToken);
        finish({
          success: false,
          connected: false,
          host,
          error: `Blynk Hardware Login rejected (code ${loginRes.status})`,
        });
        return;
      }

      // Fetch initial datastream values for requested pins
      await refreshBlynkPinValues(session, requestedPins);

      finish({
        success: true,
        connected: true,
        host,
        values: session.values,
      });
    };

    const socket = net.createConnection({ host, port: 80, family: 4 }, () => {
      try {
        socket.setNoDelay(true);
        socket.setKeepAlive(true, 5000);
        socket.write(createBlynkFrame(BLYNK_CMD_HW_LOGIN, 1, cleanToken));
      } catch (err) {
        clearTimeout(loginTimeout);
        destroySession(cleanToken);
        finish({ success: false, connected: false, host, error: err.message || 'Socket write failed' });
      }
    });

    session.socket = socket;
    sessions.set(cleanToken, session);

    socket.on('data', (chunk) => {
      parseIncomingBlynkFrames(session, chunk);
    });

    socket.on('error', (err) => {
      clearTimeout(loginTimeout);
      destroySession(cleanToken);
      finish({ success: false, connected: false, host, error: err.message || 'TCP socket error' });
    });

    socket.on('close', () => {
      clearTimeout(loginTimeout);
      if (sessions.get(cleanToken) === session) {
        destroySession(cleanToken);
      }
      finish({ success: false, connected: false, host, error: 'TCP socket closed' });
    });

    session.pingTimer = setInterval(() => {
      if (!session.socket || session.socket.destroyed || !session.authenticated) return;
      try {
        session.msgId = (session.msgId % 65000) + 1;
        session.socket.write(createBlynkFrame(BLYNK_CMD_PING, session.msgId, ''));
      } catch {}
    }, 6000);

    // Auto-close if browser stops polling for > 45 seconds
    session.idleTimer = setInterval(() => {
      if (Date.now() - session.lastActivity > 45000) {
        destroySession(cleanToken);
      }
    }, 10000);
  });
}

async function refreshBlynkPinValues(session, pins = ['v0', 'v1', 'v2', 'v3']) {
  const cleanPins = Array.from(
    new Set(
      (Array.isArray(pins) ? pins : String(pins || '').split(','))
        .map((p) => String(p || '').trim().toLowerCase())
        .filter((p) => /^v\d+$/.test(p) && !session.invalidPins.has(p))
    )
  );

  await Promise.all(
    cleanPins.map(async (vp) => {
      const res = await httpsGetText(
        `https://${session.host}/external/api/get?token=${encodeURIComponent(session.token)}&${vp}`,
        3000
      );
      if (res.status === 200 && res.body && !res.body.toLowerCase().includes('invalid')) {
        session.validPins.add(vp);
        const upperPin = vp.toUpperCase();
        const prev = session.values[upperPin];
        if (prev !== undefined && String(prev) !== String(res.body)) {
          session.events.push({ pin: upperPin, value: res.body, ts: Date.now() });
        }
        session.values[upperPin] = res.body;
      } else if (res.status === 400) {
        session.invalidPins.add(vp);
      }
    })
  );
}

async function writeBlynkVirtualPin(token, pin, value) {
  const cleanToken = String(token || '').trim();
  const cleanPinNum = String(pin || '').trim().replace(/^[vV]/, '');
  const lowerPin = `v${cleanPinNum}`;
  const upperPin = `V${cleanPinNum}`;
  const strVal = String(value ?? '');

  let session = sessions.get(cleanToken);
  if (!session || !session.authenticated || !session.socket || session.socket.destroyed) {
    await connectBlynkHardware(cleanToken, [lowerPin]);
    session = sessions.get(cleanToken);
  }

  let tcpSent = false;
  if (session && session.authenticated && session.socket && !session.socket.destroyed) {
    session.lastActivity = Date.now();
    session.values[upperPin] = strVal;
    try {
      session.msgId = (session.msgId % 65000) + 1;
      const body = `vw\0${cleanPinNum}\0${strVal}`;
      session.socket.write(createBlynkFrame(BLYNK_CMD_HARDWARE, session.msgId, body));
      tcpSent = true;
    } catch {}
  }

  const host = (session && session.host) || (await resolveBlynkHostForToken(cleanToken)) || 'blynk.cloud';
  const restRes = await httpsGetText(
    `https://${host}/external/api/update?token=${encodeURIComponent(cleanToken)}&${lowerPin}=${encodeURIComponent(strVal)}`,
    3500
  );

  return {
    success: tcpSent || restRes.status === 200,
    tcpSent,
    restStatus: restRes.status,
    host,
    pin: upperPin,
    value: strVal,
  };
}

async function pollBlynkSession(token, pins = ['v0', 'v1', 'v2', 'v3']) {
  const cleanToken = String(token || '').trim();
  let session = sessions.get(cleanToken);
  if (!session || !session.authenticated || !session.socket || session.socket.destroyed) {
    const conn = await connectBlynkHardware(cleanToken, pins);
    if (!conn.success) return conn;
    session = sessions.get(cleanToken);
  }
  if (!session) {
    return { success: false, connected: false, events: [], values: {} };
  }

  session.lastActivity = Date.now();
  await refreshBlynkPinValues(session, pins);
  const drainedEvents = session.events.splice(0, session.events.length);

  return {
    success: true,
    connected: Boolean(session.authenticated && session.socket && !session.socket.destroyed),
    host: session.host,
    events: drainedEvents,
    values: session.values,
  };
}

function disconnectBlynkHardware(token) {
  const cleanToken = String(token || '').trim();
  if (cleanToken) {
    destroySession(cleanToken);
  }
  return { success: true, connected: false };
}

module.exports = {
  connectBlynkHardware,
  writeBlynkVirtualPin,
  pollBlynkSession,
  disconnectBlynkHardware,
};
