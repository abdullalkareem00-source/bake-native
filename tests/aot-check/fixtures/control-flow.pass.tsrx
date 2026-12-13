// Rule 3: @if / @switch / @for, static tags, spreads into components, JSX as a component prop.
// expect: (none)
import { useState } from 'octane';

const ITEMS = [{ id: 1, name: 'a' }];

function Box(props) @{
  <div class="box">{props.children}</div>
}

export function App(props) @{
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState('a');

  <div>
    <Box {...props} icon={<span>{'*'}</span>} />
    @if (open) {
      <p>{'yes'}</p>
    } @else {
      <p>{'no'}</p>
    }
    @switch (kind) {
      @case 'a': {
        <a>{'a'}</a>
      }
      @default: {
        <b>{'b'}</b>
      }
    }
    @for (const i of ITEMS; key i.id) {
      <p>{i.name}</p>
    }
    {props.children}
    {open ? 'open' : 'closed'}
    <button onClick={() => { setOpen(!open); setKind(kind === 'a' ? 'b' : 'a'); }}>{'toggle'}</button>
  </div>
}
