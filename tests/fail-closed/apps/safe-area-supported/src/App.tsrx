// expect: (none)
// target: android
// A header under the status bar and a composer above the home indicator, as on the web.

export function App() @{
  <>
    <div class="header">Chat</div>
    <div class="composer" style={{ paddingLeft: 'max(env(safe-area-inset-left), 8px)' }}>Message</div>
    <style>
      :root { --safe-bottom: env(safe-area-inset-bottom); }
      .header { padding-top: env(safe-area-inset-top); height: calc(44px + env(safe-area-inset-top)); background-color: #eef; }
      .composer { position: absolute; left: 0; right: 0; bottom: 0; padding-bottom: max(var(--safe-bottom), 12px); }
    </style>
  </>
}
