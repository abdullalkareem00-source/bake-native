# Shared example app

The one Octane app every example and the dev tool build: a small demo gallery in plain web
syntax. Web, mac and iOS must render it the same.

- `App.tsrx`: app bar with a demo switcher (Starter, Transit, Todo, Stats). The default is the
  `DEFAULT_DEMO` constant (Starter), which is the screen baked at build time.
- `Starter.tsrx` + `Counter.tsrx`: the official Octane starter page.
- `Transit.tsrx`: timetable for the fictional Tidewater Line, driven by a simulated clock.
- `Todo.tsrx`: add, toggle, delete and filter tasks.
- `Stats.tsrx`: ridership KPIs, an SVG bar chart with a 7/30-day range, and a station table.
- `styles.css`: shared tokens (color, radius, 8px spacing, type scale) and components.

Stay inside what the native renderer draws (no shadows, gradients, transforms, transitions,
inner scrolling or mixed-size inline text), and keep the first render deterministic: no
`Date.now()` or `Math.random()` before mount.

```sh
node cli/bake.ts build --root Examples/App --target web,ios,mac --hermesc Sources/BakeNativeDevTool/Resources/hermesc --bake
```
