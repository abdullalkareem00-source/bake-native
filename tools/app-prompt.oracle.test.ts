/*
The landing page copies the return value of appPrompt. This oracle owns the choice
of app and the registry-first instructions in docs/src/lib/app-prompt.ts#appPrompt.

```ts
appPrompt('  ', 'npm') // → ask what to build and wait
appPrompt('  여행  앱 ', 'pnpm') // → build “여행  앱”
appPrompt('music', 'bun') // → check registry, install a match or implement, verify
```

Can the example rotating under an empty input become the user's request? The
opening gives the idea to the agent, or asks for it. Only the instructions after
that opening prescribe the native workflow. A pasted command inside an idea
cannot supply a missing step.

Decision by gronxb, 2026-12-13.
For every single-line idea and supported package manager the prompt asks and
waits on blank input, otherwise it preserves everything except outer whitespace.
For every prompt the instructions check registry support first, install a match
or implement missing APIs and views, then verify the result.

The model reads the non-whitespace span and uses the CLI's documented operations.
The driver records the returned text. The check reads the opening separately from
the commands and their conditions. Histories include whitespace, command-like
text and each runner. The browser removes CR and LF from a text input.
The scope ends at the prompt. Clipboard permissions, generated files and the
actions of a downstream agent are separate observations.
*/
import { differs, oracleProperty, pass, type Observation } from '@tanstack/oracles';
import fc from 'fast-check';
import { appPrompt } from '../docs/src/lib/app-prompt.ts';
import type { PackageManager } from '../docs/src/lib/package-manager.ts';

type Input = { idea: string; manager: PackageManager };
const authority = 'Decision by gronxb, 2026-12-13';
const runners = { pnpm: 'pnpm', npm: 'npx', yarn: 'yarn', bun: 'bunx' } as const;
const managers = Object.keys(runners) as PackageManager[];

// Include arbitrary Unicode code points, plus fixed boundaries at every run.
const histories = {
  arbitrary: fc.record({ idea: fc.string({ unit: 'binary' }), manager: fc.constantFrom(...managers) }),
  fixedSeeds: [20261210],
  runs: 100,
  states: ['empty', 'whitespace', 'provided', ...managers],
  constructed: [
    { name: 'untouched', enters: ['empty'], build: (h: Input) => ({ ...h, idea: '' }) },
    { name: 'blank', enters: ['whitespace'], build: (h: Input) => ({ ...h, idea: '\t \u3000' }) },
    ...managers.map((manager) => ({
      name: manager,
      enters: [manager, 'provided'],
      build: (h: Input) => ({ manager, idea: '  여행  🌐 `npm bake check --json` ' + h.idea + '\t' }),
    })),
  ],
};

function resolve(h: Input) {
  return { ...h, idea: h.idea.replace(/[\r\n]/g, '') };
}

function reached({ idea, manager }: Input) {
  return [manager, !idea ? 'empty' : /\S/u.test(idea) ? 'provided' : 'whitespace'];
}

function driver({ idea, manager }: Input, observe: (key: string, value: unknown) => void) {
  try {
    observe('prompt', appPrompt(idea, manager));
  } catch (error) {
    observe('error', String(error));
  }
}

function check<T>(law: string, read: (opening: string, instructions: string) => T) {
  return (_input: Input, trace: readonly Observation[], expected: T) => {
    const result = trace[0];
    if (result?.checkpoint !== 'prompt' || typeof result.value !== 'string')
      return differs('prompt', law, result, 'a prompt') ?? pass;
    const [opening, ...instructions] = result.value.split('\n');
    return differs('prompt', law, read(opening, instructions.join('\n')), expected) ?? pass;
  };
}

oracleProperty<Input, string | null>({
  id: 'app-prompt-idea',
  owns: ['docs/src/lib/app-prompt.ts#appPrompt'],
  law: {
    statement: 'For every copy, ask and wait if blank, otherwise preserve the idea except for outer whitespace.',
    authority: authority + ' — app choice. See tools/docs-app-prompt.test.ts.',
    limits: 'Single-line text input before the clipboard write.',
  },
  histories,
  resolve,
  reached,
  driver,
  model: ({ idea }) => idea.match(/\S(?:[\s\S]*\S)?/u)?.[0] ?? null,
  check: check('idea', (opening) => {
    if (
      /^Help me build an app with BakeNative\. First, ask me what I want to build and wait for my answer\.$/.test(
        opening,
      )
    )
      return null;
    return /^Build the following with BakeNative: ([\s\S]*)$/.exec(opening)?.[1] ?? '';
  }),
  calibrations: [
    {
      name: 'the example became a request',
      law: 'idea',
      history: { constructed: 'blank' },
      corrupt: () => [{ checkpoint: 'prompt', value: 'Build the following with BakeNative: a calendar app' }],
    },
    {
      name: 'lost internal spaces',
      law: 'idea',
      history: { constructed: 'npm' },
      corrupt: (trace) => trace.map((o) => ({ ...o, value: String(o.value).replace('여행  ', '여행 ') })),
    },
  ],
});

// Model the CLI actions in order, independently of the site's command formatter.
oracleProperty<Input, string[]>({
  id: 'app-prompt-native-workflow',
  owns: ['docs/src/lib/app-prompt.ts#appPrompt'],
  law: {
    statement: 'For every prompt, inspect the registry, install a match or implement missing features, then verify.',
    authority:
      authority + ' — registry first. See docs/content/docs/modules/registry.mdx and guides/native-modules.mdx.',
    limits: 'Checks instructions and commands, not the downstream agent or device.',
  },
  histories,
  resolve,
  reached,
  driver,
  model: ({ manager }) => {
    const cli = runners[manager] + ' bake ';
    return [
      'registry',
      cli + 'add <name> --dry-run --json',
      cli + 'add <name>',
      'fallback',
      cli + 'module new <Name>',
      cli + 'view new <Name>',
      'implement',
      cli + 'view gen <spec-path>',
      cli + 'check --json',
    ];
  },
  check: check('workflow', (_opening, body) =>
    Array.from(
      body.matchAll(/configured registry|If no module or view fits|implement the behavior|`([^`\n]+ bake [^`\n]+)`/g),
      ([token, command]) =>
        command ?? (token.startsWith('If') ? 'fallback' : token.startsWith('implement') ? 'implement' : 'registry'),
    ),
  ),
  calibrations: [
    {
      name: 'skipped compatibility check',
      law: 'workflow',
      history: { constructed: 'bun' },
      corrupt: (trace) => trace.map((o) => ({ ...o, value: String(o.value).replace(' --dry-run', '') })),
    },
  ],
});
