import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import tls from 'node:tls';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Whole days from `now` until a certificate's `valid_to` date string. */
export function daysUntil(validTo, now = Date.now()) {
  const end = Date.parse(validTo);
  if (Number.isNaN(end)) throw new Error(`Unparseable date: ${validTo}`);
  return Math.floor((end - now) / DAY_MS);
}

/** HTTP(S) check: passes when the status matches `expectStatus` (default: any 2xx). */
export function checkHttp({ url, timeoutMs = 5000, expectStatus } = {}) {
  if (!url) throw new Error('http check requires "url"');
  return new Promise((resolve) => {
    const started = Date.now();
    const client = url.startsWith('https:') ? https : http;
    const done = (r) => resolve({ ms: Date.now() - started, ...r });

    const req = client.get(url, { timeout: timeoutMs }, (res) => {
      res.resume(); // we only care about the status line
      const status = res.statusCode;
      const ok = expectStatus ? status === expectStatus : status >= 200 && status < 300;
      done({ ok, detail: `HTTP ${status}` });
    });
    req.on('timeout', () => {
      req.destroy();
      done({ ok: false, detail: `timeout after ${timeoutMs}ms` });
    });
    req.on('error', (e) => done({ ok: false, detail: e.code || e.message }));
  });
}

/** TCP check: passes when a connection can be opened. */
export function checkTcp({ host, port, timeoutMs = 3000 } = {}) {
  if (!host) throw new Error('tcp check requires "host"');
  if (port === undefined || port === null) throw new Error('tcp check requires "port"');
  return new Promise((resolve) => {
    const started = Date.now();
    const socket = net.connect({ host, port });
    const done = (r) => {
      socket.destroy();
      resolve({ ms: Date.now() - started, ...r });
    };
    socket.setTimeout(timeoutMs, () => done({ ok: false, detail: `timeout after ${timeoutMs}ms` }));
    socket.on('connect', () => done({ ok: true, detail: 'connected' }));
    socket.on('error', (e) => done({ ok: false, detail: e.code || e.message }));
  });
}

/** TLS check: validates the certificate chain and warns when expiry is near. */
export function checkTls({ host, port = 443, warnDays = 14, timeoutMs = 5000 } = {}) {
  if (!host) throw new Error('tls check requires "host"');
  return new Promise((resolve) => {
    const started = Date.now();
    const socket = tls.connect({ host, port, servername: host, rejectUnauthorized: true });
    const done = (r) => {
      socket.destroy();
      resolve({ ms: Date.now() - started, ...r });
    };
    socket.setTimeout(timeoutMs, () => done({ ok: false, detail: `timeout after ${timeoutMs}ms` }));
    socket.on('secureConnect', () => {
      const days = daysUntil(socket.getPeerCertificate().valid_to);
      const ok = days >= warnDays;
      done({ ok, detail: ok ? `cert valid, ${days}d left` : `cert expires in ${days}d (warn at ${warnDays}d)` });
    });
    socket.on('error', (e) => done({ ok: false, detail: e.code || e.message }));
  });
}

export const checkers = { http: checkHttp, tcp: checkTcp, tls: checkTls };
