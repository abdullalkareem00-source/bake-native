// The launch diagram (docs/content/docs/concepts/one-engine.mdx, concepts/overview.mdx): the
// build bakes frame.baked in-process, the host commits it before Hermes starts, and
// hydrateRoot / mount adopts the live nodes via __bn.takeHydrationTree() with 0 views created.
// Plain SVG with the theme's colors, so it follows light and dark mode.

const C = {
  card: 'var(--color-fd-card)',
  border: 'var(--color-fd-border)',
  fg: 'var(--color-fd-foreground)',
  muted: 'var(--color-fd-muted-foreground)',
  accent: 'var(--color-fd-primary)',
};

type BoxProps = {
  x: number;
  y: number;
  w: number;
  h: number;
  title: string;
  lines?: string[];
  accent?: boolean;
  dashed?: boolean;
};

function Box({ x, y, w, h, title, lines = [], accent, dashed }: BoxProps) {
  return (
    <g>
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx={10}
        fill={C.card}
        stroke={accent ? C.accent : C.border}
        strokeWidth={accent ? 2 : 1.5}
        strokeDasharray={dashed ? '5 4' : undefined}
      />
      <text x={x + 12} y={y + 22} fontSize={13} fontWeight={600} fill={C.fg}>
        {title}
      </text>
      {lines.map((line, i) => (
        <text key={i} x={x + 12} y={y + 40 + i * 16} fontSize={11.5} fill={C.muted}>
          {line}
        </text>
      ))}
    </g>
  );
}

function Arrow({ d }: { d: string }) {
  return <path d={d} fill="none" stroke={C.muted} strokeWidth={1.5} markerEnd="url(#bake-launch-arrow)" />;
}

function Heading({ x, y, children, color = C.muted }: { x: number; y: number; children: string; color?: string }) {
  return (
    <text x={x} y={y} fontSize={12} fontWeight={600} letterSpacing={1} fill={color}>
      {children}
    </text>
  );
}

export function LaunchDiagram() {
  return (
    <figure className="not-prose my-6">
      <svg
        viewBox="0 0 760 430"
        width="100%"
        role="img"
        aria-label="Bake writes the first render to frame.baked. The main thread commits frame.baked before starting Hermes. When Hermes runs hydrateRoot or mount, it adopts the live native nodes via __bn.takeHydrationTree() with zero views created."
        style={{ fontFamily: 'inherit' }}
      >
        <defs>
          <marker
            id="bake-launch-arrow"
            viewBox="0 0 10 10"
            refX="9"
            refY="5"
            markerWidth="7"
            markerHeight="7"
            orient="auto-start-reverse"
          >
            <path d="M0,0 L10,5 L0,10 z" fill={C.muted} />
          </marker>
        </defs>

        <Heading x={20} y={24}>
          1 · BUILD
        </Heading>
        <Heading x={262} y={24}>
          2 · LAUNCH
        </Heading>
        <Heading x={602} y={24} color={C.accent}>
          3 · HYDRATION
        </Heading>
        <Arrow d="M262,38 H740" />
        <text x={740} y={54} fontSize={11} fill={C.muted} textAnchor="end">
          time
        </text>

        {/* 1 · build */}
        <Box x={20} y={44} w={212} h={44} title="src/App.tsx / App.tsrx" />
        <Arrow d="M126,88 V104" />
        <Box
          x={20}
          y={104}
          w={212}
          h={92}
          title="bake build"
          lines={['hermesc → app.hbc', 'in-process bake', 'pairs with hbcIdentity']}
        />
        <Arrow d="M126,196 V214" />
        <Box
          x={20}
          y={214}
          w={212}
          h={92}
          accent
          title="frame.baked"
          lines={['pre-order node rows', 'sorted styles + CSS', 'no positions or sizes']}
        />
        <Box x={20} y={320} w={212} h={60} title="app.hbc" lines={['your app as bytecode']} />

        {/* lanes */}
        <text x={262} y={78} fontSize={12} fontWeight={600} fill={C.fg}>
          Main thread
        </text>
        {/* main thread */}
        <Box
          x={262}
          y={88}
          w={148}
          h={84}
          title="Load frame.baked"
          lines={['fail-closed .baked check', 'Taffy layout + fonts']}
        />
        <Arrow d="M410,130 H424" />
        <Box
          x={424}
          y={88}
          w={152}
          h={84}
          accent
          title="Commit before JS"
          lines={['real native views', 'drawn with no Hermes']}
        />
        <Arrow d="M576,130 H600" />
        <Box
          x={602}
          y={88}
          w={138}
          h={84}
          accent
          title="Adopted live"
          lines={['same views, now live', '0 views created', 'handlers + signals bound']}
        />

        <Arrow d="M500,172 V208 H336 V244" />

        {/* Hermes on the main thread */}
        <Box
          x={262}
          y={246}
          w={148}
          h={70}
          title="Start Hermes"
          lines={['boot bake-jsi + app.hbc', 'on next runloop tick']}
        />
        <Arrow d="M410,281 H424" />
        <Box
          x={424}
          y={246}
          w={152}
          h={70}
          title="hydrateRoot / mount"
          lines={['takeHydrationTree()', 'walks live baked nodes']}
        />

        {/* hydration */}
        <line x1={590} y1={62} x2={590} y2={396} stroke={C.accent} strokeWidth={1.5} strokeDasharray="5 4" />
        <Arrow d="M576,281 H620 V174" />
        <Arrow d="M620,281 V294" />
        <text x={628} y={214} fontSize={11} fill={C.muted}>
          nodes match?
        </text>
        <text x={628} y={229} fontSize={11} fill={C.muted}>
          yes → adopt
        </text>
        <Box
          x={602}
          y={296}
          w={138}
          h={84}
          dashed
          title="Mismatch: patch"
          lines={['mismatched subtrees', 'allocate new views', '(viewsCreatedOnAdopt > 0)']}
        />
        <text x={590} y={418} fontSize={11} fill={C.muted} textAnchor="middle">
          deferHermes boots Hermes right after the first baked frame presents
        </text>

        {/* inputs from the build */}
        <Arrow d="M232,260 C248,260 246,130 260,130" />
        <Arrow d="M232,350 C248,350 246,281 260,281" />
      </svg>
    </figure>
  );
}
