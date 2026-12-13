import { createScope } from 'octane/signals';
import { CARD } from './card.js';
import { Components } from './Components.tsrx';
import { Hosts } from './Hosts.tsrx';
import { Views } from './Views.tsrx';

// A signal bound as a text child: it updates that text node without a render.
const rate$ = createScope({ scopeKey: 'built-in-views' }).signal$(null, '60');

export function App() @{
  <div class="cases">
    <div class="case" id="views"><Views card={CARD} rate$={rate$} /></div>
    <div class="case" id="components"><Components card={CARD} rate$={rate$} /></div>
    <div class="case" id="hosts"><Hosts card={CARD} rate$={rate$} /></div>
  </div>
}
