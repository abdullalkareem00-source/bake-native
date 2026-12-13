// Rule 3 (aot-control-flow): dynamic tag, host spread / key / children / repeated prop,
// JSX values in child holes.
// expect: aot-control-flow 12 13 14 15 16 17 18 19 20
import { useState } from 'octane';

const ITEMS = [{ id: 1, name: 'a' }];

export function App(props) @{
  const [open, setOpen] = useState(false);

  <div>
    <{props.tag} />
    <div {...props.rest} />
    <div key={props.id} />
    <div children={props.label} />
    <div class="a" className="b" />
    {open && <p>{'open'}</p>}
    {open ? <p>{'yes'}</p> : <p>{'no'}</p>}
    {ITEMS.map((i) => <p>{i.name}</p>)}
    {<p>{'braced'}</p>}
    <button onClick={() => setOpen(!open)}>{'toggle'}</button>
  </div>
}
