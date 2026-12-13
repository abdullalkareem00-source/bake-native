import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { APPLE_RUNTIME_DIR, materializeAppleRuntime } from './apple-runtime.js';
import type { MobileBuildOptions, MobileBuildTools } from './mobile-app.js';

// SwiftPM treats this binary target as immutable. After a checkout update it can
// still be present while missing symbols used by the new BakeNativeKit sources.
function needsAppleBuild(checkout: string, device: boolean) {
  const runtime = join(checkout, 'native/rust/artifacts/BakeNativeRust.xcframework');
  const slice = device ? 'ios-arm64' : 'ios-arm64-simulator';
  const stamp = statSync(join(runtime, 'Info.plist'), { throwIfNoEntry: false });
  if (!stamp || !existsSync(join(runtime, slice, 'libbake_abi.a'))) return true;
  const changed = (path: string): boolean => {
    const entry = statSync(path, { throwIfNoEntry: false });
    if (!entry) return false;
    if (!entry.isDirectory()) return entry.mtimeMs > stamp.mtimeMs;
    return readdirSync(path, { withFileTypes: true }).some((child) => {
      if (child.isSymbolicLink() || ['target', 'artifacts', '.build', 'tests', 'benches'].includes(child.name))
        return false;
      return changed(join(path, child.name));
    });
  };
  return ['native/rust', 'native/jsi', 'tools/build-rust-apple.sh'].some((path) => changed(join(checkout, path)));
}

// create-bake-app writes a single app target whose scheme and product match the project name.
export function readProject(host: string) {
  const text = readFileSync(join(host, 'project.yml'), 'utf8');
  const name = /^name:[ \t]*["']?([a-zA-Z0-9_-]+)["']?[ \t]*$/m.exec(text)?.[1];
  const runtime = /^ +BakeNative:\s*\r?\n +path:[ \t]*(.+)$/m
    .exec(text)?.[1]
    .trim()
    .replace(/^["']|["']$/g, '');
  if (!name || !runtime)
    throw new Error('Expected a create-bake-app ios/project.yml with a project name and local BakeNative package.');
  return { name, runtime: resolve(host, runtime) };
}

function stageResources(host: string, bundle: string, artifacts?: Record<string, string>) {
  const catalog = 'BakeNativeBrand.xcassets';
  const native = join(bundle, 'native-app');
  if (!existsSync(join(native, 'settings.yml'))) throw new Error('Set app in bake.config.ts for the iOS host.');
  const brand = join(host, 'App', catalog);
  rmSync(brand, { recursive: true, force: true });
  if (existsSync(join(native, catalog))) cpSync(join(native, catalog), brand, { recursive: true });
  const dest = join(host, 'App/Bundle');
  rmSync(dest, { recursive: true, force: true });
  mkdirSync(dest, { recursive: true });
  // Build reports can list both a folder and individual files inside it. Stage
  // each top-level resource once, keeping app.js and the host inputs out.
  const files = artifacts ? new Set(Object.keys(artifacts).map((name) => name.split(/[\\/]/)[0])) : readdirSync(bundle);
  for (const file of files) {
    if (
      !/^(?:app\.hbc|app\.css|manifest\.json|THIRD_PARTY_NOTICES\.(?:txt|json)|.+\.baked|assets|chunks|frames|fonts)$/.test(
        file,
      )
    )
      continue;
    const ext = file === 'chunks' ? '.hbc' : file === 'frames' ? '.baked' : undefined;
    cpSync(join(bundle, file), join(dest, file), {
      recursive: true,
      filter: ext ? (source) => source.endsWith(ext) || statSync(source).isDirectory() : undefined,
    });
  }
}

export function buildIosApp(opts: MobileBuildOptions, tools: MobileBuildTools, work: string) {
  if (tools.platform !== 'darwin') throw new Error('Building iOS apps requires macOS with Xcode and XcodeGen.');
  const { root, ipa, exportOptions } = opts;
  const host = join(root, 'ios');
  const project = readProject(host);
  const checkout = opts.bakenative ? resolve(opts.bakenative) : project.runtime;
  if (checkout === join(root, APPLE_RUNTIME_DIR)) materializeAppleRuntime(root);
  else {
    if (!existsSync(join(checkout, 'Package.swift')))
      throw new Error(`BakeNative Swift package missing at ${checkout}. Pass --bakenative <checkout>.`);
    const rust = join(checkout, 'tools/build-rust-apple.sh');
    if (existsSync(rust) && needsAppleBuild(checkout, !!(opts.device || ipa)))
      tools.exec('sh', [rust], { cwd: checkout });
  }
  stageResources(host, join(root, 'dist/ios'), opts.artifacts);
  const name = project.name;
  const derived = join(root, '.bake/ios/DerivedData');
  const spec = join(work, 'project.json');
  // XcodeGen merges the config with the user's spec, leaving the source spec untouched.
  writeFileSync(
    spec,
    JSON.stringify({
      include: [{ path: 'project.yml', relativePaths: false }],
      packages: { BakeNative: { path: checkout } },
      options: opts.iosMinimumOSVersion ? { deploymentTarget: { iOS: opts.iosMinimumOSVersion } } : undefined,
      targets: { [name]: { info: { properties: opts.permissions?.iosInfoPlist ?? {} } } },
    }),
  );
  tools.exec('xcodegen', ['generate', '--project-root', '.', '--project', '.', '--spec', spec], { cwd: host });
  const device = opts.device || ipa;
  const config = opts.release || ipa ? 'Release' : 'Debug';
  const platform = device ? 'iOS' : 'iOS Simulator';
  const destination =
    opts.deviceId && !ipa ? `platform=${platform},id=${opts.deviceId}` : `generic/platform=${platform}`;
  const team = opts.team || tools.env.DEVELOPMENT_TEAM;
  const args = [
    '-quiet',
    '-project',
    `${name}.xcodeproj`,
    '-scheme',
    name,
    '-configuration',
    config,
    '-destination',
    destination,
    '-derivedDataPath',
    derived,
    ...(opts.run && device && opts.deviceId ? ['-allowProvisioningDeviceRegistration'] : []),
    ...(device ? ['-allowProvisioningUpdates', ...(team ? [`DEVELOPMENT_TEAM=${team}`] : [])] : ['ARCHS=arm64']),
  ];
  if (!ipa) {
    tools.exec('xcodebuild', [...args, 'build'], { cwd: host });
    return join(derived, 'Build/Products', `${config}-${device ? 'iphoneos' : 'iphonesimulator'}`, `${name}.app`);
  }
  const archive = join(work, `${name}.xcarchive`);
  const exported = join(work, 'export');
  const plist = exportOptions ? resolve(exportOptions) : join(work, 'ExportOptions.plist');
  if (exportOptions && !existsSync(plist)) throw new Error(`Export options file missing at ${plist}.`);
  if (!exportOptions)
    writeFileSync(
      plist,
      `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict><key>method</key><string>debugging</string>
<key>signingStyle</key><string>automatic</string></dict></plist>\n`,
    );
  tools.exec('xcodebuild', [...args, '-archivePath', archive, 'archive'], { cwd: host });
  tools.exec(
    'xcodebuild',
    [
      '-exportArchive',
      '-archivePath',
      archive,
      '-exportPath',
      exported,
      '-exportOptionsPlist',
      plist,
      '-allowProvisioningUpdates',
    ],
    { cwd: host },
  );
  const files = readdirSync(exported).filter((file) => file.endsWith('.ipa'));
  if (files.length !== 1) throw new Error(`Expected a single exported IPA, found ${files.length}.`);
  return join(exported, files[0]);
}
