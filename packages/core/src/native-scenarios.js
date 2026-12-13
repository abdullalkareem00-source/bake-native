// Shared test scenarios on the web: one JSON list of calls a module's spec defines
// (`<Name>.scenarios.json`), run against the web implementation through its generated glue
// (`native.<Name>`), by the same rules as the Apple host's `BakeNativeScenarios` and the Rust
// hosts' `run_scenarios`. A case is taken (`ok`), returns a value (`returns`, compared as JSON),
// or is rejected with `code` and / or `message` (a message alone means E_ARGUMENT); `async: true`
// awaits the call's promise.

/** JSON with sorted keys; `undefined` is null (JSON has no undefined). */
function canonical(v) {
  if (v === undefined || v === null) return 'null';
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (typeof v === 'object')
    return `{${Object.keys(v)
      .sort()
      .filter((k) => v[k] !== undefined)
      .map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`)
      .join(',')}}`;
  return JSON.stringify(v);
}

/**
 * The cases of `scenarios` (the parsed file: `{ cases: [...] }`) that `module` (e.g.
 * `native.Probe`) does not answer as written: one line each, empty when all pass.
 */
export async function runScenarios(module, scenarios) {
  if (!scenarios || !Array.isArray(scenarios.cases))
    throw new TypeError('runScenarios: expected an object with a "cases" array');
  const failures = [];
  for (const c of scenarios.cases) {
    const args = c.args ?? [];
    const what = `${c.call}(${JSON.stringify(args)})`;
    let result;
    let error = null;
    try {
      if (typeof module[c.call] !== 'function')
        throw Object.assign(new Error(`no function ${c.call}`), { code: 'E_UNKNOWN_FUNCTION' });
      result = module[c.call](...args);
      if (c.async) result = await result;
    } catch (e) {
      error = e;
    }
    const code = c.code ?? (c.message !== undefined ? 'E_ARGUMENT' : undefined);
    const expected = `${code ?? ''}${c.message !== undefined ? ` "${c.message}"` : ''}`;
    if (code !== undefined) {
      if (!error) failures.push(`${what}: expected ${expected}, was taken`);
      else if (error.code !== code || (c.message !== undefined && error.message !== c.message))
        failures.push(`${what}: expected ${expected}, got ${error.code} "${error.message}"`);
      continue;
    }
    if (error) {
      failures.push(`${what}: expected to be taken, got ${error.code} "${error.message}"`);
      continue;
    }
    if ('returns' in c && canonical(c.returns) !== canonical(result))
      failures.push(`${what}: returned ${canonical(result)}, expected ${canonical(c.returns)}`);
  }
  return failures;
}
