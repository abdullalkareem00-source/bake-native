import { execFileSync } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { CACHE_DIR } from './fingerprint.ts';
import { NITRO_VERSION } from './nitro-version.ts';

const release = 'build/outputs/apk/release';
const bakeApk = (project) => `bn-android/${project}/${release}/${project}-release.apk`;
const specs = {
  A: [
    ['bakenative-octane', 'com.bakenative.bench.octane', 'bn-octane-ab', bakeApk('octane')],
    ['bakenative-react', 'com.bakenative.bench.react', 'bn-react-ab', bakeApk('react')],
    ['nitro-ui', 'com.example.nitrocoinlist', 'nitro-coinlist', `NitroCoinList/android/app/${release}/app-release.apk`],
    ['react-native', 'com.rnbencha18', 'rn-ab', 'apk-cache/rn-ab-release.apk'],
  ],
  B: [
    ['bakenative-octane', 'com.bakenative.bench.octane', 'bn-octane-ab', bakeApk('octane')],
    ['bakenative-react', 'com.bakenative.bench.react', 'bn-react-ab', bakeApk('react')],
    ['nitro-ui', 'com.example.nitroballs', 'nitro-balls', 'apk-cache/nitro-balls-release.apk'],
    ['react-native', 'com.rnbencha18', 'rn-ab', 'apk-cache/rn-ab-release.apk'],
  ],
  C: [
    ['bakenative-octane', 'com.bakenative.bench.norrow.octane', 'bn-norrow-octane', bakeApk('norrow-octane')],
    ['bakenative-react', 'com.bakenative.bench.norrow.react', 'bn-norrow-react', bakeApk('norrow-react')],
    ['nitro-ui', 'com.example.nitroballs', 'nitro-norrow', 'apk-cache/nitro-norrow-release.apk'],
    ['react-native', 'com.rnbencha18', 'rn-norrow', 'apk-cache/rn-norrow-release.apk'],
  ],
  D: [
    ['bakenative-octane', 'com.bakenative.bench.norrow.octane', 'bn-norrow-octane', bakeApk('norrow-octane')],
    ['bakenative-react', 'com.bakenative.bench.norrow.react', 'bn-norrow-react', bakeApk('norrow-react')],
    ['nitro-ui', 'com.example.nitroballs', 'nitro-norrow', 'apk-cache/nitro-norrow-release.apk'],
    ['react-native', 'com.rnbencha18', 'rn-norrow', 'apk-cache/rn-norrow-release.apk'],
  ],
  E: [
    ['bakenative-octane', 'com.bakenative.bench.large20.octane', 'bn-large20-octane', bakeApk('large20-octane')],
    ['bakenative-react', 'com.bakenative.bench.large20.react', 'bn-large20-react', bakeApk('large20-react')],
    ['nitro-ui', 'com.example.nitroballs', 'nitro-large20', 'apk-cache/nitro-large20-release.apk'],
    ['react-native', 'com.rnbencha18', 'rn-large20', 'apk-cache/rn-large20-release.apk'],
  ],
};

const sectionArmLabels = {
  A: {
    'bakenative-octane': {
      shortName: 'Bake Native (Octane)',
      name: 'Bake Native (Octane + `BakeRecyclerList`)',
    },
    'bakenative-react': {
      shortName: 'Bake Native (React)',
      name: 'Bake Native (React + `BakeRecyclerList`)',
    },
    'nitro-ui': {
      shortName: 'Nitro UI (List)',
      name: `Nitro UI (\`${NITRO_VERSION}\`, Static Hermes + \`List\`)`,
    },
    'react-native': {
      shortName: 'RN + LegendList',
      name: 'React Native (`0.88.1`, Fabric + `LegendList` + `react-native-svg`)',
    },
  },
  B: {
    'bakenative-octane': {
      shortName: 'Bake Native (Octane)',
      name: 'Bake Native (Octane + `ViewRef.setTransform`)',
    },
    'bakenative-react': {
      shortName: 'Bake Native (React)',
      name: 'Bake Native (React + `ViewRef.setTransform`)',
    },
    'nitro-ui': {
      shortName: 'Nitro UI (ViewRef)',
      name: `Nitro UI (\`${NITRO_VERSION}\`, Static Hermes + \`ViewRef.setTranslation\`)`,
    },
    'react-native': {
      shortName: 'RN + Reanimated',
      name: 'React Native (`0.88.1`, Fabric + `Reanimated`)',
    },
  },
  C: {
    'bakenative-octane': {
      shortName: 'Bake Native (Octane)',
      name: 'Bake Native (Octane, pre-baked snapshot)',
    },
    'bakenative-react': {
      shortName: 'Bake Native (React)',
      name: 'Bake Native (React, pre-baked snapshot)',
    },
    'nitro-ui': {
      shortName: 'Nitro UI (Static Hermes)',
      name: `Nitro UI (\`${NITRO_VERSION}\`, Static Hermes)`,
    },
    'react-native': {
      shortName: 'RN (Fabric)',
      name: 'React Native (`0.88.1`, Fabric)',
    },
  },
  D: {
    'bakenative-octane': {
      shortName: 'Bake Native (Octane)',
      name: 'Bake Native (Octane, pre-baked + Pre-Hermes event queue)',
    },
    'bakenative-react': {
      shortName: 'Bake Native (React)',
      name: 'Bake Native (React, pre-baked + Pre-Hermes event queue)',
    },
    'nitro-ui': {
      shortName: 'Nitro UI (Static Hermes)',
      name: `Nitro UI (\`${NITRO_VERSION}\`, Static Hermes)`,
    },
    'react-native': {
      shortName: 'RN (Fabric)',
      name: 'React Native (`0.88.1`, Fabric)',
    },
  },
  E: {
    'bakenative-octane': {
      shortName: 'Bake Native (Octane QRL)',
      name: 'Bake Native (Octane, pre-baked + Resumable QRL)',
    },
    'bakenative-react': {
      shortName: 'Bake Native (React Resumable)',
      name: 'Bake Native (React, pre-baked + Resumable Idle)',
    },
    'nitro-ui': {
      shortName: 'Nitro UI (Static Hermes)',
      name: `Nitro UI (\`${NITRO_VERSION}\`, Static Hermes)`,
    },
    'react-native': {
      shortName: 'RN (Fabric)',
      name: 'React Native (`0.88.1`, Fabric)',
    },
  },
};

export function androidWorkspace() {
  return process.env.BENCH_ANDROID_WORKSPACE || (process.platform === 'win32' ? 'C:/bakebuild/bench-a18' : null);
}

export function androidArms(section, param = 1000) {
  const workspace = androidWorkspace();
  const apkDir = process.env.BENCH_ANDROID_APKS || resolve(CACHE_DIR, 'apps/android');
  const mode = { A: 'coinlist', B: 'balls', C: 'cold_norrow', D: 'first_interaction', E: 'large20' }[section];
  return specs[section].map(([id, bundleId, artifact, source]) => {
    const isBakeNative = id.startsWith('bakenative-');
    const { shortName, name } = sectionArmLabels[section][id];
    const apkName = `${artifact}-release.apk`;
    const workspaceApk = workspace && resolve(workspace, source);
    const cachedApk = resolve(apkDir, apkName);
    const apkPath =
      process.env.BENCH_ANDROID_APKS || !workspaceApk || !existsSync(workspaceApk) ? cachedApk : workspaceApk;
    const extras = (video) => [
      '--es',
      'bench_mode',
      mode,
      '--es',
      'bench_label',
      `${video ? 'video' : 'bench'}-${section}-${id}${section === 'D' ? `-${param}ms` : ''}`,
      ...(section === 'C' || section === 'D' || section === 'E'
        ? []
        : [
            '--ei',
            'warmup_ms',
            String(section === 'A' ? (video ? 800 : 1500) : video ? 1000 : 2000),
            '--ei',
            'window_ms',
            video ? '9500' : '8000',
          ]),
      ...(section === 'B' ? ['--ei', 'ball_count', String(param)] : []),
      ...(section === 'D' ? ['--ei', 'tap_delay_ms', String(param)] : []),
      ...(section === 'E' ? ['--ei', 'tap_delay_ms', '0'] : []),
    ];
    return {
      id,
      name,
      shortName,
      isBakeNative,
      bundleId,
      apkPath,
      androidActivity: `${bundleId}/${isBakeNative ? 'com.bakenative.bench.BakeBenchActivity' : '.MainActivity'}`,
      launchArgs: extras(false),
      videoLaunchArgs: extras(true),
    };
  });
}

export function checkAndroidApks(arms) {
  const missing = [...new Set(arms.map((arm) => arm.apkPath).filter((path) => !existsSync(path)))];
  if (missing.length) {
    throw new Error(
      `Missing Android benchmark release APKs:\n  ${missing.join('\n  ')}\nUse BENCH_ANDROID_WORKSPACE for the prepared Android build workspace or BENCH_ANDROID_APKS for a directory of release APKs.`,
    );
  }
}

// Nitro UI B/C and React Native A/B vs C reuse package IDs. The APK, not just
// the package name, determines which workload is actually installed.
const installed = new Map();
export function ensureAndroidApkInstalled(serial, arm) {
  const key = `${serial}:${arm.bundleId}`;
  const apk = arm.apkPath;
  checkAndroidApks([arm]);
  const size = statSync(apk).size;
  if (installed.get(key) !== apk) {
    execFileSync('adb', ['-s', serial, 'install', '-r', apk], { stdio: 'inherit', timeout: 60_000 });
    installed.set(key, apk);
  }
  return size / (1024 * 1024);
}
