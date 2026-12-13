/** One case of a module's shared scenario file (`<Name>.scenarios.json`). */
export interface ScenarioCase {
  call: string;
  args?: unknown[];
  async?: boolean;
  ok?: boolean;
  returns?: unknown;
  code?: string;
  message?: string;
}

/**
 * Runs a module's shared scenarios against its web implementation (`native.<Name>`), as the
 * Apple (`BakeNativeScenarios`) and Rust (`run_scenarios`) hosts do: the cases it does not answer
 * as written, one line each (empty: all pass).
 */
export function runScenarios(module: Record<string, unknown>, scenarios: { cases: ScenarioCase[] }): Promise<string[]>;
