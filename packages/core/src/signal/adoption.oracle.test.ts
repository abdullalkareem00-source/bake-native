/*
This oracle owns the order of native siblings after the first Signal commit in
packages/core/src/signal/adoption.js. It observes createSignalSession().applyBatch.

    session.applyBatch(batch) // → span, button when a span precedes the baked button
    session.applyBatch(batch) // → no children when the live parent is empty

A new first child may precede a reusable one. Appending that child to the
physical list would put it after its sibling. An unused baked tail must also
disappear, even inside an adopted parent.

For every pair of baked and live sibling lists, the first commit must produce
the same ordered kinds as mounting the live list from scratch. See the clean
mount on mismatch and in-place match in docs/content/docs/concepts/adoption.mdx.
The model reads only the requested sequence. The driver mounts it both ways
and reads the mock host's actual tree. The matrix enumerates all lists of
zero to two children from three intrinsic tags, including repeated kinds.
It also changes the parent, inserts before a live sibling and swaps custom
view IDs. For every identical list all handles must be reused in place
(viewsCreatedOnAdopt == 0). Style, layout and events are outside these laws.
*/
import { differs, oracleProperty, pass } from '@tanstack/oracles';
import { createMockHost } from './mock-host.js';
import { createSignalSession } from './signal-driver.js';
import { TAG_NAMES } from './style-keys.js';

const tags = ['span', 'button', 'section'];
const lists = [[], ...tags.map((tag) => [tag]), ...tags.flatMap((a) => tags.map((b) => [a, b]))];
type History = { baked: string[]; live: string[]; replaceParent?: boolean; prepend?: boolean };
const enumerated: History[] = [
  ...lists.flatMap((baked) => lists.map((live) => ({ baked, live }))),
  { baked: ['span'], live: ['span'], replaceParent: true },
  { baked: ['button', 'span'], live: ['span', 'button'], prepend: true },
  { baked: ['100'], live: ['101'] },
  { baked: ['100'], live: ['100'] },
];

type Host = ReturnType<typeof createMockHost>;
type Node = { kind: number; customTypeId: number; children: Node[] };
function mount(host: Host, children: string[], parent = 'div', prepend = false) {
  const session = createSignalSession(host);
  const commands = [
    { op: 'create', id: 1, type: parent, props: {} },
    { op: 'insert', id: 1, parent: null },
  ];
  const siblings = prepend ? [...children].reverse() : children;
  session.applyBatch(
    {
      commands: [
        ...commands,
        ...siblings.flatMap((tag, i) => [
          Number(tag)
            ? { op: 'create', id: i + 2, type: 'bake-custom', props: { customTypeId: Number(tag) } }
            : { op: 'create', id: i + 2, type: tag, props: {} },
          { op: 'insert', id: i + 2, parent: 1, before: prepend && i ? 2 : null },
        ]),
      ],
    },
    null,
    null,
  );
  const roots: Node[] = host.root().children;
  const nodes = roots.flatMap((root) => [root, ...root.children]);
  return {
    order: nodes.map((n) => (n.customTypeId ? String(n.customTypeId) : TAG_NAMES[n.kind])),
    nodes,
    adopted: session.adoptedCount,
  };
}

oracleProperty<History, string[]>({
  id: 'signal-adoption-order',
  owns: ['packages/core/src/signal/adoption.js'],
  law: {
    statement:
      'For every baked and live sibling list, the first commit has the live kinds in order, as on a fresh mount.',
    authority: 'docs/content/docs/concepts/adoption.mdx, What happens on rejection or mismatch',
    limits: 'One parent with up to two intrinsic or custom children. No layout.',
  },
  histories: { enumerated, states: ['match', 'mismatch', 'empty'] },
  label: ({ baked, live, replaceParent, prepend }) =>
    `[${baked}] to [${live}]${replaceParent ? ' new parent' : prepend ? ' prepend' : ''}`,
  reached: ({ baked, live, replaceParent }) => [
    !replaceParent && String(baked) === String(live) ? 'match' : 'mismatch',
    ...(!live.length ? ['empty'] : []),
  ],
  model: ({ live }) => ['div', ...live],
  driver({ baked, live, replaceParent, prepend }, observe) {
    try {
      observe('fresh', mount(createMockHost(), live, 'div', prepend).order);
      const host = createMockHost();
      mount(host, baked, replaceParent ? 'section' : 'div');
      host.setHydrationTree(host.root());
      observe('adopted', mount(host, live, 'div', prepend).order);
    } catch (error) {
      observe('error', String(error));
    }
  },
  check(_plan, trace, expected) {
    for (const at of ['fresh', 'adopted']) {
      const failure = differs(at, 'order', trace.find((o) => o.checkpoint === at)?.value, expected);
      if (failure) return failure;
    }
    return pass;
  },
  calibrations: [
    {
      name: 'append the new child after the reused button',
      law: 'order',
      history: { enumerated: '[button] to [span,button]' },
      corrupt: (trace) =>
        trace.map((o) => (o.checkpoint === 'adopted' ? { ...o, value: ['div', 'button', 'span'] } : o)),
    },
  ],
});

oracleProperty<string[], { created: number; adopted: number; sameHandles: boolean }>({
  id: 'signal-adoption-reuse',
  owns: ['packages/core/src/signal/adoption.js'],
  law: {
    statement: 'For every identical initial tree, adoption keeps every handle in place and creates no nodes.',
    authority: 'docs/content/docs/concepts/adoption.mdx, How views are reused in place',
    limits: 'One div with zero to two intrinsic children or one custom view.',
  },
  histories: { enumerated: [...lists, ['100']], states: ['match'] },
  label: (tags) => `[${tags}]`,
  reached: () => ['match'],
  model: (tags) => ({ created: 0, adopted: 1 + tags.length, sameHandles: true }),
  driver(tags, observe) {
    const host = createMockHost();
    const baked = mount(host, tags);
    const before = host._stats.nodesCreated;
    host.setHydrationTree(host.root());
    const live = mount(host, tags);
    observe('adopted', {
      created: host._stats.nodesCreated - before,
      adopted: live.adopted,
      sameHandles: baked.nodes.every((n, i) => live.nodes[i] === n),
    });
  },
  check(_plan, trace, expected) {
    return differs('adopted', 'reuse', trace[0]?.value, expected) ?? pass;
  },
  calibrations: [
    {
      name: 'recreate an identical button',
      law: 'reuse',
      history: { enumerated: '[button]' },
      corrupt: (trace) => trace.map((o) => ({ ...o, value: { created: 1, adopted: 1, sameHandles: false } })),
    },
  ],
});
