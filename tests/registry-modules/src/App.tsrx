import { useEffect, useState } from 'octane';
import { AppInfo } from '../native/app-info/AppInfo.native';
import { Linking } from '../native/linking/Linking.native';
import { SecureStorage } from '../native/secure-storage/SecureStorage.native';
import { Share } from '../native/share/Share.native';
import { StoreReview } from '../native/store-review/StoreReview.native';
import { FoldDemo } from './FoldDemo.tsrx';
import {
  ALL_MODULES,
  MODULE_CATEGORIES,
  createInitialResults,
  resolveInitialModule,
  runVerifier,
} from './verifiers';

const SYSTEM_SLUGS = new Set(MODULE_CATEGORIES[0].modules.map((m) => m.slug));
const BEHAVIOR_MODULES = MODULE_CATEGORIES[1].modules;
const DEVICE_MODULES = MODULE_CATEGORIES[2].modules;
const STORAGE_MODULES = MODULE_CATEGORIES[3].modules;

// Verifies all 20 first-party BakeNative registry modules (System, Behavior Primitives,
// Device & Hardware, Storage & Security) across web, iOS, macOS, Android and Windows.
// AppInfo constants are read inside useEffect after the first commit (never during bake).
export function App({ module = undefined }) @{
  const [info, setInfo] = useState(null);
  const [review, setReview] = useState('review: not asked');
  const [secure, setSecure] = useState('secure: not read');
  const [settings, setSettings] = useState('settings: not opened');
  const [activeModule, setActiveModule] = useState(() => resolveInitialModule(module));
  const [results, setResults, getResults] = useState(() => createInitialResults());
  const [summary, setSummary] = useState('all: idle');

  useEffect(() => {
    const a = AppInfo;
    setInfo({
      version: `${a.appVersion} (${a.buildNumber})`,
      id: String(a.bundleId),
      device: `${a.deviceModel} / ${a.deviceName}`,
      os: `${a.osName} ${a.osVersion}`,
    });
    const resolved = resolveInitialModule(module);
    if (resolved) setActiveModule(resolved);
  }, []);

  const setModuleResult = (slug, text) => {
    setResults({ ...getResults(), [slug]: text });
  };

  const runOne = async (slug) => {
    setModuleResult(slug, `${slug}: running`);
    const outcome = await runVerifier(slug);
    setModuleResult(slug, outcome.text);
    return outcome;
  };

  const runAll = async () => {
    setSummary('all: running');
    let passed = 0;
    const failed = [];
    for (const entry of ALL_MODULES) {
      const outcome = await runOne(entry.slug);
      if (outcome.ok) passed += 1;
      else failed.push(entry.slug);
    }
    const suffix = failed.length > 0 ? ` (${failed.join(', ')})` : '';
    setSummary(`all: ${passed}/${ALL_MODULES.length} passed${suffix}`);
  };

  // StoreReview: rating prompt (StoreKit, Play In-App Review), or unavailable.
  const ask = async () => {
    try {
      const available = await StoreReview.isAvailable();
      if (available) await StoreReview.requestReview();
      setReview(`review: ${available ? 'requested' : 'unavailable'}`);
    } catch (e) {
      setReview(`review: ${e?.code ?? 'error'} ${e?.message ?? e}`);
    }
  };

  // SecureStorage: default layout and expo-secure-store layout across relaunches.
  const KEY = 'e2e-token';
  const EXPO = { format: 'expo-secure-store' };
  const secureCall = async (what, run) => {
    try {
      setSecure(`secure: ${await run()}`);
    } catch (e) {
      setSecure(`secure: ${what} ${e?.code ?? 'error'}`);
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

  // Linking.openSettings / openNotificationSettings.
  const openSettings = async (notifications) => {
    try {
      await (notifications ? Linking.openNotificationSettings() : Linking.openSettings());
      setSettings(`settings: opened ${notifications ? 'notifications' : 'app'}`);
    } catch (e) {
      setSettings(`settings: ${e?.code ?? 'error'}`);
    }
  };

  // Interactive Share sheet trigger (non-blocking contract check lives in test-share).
  const openShare = async () => {
    try {
      const res = await Share.share({
        title: 'BakeNative',
        text: 'Native modules check',
        url: 'https://bake-native.com/',
      });
      setModuleResult('share', `share: opened action=${res.action}`);
    } catch (e) {
      setModuleResult('share', `share: ${e?.code ?? 'error'} ${e?.message ?? e}`);
    }
  };

  const showSystem = !activeModule || SYSTEM_SLUGS.has(activeModule);
  const visibleBehavior = activeModule
    ? BEHAVIOR_MODULES.filter((m) => m.slug === activeModule)
    : BEHAVIOR_MODULES;
  const visibleDevice = activeModule
    ? DEVICE_MODULES.filter((m) => m.slug === activeModule)
    : DEVICE_MODULES;
  const visibleStorage = activeModule
    ? STORAGE_MODULES.filter((m) => m.slug === activeModule)
    : STORAGE_MODULES;

  <>
    <style>
      .page {
        display: flex;
        flex-direction: column;
        gap: 12px;
        padding: 16px;
        font-family: system-ui;
      }
      .header {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .title {
        font-size: 20px;
        font-weight: 700;
        margin: 0;
      }
      .toolbar {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
      }
      .filter-bar {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
        padding: 8px 10px;
        border: 1px solid #cbd5e1;
        border-radius: 8px;
        background-color: #f1f5f9;
      }
      .category {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .cat-title {
        font-size: 15px;
        font-weight: 600;
        margin: 4px 0 0 0;
        color: #334155;
      }
      .card {
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding: 10px 12px;
        border: 1px solid #d4d4d8;
        border-radius: 8px;
        background-color: #fafafa;
      }
      .card-head {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
      }
      .card-name {
        font-size: 14px;
        font-weight: 600;
        margin: 0;
      }
      .row {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .btn {
        padding: 6px 10px;
        border: 1px solid #94a3b8;
        border-radius: 6px;
        background-color: #ffffff;
        color: #0f172a;
        font-size: 13px;
      }
      .out {
        margin: 0;
        font-size: 13px;
        color: #1e293b;
      }
    </style>
    <main class="page">
      <div class="header">
        <h1 class="title">{'Registry modules'}</h1>
        @if (!activeModule) { <FoldDemo /> }
        <div class="toolbar">
          <button class="btn" data-testid="run-all" onClick={runAll}>{'Run all 20 modules'}</button>
          <p class="out" data-testid="run-all-summary">{summary}</p>
        </div>
        @if (activeModule) {
          <div class="filter-bar">
            <p class="out" data-testid="active-filter">{'Focused: ' + activeModule}</p>
            <button class="btn" data-testid="show-all" onClick={() => setActiveModule(null)}>{'Show all 20'}</button>
          </div>
        }
      </div>

      @if (showSystem) {
        <section class="category">
          <h2 class="cat-title">{'System (7)'}</h2>

          @if (!activeModule || activeModule === 'app-info') {
            <div class="card" data-testid="card-app-info">
              <div class="card-head">
                <span class="card-name">{'AppInfo'}</span>
                <button class="btn" data-testid="test-app-info" onClick={() => runOne('app-info')}>
                  {'Test AppInfo'}
                </button>
              </div>
              <p class="out" data-testid="result-app-info">{results['app-info']}</p>
              <p class="out" data-testid="app-version">{'version: ' + (info ? info.version : '…')}</p>
              <p class="out" data-testid="bundle-id">{'id: ' + (info ? info.id : '…')}</p>
              <p class="out" data-testid="device">{'device: ' + (info ? info.device : '…')}</p>
              <p class="out" data-testid="os">{'os: ' + (info ? info.os : '…')}</p>
            </div>
          }

          @if (!activeModule || activeModule === 'store-review') {
            <div class="card" data-testid="card-store-review">
              <div class="card-head">
                <span class="card-name">{'StoreReview'}</span>
                <button class="btn" data-testid="test-store-review" onClick={() => runOne('store-review')}>
                  {'Test StoreReview'}
                </button>
              </div>
              <p class="out" data-testid="result-store-review">{results['store-review']}</p>
              <div class="row">
                <button class="btn" data-testid="review" onClick={ask}>{'Ask for a review'}</button>
              </div>
              <p class="out" data-testid="review-result">{review}</p>
            </div>
          }

          @if (!activeModule || activeModule === 'secure-storage') {
            <div class="card" data-testid="card-secure-storage">
              <div class="card-head">
                <span class="card-name">{'SecureStorage'}</span>
                <button class="btn" data-testid="test-secure-storage" onClick={() => runOne('secure-storage')}>
                  {'Test SecureStorage'}
                </button>
              </div>
              <p class="out" data-testid="result-secure-storage">{results['secure-storage']}</p>
              <div class="row">
                <button class="btn" data-testid="secure-save" onClick={save}>{'Save'}</button>
                <button class="btn" data-testid="secure-load" onClick={load}>{'Load'}</button>
                <button class="btn" data-testid="secure-load-sync" onClick={loadSync}>{'Load sync'}</button>
                <button class="btn" data-testid="secure-clear" onClick={clear}>{'Clear'}</button>
              </div>
              <p class="out" data-testid="secure-result">{secure}</p>
            </div>
          }

          @if (!activeModule || activeModule === 'linking') {
            <div class="card" data-testid="card-linking">
              <div class="card-head">
                <span class="card-name">{'Linking'}</span>
                <button class="btn" data-testid="test-linking" onClick={() => runOne('linking')}>
                  {'Test Linking'}
                </button>
              </div>
              <p class="out" data-testid="result-linking">{results['linking']}</p>
              <div class="row">
                <button class="btn" data-testid="settings-app" onClick={() => openSettings(false)}>
                  {'App settings'}
                </button>
                <button class="btn" data-testid="settings-notifications" onClick={() => openSettings(true)}>
                  {'Notification settings'}
                </button>
              </div>
              <p class="out" data-testid="settings-result">{settings}</p>
            </div>
          }

          @if (!activeModule || activeModule === 'clipboard') {
            <div class="card" data-testid="card-clipboard">
              <div class="card-head">
                <span class="card-name">{'Clipboard'}</span>
                <button class="btn" data-testid="test-clipboard" onClick={() => runOne('clipboard')}>
                  {'Test Clipboard'}
                </button>
              </div>
              <p class="out" data-testid="result-clipboard">{results['clipboard']}</p>
            </div>
          }

          @if (!activeModule || activeModule === 'haptics') {
            <div class="card" data-testid="card-haptics">
              <div class="card-head">
                <span class="card-name">{'Haptics'}</span>
                <button class="btn" data-testid="test-haptics" onClick={() => runOne('haptics')}>
                  {'Test Haptics'}
                </button>
              </div>
              <p class="out" data-testid="result-haptics">{results['haptics']}</p>
            </div>
          }

          @if (!activeModule || activeModule === 'share') {
            <div class="card" data-testid="card-share">
              <div class="card-head">
                <span class="card-name">{'Share'}</span>
                <button class="btn" data-testid="test-share" onClick={() => runOne('share')}>
                  {'Test Share'}
                </button>
                <button class="btn" data-testid="share-open" onClick={openShare}>{'Open share sheet'}</button>
              </div>
              <p class="out" data-testid="result-share">{results['share']}</p>
            </div>
          }
        </section>
      }

      @if (visibleBehavior.length > 0) {
        <section class="category">
          <h2 class="cat-title">{'Behavior Primitives (4)'}</h2>
          @for (const mod of visibleBehavior; key mod.slug) {
            <div class="card" data-testid={'card-' + mod.slug}>
              <div class="card-head">
                <span class="card-name">{mod.title}</span>
                <button class="btn" data-testid={'test-' + mod.slug} onClick={() => runOne(mod.slug)}>
                  {'Test ' + mod.title}
                </button>
              </div>
              <p class="out" data-testid={'result-' + mod.slug}>{results[mod.slug]}</p>
            </div>
          }
        </section>
      }

      @if (visibleDevice.length > 0) {
        <section class="category">
          <h2 class="cat-title">{'Device & Hardware (7)'}</h2>
          @for (const mod of visibleDevice; key mod.slug) {
            <div class="card" data-testid={'card-' + mod.slug}>
              <div class="card-head">
                <span class="card-name">{mod.title}</span>
                <button class="btn" data-testid={'test-' + mod.slug} onClick={() => runOne(mod.slug)}>
                  {'Test ' + mod.title}
                </button>
              </div>
              <p class="out" data-testid={'result-' + mod.slug}>{results[mod.slug]}</p>
            </div>
          }
        </section>
      }

      @if (visibleStorage.length > 0) {
        <section class="category">
          <h2 class="cat-title">{'Storage & Security (2)'}</h2>
          @for (const mod of visibleStorage; key mod.slug) {
            <div class="card" data-testid={'card-' + mod.slug}>
              <div class="card-head">
                <span class="card-name">{mod.title}</span>
                <button class="btn" data-testid={'test-' + mod.slug} onClick={() => runOne(mod.slug)}>
                  {'Test ' + mod.title}
                </button>
              </div>
              <p class="out" data-testid={'result-' + mod.slug}>{results[mod.slug]}</p>
            </div>
          }
        </section>
      }
    </main>
  </>
}
