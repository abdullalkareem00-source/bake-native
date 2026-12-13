import { useState } from 'octane';
import { FOLDERS, MESSAGES, OPEN } from './data.js';

// A small mail app for the parity gate (tests/e2e/parity5): mostly text, lists and a form.
// Phone: one column (folders, the list, the open message). From 760 px: the list beside the
// reading pane. The first view (DEFAULT_VIEW) is baked; keep it a constant.
const DEFAULT_VIEW = 'inbox';
// Native draws no list markers: the ordered list numbers itself.
const POINTS = OPEN.points.map((text, i) => ({ n: i + 1, text }));

function Item(props) @{
  const m = props.m;
  <li class={m.id === props.selected ? 'msg msg-on' : 'msg'} role="button" aria-label={m.subject} onClick={() => props.onOpen(m.id)}>
    <div class="msg-top">
      <span class={m.unread ? 'dot dot-unread' : 'dot'}></span>
      <p class={m.unread ? 'msg-from msg-bold' : 'msg-from'}>{m.from}</p>
      <p class="msg-time">{m.time}</p>
    </div>
    <p class="msg-subject">{m.subject}</p>
    <p class="msg-preview">{m.preview}</p>
    <div class="msg-tags">
      <span class="tag">{m.tag}</span>
      @if (m.flagged) {
        <span class="tag tag-flag">Flagged</span>
      }
    </div>
  </li>
}

function Reader() @{
  <article class="reader" aria-label="Message">
    <h2 class="r-subject">{OPEN.subject}</h2>
    <div class="r-meta">
      <div class="avatar"><span class="avatar-letter">M</span></div>
      <div class="r-who">
        <p class="r-from"><strong>{OPEN.from}</strong>{' '}<span class="r-addr">{'<' + OPEN.address + '>'}</span></p>
        <p class="r-to">{'To: ' + OPEN.to + ' · ' + OPEN.date}</p>
      </div>
    </div>
    @for (const p of OPEN.paragraphs; key p) {
      <p class="r-p">{p}</p>
    }
    <p class="r-p">The three changes I would like us to <em>commit to</em> for next quarter:</p>
    <ol class="r-list">
      @for (const p of POINTS; key p.n) {
        <li class="r-li"><span class="r-n">{p.n + '.'}</span><span class="r-t">{p.text}</span></li>
      }
    </ol>
    <p class="r-p">Numbers are from the <code class="code">retention_weekly</code> dashboard, filtered to <strong>new accounts</strong> only. {OPEN.closing}</p>
    <p class="r-p">Thanks,<br />{OPEN.sign}</p>
    <div class="files">
      @for (const f of OPEN.attachments; key f.name) {
        <div class="file">
          <div class="file-icon"><span class="file-ext">{f.name.split('.').pop().toUpperCase()}</span></div>
          <div class="file-body">
            <p class="file-name">{f.name}</p>
            <p class="file-size">{f.size}</p>
          </div>
        </div>
      }
    </div>
    <div class="actions">
      <div class="btn btn-primary" role="button"><span>Reply</span></div>
      <div class="btn" role="button"><span>Forward</span></div>
      <div class="btn" role="button"><span>Archive</span></div>
    </div>
  </article>
}

function Settings() @{
  const [name, setName] = useState('Alex Moreau');
  const [sig, setSig] = useState('Alex Moreau, Product');
  const [density, setDensity] = useState('comfortable');
  const [preview, setPreview] = useState('2');
  const [notify, setNotify] = useState(true);
  const [sounds, setSounds] = useState(false);
  <section class="settings" aria-label="Settings">
    <section class="group">
      <h2 class="g-title">Account</h2>
      <p class="g-desc">How your name and signature appear on the mail you send.</p>
      <label class="field">
        <span class="f-label">Display name</span>
        <input class="input" type="text" value={name} aria-label="Display name" onInput={(e) => setName(e.target.value)} />
      </label>
      <label class="field">
        <span class="f-label">Signature</span>
        <textarea class="input area" rows="3" value={sig} aria-label="Signature" onInput={(e) => setSig(e.target.value)}></textarea>
        <span class="f-help">Added below every new message and reply.</span>
      </label>
    </section>
    <section class="group">
      <h2 class="g-title">Reading</h2>
      <p class="g-desc">The list and the reading pane.</p>
      <label class="field">
        <span class="f-label">Preview lines</span>
        <select class="select" value={preview} aria-label="Preview lines" onChange={(e) => setPreview(e.target.value)}>
          <option value="0">None</option>
          <option value="1">1 line</option>
          <option value="2">2 lines</option>
          <option value="3">3 lines</option>
        </select>
      </label>
      <div class="radios" role="group" aria-label="Density">
        <p class="f-label">Density</p>
        <label class="radio"><input type="radio" name="density" value="compact" checked={density === 'compact'} onChange={() => setDensity('compact')} /><span>Compact</span></label>
        <label class="radio"><input type="radio" name="density" value="comfortable" checked={density === 'comfortable'} onChange={() => setDensity('comfortable')} /><span>Comfortable</span></label>
      </div>
    </section>
    <section class="group">
      <h2 class="g-title">Notifications</h2>
      <p class="g-desc">When a message arrives while the app is in the background.</p>
      <label class="check"><input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} /><span>Show a notification for new mail</span></label>
      <label class="check"><input type="checkbox" checked={sounds} onChange={(e) => setSounds(e.target.checked)} /><span>Play a sound</span></label>
      <p class="g-note">Flagged senders always notify, even in Do Not Disturb.</p>
    </section>
    <div class="actions">
      <div class="btn btn-primary" role="button"><span>Save changes</span></div>
      <div class="btn" role="button"><span>Cancel</span></div>
    </div>
  </section>
}

export function App() @{
  const [view, setView] = useState(DEFAULT_VIEW);
  const [folder, setFolder] = useState('inbox');
  const [selected, setSelected] = useState(1);
  const list = folder === 'flagged' ? MESSAGES.filter((m) => m.flagged) : folder === 'inbox' ? MESSAGES : [];

  <main class="app">
    <header class="top">
      <h1 class="title">{view === 'settings' ? 'Settings' : 'Mail'}</h1>
      <div class="seg">
        <div class={view === 'inbox' ? 'seg-b seg-on' : 'seg-b'} role="button" onClick={() => setView('inbox')}><span>Mail</span></div>
        <div class={view === 'settings' ? 'seg-b seg-on' : 'seg-b'} role="button" onClick={() => setView('settings')}><span>Settings</span></div>
      </div>
    </header>
    @if (view === 'settings') {
      <Settings />
    } @else {
      <>
        <nav class="folders" aria-label="Folders">
          @for (const f of FOLDERS; key f.id) {
            <div class={f.id === folder ? 'folder folder-on' : 'folder'} role="button" onClick={() => setFolder(f.id)}>
              <span class="folder-label">{f.label}</span>
              // bake-allow aot-template-program -- parity fixture: an empty folder has no count badge, as in the browser reference
              @if (f.count > 0) {
                <span class="count">{String(f.count)}</span>
              }
            </div>
          }
        </nav>
        <div class="split">
          <section class="list-col" aria-label="Messages">
            <p class="list-head">{list.length + ' messages · ' + list.filter((m) => m.unread).length + ' unread'}</p>
            <ul class="list">
              @for (const m of list; key m.id) {
                <Item m={m} selected={selected} onOpen={setSelected} />
              }
            </ul>
          </section>
          <Reader />
        </div>
      </>
    }
  </main>
}
