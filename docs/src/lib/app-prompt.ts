import { packageCommand, type PackageManager } from './package-manager.ts';

export function appPrompt(idea: string, manager: PackageManager) {
  const project = idea.trim();
  const bake = packageCommand('npx bake', manager);
  return [
    project
      ? `Build the following with BakeNative: ${project}`
      : 'Help me build an app with BakeNative. First, ask me what I want to build and wait for my answer.',
    `Use the current app or run \`${manager} create bake-app my-app\` in a new workspace. Enter the app and install dependencies.`,
    'Read AGENTS.md and bake.config.ts. Follow .agents/skills/bakenative-app/SKILL.md and .agents/skills/bakenative-native/SKILL.md when present. See https://bake-native.com/llms.txt.',
    'Build complete flows with shared UI and CSS. Keep first render deterministic.',
    `Check built-ins and installed modules, then the configured registry (https://bake-native.com/r/bake/index.json by default). Preview with \`${bake} add <name> --dry-run --json\`. Install a match with \`${bake} add <name>\`.`,
    `If no module or view fits, use \`${bake} module new <Name>\` or \`${bake} view new <Name>\`. Write the .native.ts spec, implement the behavior per target and run \`${bake} view gen <spec-path>\` for views.`,
    `Wire up the UI and permissions. Rebuild affected hosts. Run \`${bake} check --json\`, test real flows, fix failures and report launch steps and untested targets.`,
  ].join('\n');
}
