import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import { checkHttp, checkTcp, checkTls, daysUntil } from '../src/checks.js';
import { runChecks, validateConfig } from '../src/run.js';
import { formatTable } from '../src/format.js';

let httpServer, tcpServer, httpPort, tcpPort;

before(async () => {
  httpServer = http.createServer((req, res) => {
    if (req.url === '/slow') return; // never responds -> exercises timeout
    res.statusCode = req.url === '/down' ? 500 : 200;
    res.end('ok');
  });
  tcpServer = net.createServer((s) => s.end());
  await Promise.all([
    new Promise((r) => httpServer.listen(0, '127.0.0.1', r)),
    new Promise((r) => tcpServer.listen(0, '127.0.0.1', r)),
  ]);
  httpPort = httpServer.address().port;
  tcpPort = tcpServer.address().port;
});

after(() => {
  httpServer.closeAllConnections?.();
  httpServer.close();
  tcpServer.close();
});

test('daysUntil counts whole days and rejects bad dates', () => {
  const now = Date.parse('2026-01-01T00:00:00Z');
  assert.equal(daysUntil('Jan 31 00:00:00 2026 GMT', now), 30);
  assert.equal(daysUntil('Dec 31 00:00:00 2025 GMT', now), -1);
  assert.throws(() => daysUntil('not a date', now));
});

test('http: 200 passes, 500 fails, expectStatus is honoured', async () => {
  assert.equal((await checkHttp({ url: `http://127.0.0.1:${httpPort}/` })).ok, true);
  assert.equal((await checkHttp({ url: `http://127.0.0.1:${httpPort}/down` })).ok, false);
  assert.equal((await checkHttp({ url: `http://127.0.0.1:${httpPort}/down`, expectStatus: 500 })).ok, true);
});

test('http: a hanging server times out instead of hanging the run', async () => {
  const r = await checkHttp({ url: `http://127.0.0.1:${httpPort}/slow`, timeoutMs: 200 });
  assert.equal(r.ok, false);
  assert.match(r.detail, /timeout/);
});

test('tcp: open port passes, closed port fails', async () => {
  assert.equal((await checkTcp({ host: '127.0.0.1', port: tcpPort })).ok, true);
  const closed = await checkTcp({ host: '127.0.0.1', port: 1, timeoutMs: 500 });
  assert.equal(closed.ok, false);
});

test('validateConfig reports every problem', () => {
  const problems = validateConfig({ services: [{ type: 'http' }, { name: 'x', type: 'ftp' }] });
  assert.equal(problems.length, 3);
  assert.ok(problems.some((p) => /services\[0\]: missing "name"/.test(p)));
  assert.ok(problems.some((p) => /services\[1\] \(x\): unknown type "ftp"/.test(p)));
  assert.equal(validateConfig({}).length, 1);
});

test('validateConfig catches a missing url on http checks', () => {
  const problems = validateConfig({ services: [{ name: 'web', type: 'http' }] });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /services\[0\] \(web\) \(http\): missing "url"/);
  assert.match(validateConfig({ services: [{ name: 'web', type: 'http', url: 'ftp://example.com' }] })[0], /http:\/\/ or https:\/\//);
});

test('validateConfig catches a missing host on tcp and tls checks', () => {
  const tcp = validateConfig({ services: [{ name: 'db', type: 'tcp', port: 5432 }] });
  assert.equal(tcp.length, 1);
  assert.match(tcp[0], /services\[0\] \(db\) \(tcp\): missing "host"/);
  const tls = validateConfig({ services: [{ name: 'cert', type: 'tls' }] });
  assert.equal(tls.length, 1);
  assert.match(tls[0], /services\[0\] \(cert\) \(tls\): missing "host"/);
});

test('validateConfig catches a missing or invalid port on tcp checks', () => {
  const missing = validateConfig({ services: [{ name: 'db', type: 'tcp', host: '127.0.0.1' }] });
  assert.equal(missing.length, 1);
  assert.match(missing[0], /missing "port"/);
  const bad = validateConfig({ services: [{ name: 'db', type: 'tcp', host: '127.0.0.1', port: 70000 }] });
  assert.match(bad[0], /"port" must be a whole number from 1 to 65535/);
});

test('validateConfig reports missing and unknown check types', () => {
  const problems = validateConfig({ services: [{ name: 'a' }, { name: 'b', type: 'ping' }] });
  assert.equal(problems.length, 2);
  assert.match(problems[0], /missing "type"/);
  assert.match(problems[1], /unknown type "ping" \(expected http, tcp or tls\)/);
});

test('validateConfig accepts a valid configuration', () => {
  const config = {
    services: [
      { name: 'web', type: 'http', url: 'https://example.com', timeoutMs: 5000 },
      { name: 'cert', type: 'tls', host: 'example.com', port: 443, warnDays: 14 },
      { name: 'dns', type: 'tcp', host: '1.1.1.1', port: 53 },
    ],
  };
  assert.deepEqual(validateConfig(config), []);
});

test('a check missing its required fields fails at validation, not at runtime', async () => {
  await assert.rejects(
    () => runChecks({ services: [{ name: 'web', type: 'http' }, { name: 'db', type: 'tcp', host: '127.0.0.1' }] }),
    (e) => /missing "url"/.test(e.message) && /missing "port"/.test(e.message)
  );
});

test('checkers require their fields and do not default to localhost', async () => {
  assert.throws(() => checkHttp({}), /http check requires "url"/);
  assert.throws(() => checkTcp({}), /tcp check requires "host"/);
  assert.throws(() => checkTls({}), /tls check requires "host"/);
});

test('runChecks isolates failures and formatTable summarises them', async () => {
  const results = await runChecks({
    services: [
      { name: 'good', type: 'http', url: `http://127.0.0.1:${httpPort}/` },
      { name: 'bad', type: 'tcp', host: '127.0.0.1', port: 1, timeoutMs: 500 },
    ],
  });
  assert.deepEqual(results.map((r) => r.ok), [true, false]);
  assert.match(formatTable(results), /1 of 2 checks failed/);
});
