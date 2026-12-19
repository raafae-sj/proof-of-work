import { checkers } from './checks.js';

/** Validate a config object and return a list of problems (empty = valid). */
export function validateConfig(config) {
  const problems = [];
  if (!config || !Array.isArray(config.services) || config.services.length === 0) {
    return ['config must contain a non-empty "services" array'];
  }
  config.services.forEach((s, i) => {
    if (!s.name) problems.push(`services[${i}]: missing "name"`);
    if (!checkers[s.type]) problems.push(`services[${i}] (${s.name ?? '?'}): unknown type "${s.type}"`);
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
