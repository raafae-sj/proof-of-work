import { checkers } from './checks.js';

const isPort = (p) => Number.isInteger(p) && p >= 1 && p <= 65535;

/** Validate a config object and return a list of problems (empty = valid). */
export function validateConfig(config) {
  const problems = [];
  if (!config || !Array.isArray(config.services) || config.services.length === 0) {
    return ['config must contain a non-empty "services" array'];
  }
  config.services.forEach((s, i) => {
    const where = `services[${i}]`;
    if (!s || typeof s !== 'object' || Array.isArray(s)) {
      problems.push(`${where}: must be an object`);
      return;
    }
    const label = s.name ? `${where} (${s.name})` : where;
    if (!s.name || typeof s.name !== 'string' || !s.name.trim()) {
      problems.push(`${where}: missing "name"`);
    }
    if (!s.type) {
      problems.push(`${label}: missing "type"`);
      return;
    }
    if (!checkers[s.type]) {
      problems.push(`${label}: unknown type "${s.type}" (expected http, tcp or tls)`);
      return;
    }
    if (s.type === 'http') {
      if (!s.url) problems.push(`${label} (http): missing "url"`);
      else if (typeof s.url !== 'string' || !/^https?:\/\//i.test(s.url)) {
        problems.push(`${label} (http): "url" must be an http:// or https:// URL`);
      } else {
        try {
          new URL(s.url);
        } catch {
          problems.push(`${label} (http): "url" is not a valid URL`);
        }
      }
    }
    if (s.type === 'tcp' || s.type === 'tls') {
      if (!s.host || typeof s.host !== 'string') problems.push(`${label} (${s.type}): missing "host"`);
    }
    if (s.type === 'tcp' && (s.port === undefined || s.port === null)) {
      problems.push(`${label} (tcp): missing "port"`);
    }
    if (s.port !== undefined && !isPort(s.port)) {
      problems.push(`${label} (${s.type}): "port" must be a whole number from 1 to 65535`);
    }
    if (s.timeoutMs !== undefined && !(Number.isFinite(s.timeoutMs) && s.timeoutMs > 0)) {
      problems.push(`${label} (${s.type}): "timeoutMs" must be a positive number`);
    }
    if (s.type === 'tls' && s.warnDays !== undefined && !(Number.isFinite(s.warnDays) && s.warnDays >= 0)) {
      problems.push(`${label} (tls): "warnDays" must be zero or a positive number`);
    }
  });
  return problems;
}

/** Run every check concurrently. One failing check never stops the others. */
export async function runChecks(config) {
  const problems = validateConfig(config);
  if (problems.length) throw new Error(problems.join('\n'));

  return Promise.all(
    config.services.map(async (service) => {
      try {
        const result = await checkers[service.type](service);
        return { name: service.name, type: service.type, ...result };
      } catch (e) {
        return { name: service.name, type: service.type, ok: false, ms: 0, detail: e.message };
      }
    })
  );
}
