import { useEffect, useState } from 'react';
import { AppInfo } from '../native/app-info/AppInfo.native';
import { Linking } from '../native/linking/Linking.native';
import { SecureStorage } from '../native/secure-storage/SecureStorage.native';
import { Share } from '../native/share/Share.native';
import { StoreReview } from '../native/store-review/StoreReview.native';
import './styles.css';
import { FoldDemo } from './FoldDemo';
import {
  ALL_MODULES,
  MODULE_CATEGORIES,
  createInitialResults,
  resolveInitialModule,
  runVerifier,
  type ModuleSlug,
} from './verifiers';

interface AppInfoSummary {
  version: string;
  id: string;
  device: string;
  os: string;
}

// React twin of tests/registry-modules: verifies all 20 first-party BakeNative modules
// across web, iOS, macOS, Android and Windows. AppInfo constants are read inside useEffect.
export default function App({ module = '' }: { module?: string } = {}) {
  const [info, setInfo] = useState<AppInfoSummary | null>(null);
  const [review, setReview] = useState('review: not asked');
  const [secure, setSecure] = useState('secure: not read');
  const [settings, setSettings] = useState('settings: not opened');
  const [activeModule, setActiveModule] = useState<ModuleSlug | null>(() => resolveInitialModule(module));
  const [results, setResults] = useState<Record<ModuleSlug, string>>(() => createInitialResults());
  const [summary, setSummary] = useState('all: idle');

  useEffect(() => {
    try {
      const a = AppInfo;
      setInfo({
        version: `${a.appVersion} (${a.buildNumber})`,
        id: String(a.bundleId),
        device: `${a.deviceModel} / ${a.deviceName}`,
        os: `${a.osName} ${a.osVersion}`,
      });
    } catch {
      // Host shells that do not link AppInfo (e.g. minimal brownfield targets) keep placeholder info.
    }
    const resolved = resolveInitialModule(module);
    if (resolved) setActiveModule(resolved);
  }, [module]);

  const setModuleResult = (slug: ModuleSlug, text: string) => {
    setResults((prev) => ({ ...prev, [slug]: text }));
  };

  const runOne = async (slug: ModuleSlug) => {
    setModuleResult(slug, `${slug}: running`);
    const outcome = await runVerifier(slug);
    setModuleResult(slug, outcome.text);
    return outcome;
  };

  const runAll = async () => {
    setSummary('all: running');
    let passed = 0;
    const failed: string[] = [];
    for (const entry of ALL_MODULES) {
      const outcome = await runOne(entry.slug);
      if (outcome.ok) passed += 1;
      else failed.push(entry.slug);
    }
    const suffix = failed.length > 0 ? ` (${failed.join(', ')})` : '';
    setSummary(`all: ${passed}/${ALL_MODULES.length} passed${suffix}`);
  };

  const ask = async () => {
    try {
      const available = await StoreReview.isAvailable();
      if (available) await StoreReview.requestReview();
      setReview(`review: ${available ? 'requested' : 'unavailable'}`);
    } catch (e) {
      const err = e as { code?: string; message?: string } | null;
      setReview(`review: ${err?.code ?? 'error'} ${err?.message ?? e}`);
    }
  };

  const KEY = 'e2e-token';
  const EXPO = { format: 'expo-secure-store' as const };
  const secureCall = async (what: string, run: () => Promise<string>) => {
    try {
      setSecure(`secure: ${await run()}`);
    } catch (e) {
      const err = e as { code?: string } | null;
      setSecure(`secure: ${what} ${err?.code ?? 'error'}`);
    }
  };
  const save = () =>
    secureCall('save', async () => {
      await SecureStorage.setItem(KEY, 'secret-1');
      await SecureStorage.setItem(KEY, 'expo-1', EXPO);
      return 'saved';
    });
  const load = () =>
    secureCall(
      'load',
      async () =>
        `${await SecureStorage.getItem(KEY)} / ${await SecureStorage.getItem(KEY, EXPO)}`,
    );
  const loadSync = () =>
    secureCall(
      'load',
      async () =>
        `${SecureStorage.getItemSync(KEY)} / ${SecureStorage.getItemSync(KEY, EXPO)} (sync)`,
    );
  const clear = () =>
    secureCall('clear', async () => {
      await SecureStorage.deleteItem(KEY);
      await SecureStorage.deleteItem(KEY, EXPO);
      return 'cleared';
    });

  const openSettings = async (notifications: boolean) => {
    try {
      await (notifications ? Linking.openNotificationSettings() : Linking.openSettings());
      setSettings(`settings: opened ${notifications ? 'notifications' : 'app'}`);
    } catch (e) {
      const err = e as { code?: string } | null;
      setSettings(`settings: ${err?.code ?? 'error'}`);
    }
  };

  const openShare = async () => {
    try {
      const res = await Share.share({
        title: 'BakeNative',
        text: 'Native modules check',
        url: 'https://bake-native.com/',
      });
      setModuleResult('share', `share: opened action=${res.action}`);
    } catch (e) {
      const err = e as { code?: string; message?: string } | null;
      setModuleResult('share', `share: ${err?.code ?? 'error'} ${err?.message ?? e}`);
    }
  };

  const visibleCategories = activeModule
    ? MODULE_CATEGORIES.map((cat) => ({
        ...cat,
        modules: cat.modules.filter((m) => m.slug === activeModule),
      })).filter((cat) => cat.modules.length > 0)
    : MODULE_CATEGORIES;

  return (
    <main className="page">
      <div className="header">
        <h1 className="title">Registry modules</h1>
        {!activeModule && <FoldDemo />}
        <div className="toolbar">
          <button className="btn" data-testid="run-all" onClick={runAll}>
            Run all 20 modules
          </button>
          <p className="out" data-testid="run-all-summary">
            {summary}
          </p>
        </div>
        {activeModule ? (
          <div className="filter-bar">
            <p className="out" data-testid="active-filter">
              {'Focused: ' + activeModule}
            </p>
            <button className="btn" data-testid="show-all" onClick={() => setActiveModule(null)}>
              Show all 20
            </button>
          </div>
        ) : null}
      </div>

      {visibleCategories.map((cat) => (
        <section className="category" key={cat.id}>
          <h2 className="cat-title">{cat.label}</h2>
          {cat.modules.map((mod) => (
            <div className="card" data-testid={'card-' + mod.slug} key={mod.slug}>
              <div className="card-head">
                <span className="card-name">{mod.title}</span>
                <button className="btn" data-testid={'test-' + mod.slug} onClick={() => runOne(mod.slug)}>
                  {'Test ' + mod.title}
                </button>
                {mod.slug === 'share' ? (
                  <button className="btn" data-testid="share-open" onClick={openShare}>
                    Open share sheet
                  </button>
                ) : null}
              </div>
              <p className="out" data-testid={'result-' + mod.slug}>
                {results[mod.slug]}
              </p>

              {mod.slug === 'app-info' ? (
                <>
                  <p className="out" data-testid="app-version">
                    {'version: ' + (info ? info.version : '…')}
                  </p>
                  <p className="out" data-testid="bundle-id">
                    {'id: ' + (info ? info.id : '…')}
                  </p>
                  <p className="out" data-testid="device">
                    {'device: ' + (info ? info.device : '…')}
                  </p>
                  <p className="out" data-testid="os">
                    {'os: ' + (info ? info.os : '…')}
                  </p>
                </>
              ) : null}

              {mod.slug === 'store-review' ? (
                <>
                  <div className="row">
                    <button className="btn" data-testid="review" onClick={ask}>
                      Ask for a review
                    </button>
                  </div>
                  <p className="out" data-testid="review-result">
                    {review}
                  </p>
                </>
              ) : null}

              {mod.slug === 'secure-storage' ? (
                <>
                  <div className="row">
                    <button className="btn" data-testid="secure-save" onClick={save}>
                      Save
                    </button>
                    <button className="btn" data-testid="secure-load" onClick={load}>
                      Load
                    </button>
                    <button className="btn" data-testid="secure-load-sync" onClick={loadSync}>
                      Load sync
                    </button>
                    <button className="btn" data-testid="secure-clear" onClick={clear}>
                      Clear
                    </button>
                  </div>
                  <p className="out" data-testid="secure-result">
                    {secure}
                  </p>
                </>
              ) : null}

              {mod.slug === 'linking' ? (
                <>
                  <div className="row">
                    <button className="btn" data-testid="settings-app" onClick={() => openSettings(false)}>
                      App settings
                    </button>
                    <button className="btn" data-testid="settings-notifications" onClick={() => openSettings(true)}>
                      Notification settings
                    </button>
                  </div>
                  <p className="out" data-testid="settings-result">
                    {settings}
                  </p>
                </>
              ) : null}
            </div>
          ))}
        </section>
      ))}
    </main>
  );
}
