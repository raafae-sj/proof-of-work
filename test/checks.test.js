import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import { checkHttp, checkTcp, daysUntil } from '../src/checks.js';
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
  assert.equal(problems.length, 2);
  assert.equal(validateConfig({}).length, 1);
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
