import { useState } from 'octane';
import { locale, setLocale } from '@bake-native/octane';
import { STRINGS } from './strings.js';

// One screen per locale (bake.config.ts locales: en, ko, ar): the build bakes app.baked (en),
// app.ko.baked and app.ar.baked (right to left: <html dir="rtl">), the device opens the one its
// languages pick, and JS renders the same text, so the first screen is adopted as it is (no
// remount, nothing moves). The action saves Korean or clears that choice when already in Korean.
// The next launch opens the first screen baked for the saved or OS-selected language.
export function App() @{
  const tag = locale();
  const t = STRINGS[tag] ?? STRINGS.en;
  const [saved, setSaved] = useState(false);
  const save = () => {
    setLocale(tag === 'ko' ? null : 'ko');
    setSaved(true);
  };

  <>
    <style>
      .page { display: flex; flex-direction: column; gap: 12px; padding: 24px 16px; font-family: system-ui; }
      h1 { margin: 0; font-size: 28px; }
      .sub { margin: 0; color: #555; font-size: 15px; }
      .row { padding: 12px; border: 1px solid #ddd; border-radius: 10px; font-size: 17px; }
      .action { align-self: flex-start; padding: 10px 16px; border-radius: 999px; background: #111; color: #fff; font-size: 15px; }
    </style>
    <main class="page" data-testid="page" data-locale={tag}>
      <h1 data-testid="title">{t.title}</h1>
      <p class="sub" data-testid="subtitle">{t.subtitle}</p>
      @for (const r of t.rows; key r) {
        <div class="row" data-testid="row">{r}</div>
      }
      <div class="action" role="button" data-testid="action" onClick={save}>{saved ? t.saved : t.action}</div>
    </main>
  </>
}
