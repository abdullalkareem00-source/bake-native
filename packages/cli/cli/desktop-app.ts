import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  mergeComponents,
  NOTICES_JSON,
  readNoticesJson,
  writeOutputNotices,
  type NoticeComponent,
} from '../src/notices.ts';
import { COMPAT, toolchainDir } from '../src/compat.js';
import { packageRoot } from '../src/package-root.js';
import { execTool } from '../src/tool-run.js';
import { repo } from '../src/toolchain.js';
import type { ResolvedDmgInstaller, ResolvedMacPackage, ResolvedResource, ResolvedWindowsPackage } from './config.js';
import type { standaloneApp } from './standalone-app.js';
import { nativeLink } from './native.js';

type Target = 'mac' | 'windows';
type App = ReturnType<NonNullable<ReturnType<typeof standaloneApp>>['resolveDesktop']>;
export type DesktopPackageResult = { output: string; installer?: string };

const xml = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const nsisPath = (text: string) => text.replaceAll('$', '$$');

function cargoBinaryName(cargoTomlPath: string): string | undefined {
  const toml = readFileSync(cargoTomlPath, 'utf8');
  const binMatch = /\[\[bin\]\][\s\S]*?^name\s*=\s*"([^"]+)"/m.exec(toml);
  if (binMatch?.[1]) return binMatch[1];
  const pkgMatch = /^\[package\][\s\S]*?^name\s*=\s*"([^"]+)"/m.exec(toml);
  return pkgMatch?.[1];
}

function validateInstallerVersion(version: string | undefined): string {
  const v = (version ?? '').trim();
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(v);
  if (!m || [m[1], m[2], m[3]].some((part) => Number(part) > 65535)) {
    throw new Error(
      `Desktop installer packaging requires package.json "version" to be N.N.N with each number <= 65535 (got ${JSON.stringify(version ?? '')}).`,
    );
  }
  return v;
}

function stageResources(resources: ResolvedResource[], destRoot: string, forbiddenTopNames: Set<string>) {
  for (const res of resources) {
    const top = res.dest.split('/')[0].toLowerCase();
    if (forbiddenTopNames.has(top)) {
      throw new Error(`Resource destination "${res.dest}" collides with generated file "${res.dest.split('/')[0]}".`);
    }
    const targetPath = join(destRoot, ...res.dest.split('/'));
    mkdirSync(dirname(targetPath), { recursive: true });
    cpSync(res.src, targetPath, { recursive: true });
  }
}

function findMakeNsis(): string {
  const candidates = [
    process.env.MAKENSIS,
    'makensis',
    'C:\\Program Files (x86)\\NSIS\\makensis.exe',
    'C:\\Program Files\\NSIS\\makensis.exe',
  ].filter((c): c is string => Boolean(c));
  for (const candidate of candidates) {
    try {
      if (candidate !== 'makensis' && !existsSync(candidate)) continue;
      const out = execTool(candidate, ['/VERSION'], { timeoutSec: 15 });
      const major = /^v?(\d+)/i.exec(out.trim())?.[1];
      if (!major || Number(major) < 3) {
        throw new Error(`NSIS 3 or newer is required (found ${out.trim()} at ${candidate}).`);
      }
      return candidate;
    } catch (e: any) {
      if (e?.message?.includes('NSIS 3 or newer')) throw e;
    }
  }
  throw new Error(
    'Windows NSIS installer packaging requires makensis (NSIS 3+). Install NSIS or set MAKENSIS to makensis.exe.',
  );
}

function generateNsisScript({
  installMode,
  hooks,
  stagedFiles,
  resources,
}: {
  installMode: 'perUser' | 'perMachine';
  hooks?: string;
  stagedFiles: string[];
  resources: ResolvedResource[];
}): string {
  const isMachine = installMode === 'perMachine';
  const reqLevel = isMachine ? 'admin' : 'user';
  const regRoot = isMachine ? 'HKLM' : 'HKCU';
  const installDir = isMachine ? '$PROGRAMFILES64\\${PRODUCTNAME}' : '$LOCALAPPDATA\\${PRODUCTNAME}';
  const shellCtx = isMachine ? 'all' : 'current';

  const hooksInclude = hooks ? `!include "${nsisPath(hooks)}"` : '';
  const deleteResourcePre = resources
    .map((r) => {
      const winDest = nsisPath(r.dest.replaceAll('/', '\\'));
      return r.isDir ? `  RMDir /r "$INSTDIR\\${winDest}"` : `  Delete "$INSTDIR\\${winDest}"`;
    })
    .join('\n');
  const deleteStagedFiles = stagedFiles.map((f) => `  Delete "$INSTDIR\\${nsisPath(f)}"`).join('\n');

  const template = readFileSync(join(packageRoot, 'templates/windows-installer.nsi'), 'utf8');
  return template
    .replaceAll('__HOOKS_INCLUDE__', hooksInclude)
    .replaceAll('__INSTALL_DIR__', installDir)
    .replaceAll('__REG_ROOT__', regRoot)
    .replaceAll('__REQ_LEVEL__', reqLevel)
    .replaceAll('__SHELL_CTX__', shellCtx)
    .replaceAll('__DELETE_RESOURCES__', deleteResourcePre)
    .replaceAll('__DELETE_STAGED_FILES__', deleteStagedFiles);
}

function buildMacDmg({
  appDir,
  appLeaf,
  work,
  dmg,
  volumeName,
  outDmgPath,
}: {
  appDir: string;
  appLeaf: string;
  work: string;
  dmg: ResolvedDmgInstaller;
  volumeName: string;
  outDmgPath: string;
}) {
  const dmgStage = join(work, 'dmg-stage');
  mkdirSync(dmgStage, { recursive: true });
  execTool('ditto', [appDir, join(dmgStage, appLeaf)]);
  symlinkSync('/Applications', join(dmgStage, 'Applications'));

  if (!dmg.styled) {
    execTool(
      'hdiutil',
      ['create', '-volname', volumeName, '-srcfolder', dmgStage, '-ov', '-format', 'UDZO', outDmgPath],
      { timeoutSec: 300 },
    );
    return;
  }

  let bgFileName: string | undefined;
  if (dmg.background) {
    const bgDir = join(dmgStage, '.background');
    mkdirSync(bgDir, { recursive: true });
    bgFileName = basename(dmg.background);
    cpSync(dmg.background, join(bgDir, bgFileName));
  }

  const rwDmg = join(work, 'rw.dmg');
  execTool('hdiutil', ['create', '-volname', volumeName, '-srcfolder', dmgStage, '-ov', '-format', 'UDRW', rwDmg], {
    timeoutSec: 300,
  });

  const mountRoot = join(work, 'dmg-mount');
  mkdirSync(mountRoot, { recursive: true });
  const attachOut = execTool(
    'hdiutil',
    ['attach', '-readwrite', '-noverify', '-noautoopen', '-nobrowse', '-mountpoint', mountRoot, rwDmg],
    { timeoutSec: 120 },
  );
  const devMatch = /^(\/dev\/disk\d+)/m.exec(attachOut);
  const device = devMatch?.[1];

  try {
    const w = dmg.window ?? { x: 200, y: 120, width: 600, height: 400 };
    const iconSize = dmg.iconSize ?? 128;
    const textSize = dmg.textSize ?? 13;
    const appPos = dmg.appPosition ?? [Math.round(w.width * 0.28), Math.round(w.height * 0.48)];
    const appsPos = dmg.applicationsPosition ?? [Math.round(w.width * 0.72), Math.round(w.height * 0.48)];
    const script = [
      'on run argv',
      '  set mountPath to item 1 of argv',
      '  set appLeaf to item 2 of argv',
      '  set bgName to item 3 of argv',
      '  set winL to (item 4 of argv) as integer',
      '  set winT to (item 5 of argv) as integer',
      '  set winR to (item 6 of argv) as integer',
      '  set winB to (item 7 of argv) as integer',
      '  set icoSz to (item 8 of argv) as integer',
      '  set txtSz to (item 9 of argv) as integer',
      '  set appX to (item 10 of argv) as integer',
      '  set appY to (item 11 of argv) as integer',
      '  set appsX to (item 12 of argv) as integer',
      '  set appsY to (item 13 of argv) as integer',
      '  tell application "Finder"',
      '    set diskRef to (POSIX file mountPath) as alias',
      '    open diskRef',
      '    set w to container window of diskRef',
      '    set current view of w to icon view',
      '    set toolbar visible of w to false',
      '    set statusbar visible of w to false',
      '    set bounds of w to {winL, winT, winR, winB}',
      '    set opts to icon view options of w',
      '    set arrangement of opts to not arranged',
      '    set icon size of opts to icoSz',
      '    set text size of opts to txtSz',
      '    if bgName is not "" then',
      '      set background picture of opts to file (".background:" & bgName) of diskRef',
      '    end if',
      '    set position of item appLeaf of diskRef to {appX, appY}',
      '    set position of item "Applications" of diskRef to {appsX, appsY}',
      '    close w',
      '    open diskRef',
      '    delay 1',
      '    close w',
      '  end tell',
      'end run',
    ].join('\n');
    const scriptPath = join(work, 'layout.applescript');
    writeFileSync(scriptPath, script);
    execTool(
      'osascript',
      [
        scriptPath,
        mountRoot,
        appLeaf,
        bgFileName ?? '',
        String(w.x),
        String(w.y),
        String(w.x + w.width),
        String(w.y + w.height),
        String(iconSize),
        String(textSize),
        String(appPos[0]),
        String(appPos[1]),
        String(appsPos[0]),
        String(appsPos[1]),
      ],
      { timeoutSec: 60 },
    );
  } finally {
    if (device) {
      try {
        execTool('hdiutil', ['detach', device], { timeoutSec: 60 });
      } catch {
        execTool('hdiutil', ['detach', '-force', device], { timeoutSec: 60 });
      }
    }
  }

  execTool('hdiutil', ['convert', rwDmg, '-format', 'UDZO', '-imagekey', 'zlib-level=9', '-ov', '-o', outDmgPath], {
    timeoutSec: 300,
  });
}

export function desktopPackager({
  root,
  out,
  bundleOut = out,
  target,
  app,
  macPackage,
  windowsPackage,
  bakenative,
  viewport,
  release = true,
  skipInstaller = false,
}: {
  root: string;
  out: string;
  bundleOut?: string;
  target: Target;
  app: App;
  macPackage?: ResolvedMacPackage;
  windowsPackage?: ResolvedWindowsPackage;
  bakenative?: string;
  viewport: string;
  release?: boolean;
  skipInstaller?: boolean;
}): (artifacts: Record<string, string>) => Promise<DesktopPackageResult> {
  if (target === 'mac' ? process.platform !== 'darwin' : process.platform !== 'win32' || process.arch !== 'x64')
    throw new Error(`Run standalone ${target} packaging on ${target === 'mac' ? 'macOS' : 'Windows x64'}.`);
  const host = join(root, target === 'mac' ? 'macos' : 'windows');
  if (!existsSync(join(host, 'Cargo.toml')))
    throw new Error(
      `Missing the standalone GPUI host at ${host}. Generate one with pnpm create bake-app --targets ${target}.`,
    );
  if (bakenative !== undefined && !bakenative.trim()) {
    throw new Error('--bakenative must be a path to a BakeNative source checkout.');
  }
  const checkout = bakenative
    ? resolve(bakenative)
    : existsSync(join(repo, 'native/rust/Cargo.toml'))
      ? repo
      : undefined;
  if (!checkout)
    throw new Error(
      `${target === 'mac' ? 'macOS' : 'Windows'} standalone GPUI packaging requires --bakenative <checkout>.`,
    );
  if (!existsSync(join(checkout, 'native/rust/Cargo.toml'))) {
    throw new Error(`--bakenative ${checkout}: not a BakeNative checkout (missing native/rust/Cargo.toml).`);
  }

  const pkg: { name: string; version?: string } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const words = (pkg.name?.split('/').at(-1) ?? '').split('-').filter(Boolean);
  const derivedProduct = words.map((word) => word[0].toUpperCase() + word.slice(1)).join('');
  const cargoBin = cargoBinaryName(join(host, 'Cargo.toml'));
  const product = cargoBin && /^[A-Za-z][A-Za-z0-9_-]*$/.test(cargoBin) ? cargoBin : derivedProduct;
  if (!/^[A-Za-z][A-Za-z0-9_-]*$/.test(product))
    throw new Error(
      'Keep the project name generated by create-bake-app in package.json or set [[bin]] name in Cargo.toml.',
    );
  const name = app.name ?? words.map((word) => word[0].toUpperCase() + word.slice(1)).join(' ');
  const [width, height] = viewport.split('x').map(Number);
  if (![width, height].every((n) => Number.isSafeInteger(n) && n > 0 && n <= 16384))
    throw new Error('Desktop standalone viewport requires a whole-number width and height from 1 to 16384.');
  const shell = { name, appId: app.appId, width, height, window: app.window, tray: app.tray };
  const wantsInstaller = !skipInstaller && (target === 'mac' ? Boolean(macPackage?.dmg) : Boolean(windowsPackage?.nsis));
  const installerVersion = wantsInstaller ? validateInstallerVersion(pkg.version) : undefined;
  const makensisBin = !skipInstaller && target === 'windows' && windowsPackage?.nsis ? findMakeNsis() : undefined;

  /**
   * The runtime's third-party notices: from a BakeNative checkout, made from its sources
   * (tools/release/third-party.ts runtimeInventory, the same data as the release's); else the
   * ones the prebuilt framework carries.
   */
  const runtimeNotices = async (
    kind: 'apple' | 'windows',
    opts: Record<string, unknown>,
  ): Promise<NoticeComponent[]> => {
    const tool = checkout && join(checkout, 'tools/release/third-party.ts');
    if (!tool || !existsSync(tool))
      throw new Error(
        `the ${kind} runtime's third-party notices need the BakeNative checkout's tools/release/third-party.ts`,
      );
    const { runtimeComponents } = await import(pathToFileURL(tool).href);
    return runtimeComponents(kind, opts);
  };
  /** THIRD_PARTY_NOTICES.txt / .json of the output in `dir`: the bundle's (artifacts) and the runtime's. */
  const writeNotices = (dir: string, title: string, artifacts: Record<string, string>, runtime: NoticeComponent[]) => {
    const bundle = artifacts[NOTICES_JSON];
    if (!bundle || !existsSync(bundle))
      throw new Error(`the ${target} bundle has no ${NOTICES_JSON}: rebuild it with this bake`);
    writeOutputNotices(dir, {
      title,
      generator: `bake package desktop (@bake-native/core ${COMPAT['@bake-native/core']})`,
      components: mergeComponents(readNoticesJson(bundle), runtime),
    });
  };

  return async (artifacts: Record<string, string>) => {
    const dest = join(out, 'standalone');
    mkdirSync(dest, { recursive: true });
    const work = mkdtempSync(join(dest, '.desktop-'));
    try {
      await nativeLink(
        { command: 'native link', target, root, bundle: [join(bundleOut, target)], bakenative: checkout, out: undefined },
        undefined,
        () => {},
      );
      const intlDir = join(root, '.bake/native', target, 'gpui-intl');
      const intl = existsSync(join(intlDir, 'sources.txt')) ? intlDir : undefined;
      const intlNotices = intl ? ['FormatJS_NOTICES.html'] : [];
      const bundle =
        target === 'mac' ? join(work, `${product}.app/Contents/Resources/Bundle`) : join(work, 'windows/bundle');
      rmSync(bundle, { recursive: true, force: true });
      mkdirSync(bundle, { recursive: true });
      if (intl) cpSync(join(intl, 'FormatJS_NOTICES.html'), join(dirname(bundle), 'FormatJS_NOTICES.html'));
      for (const [file, source] of Object.entries(artifacts)) cpSync(source, join(bundle, file), { recursive: true });

      if (target === 'mac') {
        const minOs = macPackage?.minimumSystemVersion ?? '14.0';
        const targetDir = join(root, '.bake', 'desktop-cargo');
        const profileArgs = release ? ['--release'] : [];
        const profileDir = release ? 'release' : 'debug';
        execTool('cargo', ['build', ...profileArgs, '--target-dir', targetDir], {
          cwd: host,
          env: {
            ...process.env,
            BAKE_APP_INTL_DIR: intl,
            MACOSX_DEPLOYMENT_TARGET: minOs,
          },
          timeoutSec: 1800,
        });
        const builtExe = join(targetDir, profileDir, product);
        const leaf = `${product}.app`;
        const contents = join(work, leaf, 'Contents');
        const resources = join(contents, 'Resources');
        mkdirSync(join(contents, 'MacOS'), { recursive: true });
        mkdirSync(resources, { recursive: true });
        writeFileSync(join(resources, 'Shell.json'), JSON.stringify(shell));
        cpSync(builtExe, join(contents, 'MacOS', product));
        if (app.icon) writeFileSync(join(resources, 'AppIcon.icns'), app.icon);
        const strings = {
          CFBundleIdentifier: app.appId,
          CFBundleName: name,
          CFBundleDisplayName: name,
          CFBundleExecutable: product,
          CFBundlePackageType: 'APPL',
          CFBundleShortVersionString: pkg.version ?? '0.0.0',
          LSMinimumSystemVersion: minOs,
          ...(app.copyright && { NSHumanReadableCopyright: app.copyright }),
          ...(app.icon && { CFBundleIconFile: 'AppIcon.icns' }),
        };
        writeFileSync(
          join(contents, 'Info.plist'),
          `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>${Object.entries(strings)
            .map(([key, value]) => `<key>${key}</key><string>${xml(value)}</string>`)
            .join('')}${app.window.showInTaskbar ? '' : '<key>LSUIElement</key><true/>'}</dict></plist>
`,
        );
        if (macPackage?.resources.length) {
          stageResources(
            macPackage.resources,
            resources,
            new Set([
              'bundle',
              'shell.json',
              'appicon.icns',
              'third_party_notices.txt',
              'third_party_notices.json',
              ...intlNotices.map((name) => name.toLowerCase()),
            ]),
          );
        }
        const exe = join(contents, 'MacOS', product);
        const hermesFramework = join(
          checkout,
          'native/hermes/artifacts/hermesvm.xcframework/macos-arm64/hermesvm.framework',
        );
        const where = [`Contents/MacOS/${product}`];
        if (existsSync(hermesFramework)) {
          mkdirSync(join(contents, 'Frameworks'), { recursive: true });
          execTool('ditto', [hermesFramework, join(contents, 'Frameworks', basename(hermesFramework))]);
          where.push(`Contents/Frameworks/${basename(hermesFramework)}`);
        }
        const runtime = await runtimeNotices('apple', { triples: ['aarch64-apple-darwin'], where });
        writeNotices(resources, `${name} ${pkg.version ?? ''}`.trim() + ' (macOS)', artifacts, runtime);
        const rpath = '@executable_path/../Frameworks';
        if (!execTool('otool', ['-l', exe]).includes(`path ${rpath} (`)) {
          execTool('install_name_tool', ['-add_rpath', rpath, exe]);
        }
        execTool('codesign', ['--force', '--deep', '--sign', '-', join(work, leaf)]);
        let installer: string | undefined;
        if (!skipInstaller && macPackage?.dmg) {
          const arch = process.arch === 'arm64' ? 'aarch64' : process.arch;
          const dmgLeaf = `${product}_${installerVersion}_${arch}.dmg`;
          const tmpDmg = join(work, dmgLeaf);
          buildMacDmg({
            appDir: join(work, leaf),
            appLeaf: leaf,
            work,
            dmg: macPackage.dmg,
            volumeName: macPackage.dmg.volumeName ?? name,
            outDmgPath: tmpDmg,
          });
          if (!existsSync(tmpDmg)) throw new Error(`Failed to produce macOS DMG at ${tmpDmg}.`);
          installer = publish(work, dest, dmgLeaf);
        }
        const output = publish(work, dest, leaf);
        return { output, installer };
      }

      const stage = join(work, 'windows');
      writeFileSync(join(work, 'Shell.json'), JSON.stringify(shell));
      const resource = (file: string) => join(work, file).replaceAll('\\', '/');
      writeFileSync(
        resource('app.manifest'),
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<assembly xmlns="urn:schemas-microsoft-com:asm.v1" manifestVersion="1.0" xmlns:asmv3="urn:schemas-microsoft-com:asm.v3">
  <assemblyIdentity type="win32" name="${app.appId}" version="1.0.0.0" processorArchitecture="amd64"/>
  <description>${xml(name)}</description>
  <asmv3:application>
    <asmv3:windowsSettings>
      <dpiAware xmlns="http://schemas.microsoft.com/SMI/2005/WindowsSettings">true</dpiAware>
      <dpiAwareness xmlns="http://schemas.microsoft.com/SMI/2016/WindowsSettings">PerMonitorV2</dpiAwareness>
    </asmv3:windowsSettings>
  </asmv3:application>
  <dependency>
    <dependentAssembly>
      <assemblyIdentity type="win32" name="Microsoft.Windows.Common-Controls" version="6.0.0.0" processorArchitecture="*" publicKeyToken="6595b64144ccf1df"/>
    </dependentAssembly>
  </dependency>
</assembly>
`,
      );
      if (app.icon) writeFileSync(resource('app.ico'), app.icon);
      writeFileSync(
        resource('app.rc'),
        `#pragma code_page(65001)\n1 24 "${resource('app.manifest')}"\n${app.icon ? `1 ICON "${resource('app.ico')}"\n` : ''}`,
      );
      const installed = toolchainDir();
      const sourceArtifacts = process.env.BAKE_HERMES_ARTIFACTS ?? join(checkout ?? repo, 'native/hermes/artifacts');
      const dlls = ['bakenative_hermes.dll', 'hermesvm.dll'];
      const dllDir = [
        join(sourceArtifacts, 'windows/x64'),
        sourceArtifacts,
        ...(installed ? [join(installed, 'bin')] : []),
      ].find((dir) => dlls.every((file) => existsSync(join(dir, file))));
      if (!dllDir)
        throw new Error(
          'Missing the Windows Hermes DLLs. Install the Windows toolchain package or build Hermes with pnpm hermes.',
        );
      const targetDir = join(root, '.bake', 'desktop-cargo');
      const profileArgs = release ? ['--release'] : [];
      const profileDir = release ? 'release' : 'debug';
      execTool('cargo', ['build', ...profileArgs, '--target', 'x86_64-pc-windows-msvc', '--target-dir', targetDir], {
        cwd: host,
        env: {
          ...process.env,
          BAKE_APP_INTL_DIR: intl,
          BAKE_HERMES_ARTIFACTS: dllDir,
          BAKE_DESKTOP_RC: resource('app.rc'),
          BAKE_DESKTOP_CONFIG: join(work, 'Shell.json'),
        },
        timeoutSec: 1800,
      });
      cpSync(join(targetDir, 'x86_64-pc-windows-msvc', profileDir, `${product}.exe`), join(stage, `${product}.exe`));
      for (const file of dlls) cpSync(join(dllDir, file), join(stage, file));
      const vc: string[] = [];
      if (installed) {
        for (const file of ['msvcp140.dll', 'vcruntime140.dll', 'vcruntime140_1.dll']) {
          const dll = join(installed, 'bin', file);
          if (existsSync(dll)) {
            cpSync(dll, join(stage, file));
            vc.push(file);
          }
        }
      }
      // Third-party notices next to the executable: the crates of this host (its Cargo.lock, as
      // built), the Rust standard library, Hermes in the DLLs and the VC++ runtime.
      const crate = readFileSync(join(host, 'Cargo.toml'), 'utf8').match(
        /^\[package\][^[]*?^name\s*=\s*"([^"]+)"/m,
      )?.[1];
      if (!crate) throw new Error(`${join(host, 'Cargo.toml')} has no [package] name`);
      const runtime = await runtimeNotices('windows', {
        manifest: join(host, 'Cargo.toml'),
        pkg: crate,
        roots: [checkout, root],
        dlls: vc,
        where: [`${product}.exe`, ...dlls, ...vc],
      });
      if (windowsPackage?.resources.length) {
        stageResources(
          windowsPackage.resources,
          stage,
          new Set([
            `${product.toLowerCase()}.exe`,
            'bundle',
            'uninstall.exe',
            'hermesvm.dll',
            'bakenative_hermes.dll',
            'msvcp140.dll',
            'vcruntime140.dll',
            'vcruntime140_1.dll',
            'third_party_notices.txt',
            'third_party_notices.json',
            ...intlNotices.map((name) => name.toLowerCase()),
          ]),
        );
      }
      writeNotices(stage, `${name} ${pkg.version ?? ''}`.trim() + ' (Windows)', artifacts, runtime);
      let installer: string | undefined;
      if (!skipInstaller && windowsPackage?.nsis && makensisBin) {
        const setupLeaf = `${product}_${installerVersion}_x64-setup.exe`;
        const tmpSetup = join(work, setupLeaf);
        const nsisDir = join(work, 'nsis');
        mkdirSync(nsisDir, { recursive: true });
        const iconPath = app.icon ? join(work, 'app.ico') : undefined;
        const definesLines = [
          `!define PRODUCTNAME "${name}"`,
          `!define MAINBINARYNAME "${product}"`,
          `!define VERSION "${installerVersion}"`,
          `!define STAGE_DIR "${nsisPath(stage)}"`,
          `!define OUT_FILE "${nsisPath(tmpSetup)}"`,
          ...(app.publisher ? [`!define PUBLISHER "${app.publisher}"`] : []),
          ...(app.copyright ? [`!define COPYRIGHT "${app.copyright}"`] : []),
          ...(iconPath ? [`!define ICON_PATH "${nsisPath(iconPath)}"`] : []),
        ];
        writeFileSync(join(nsisDir, 'defines.nsh'), definesLines.join('\n') + '\n', 'utf8');

        if (windowsPackage.nsis.mode === 'script') {
          const args = [
            '/INPUTCHARSET',
            'UTF8',
            '/NOCD',
            `/DPRODUCTNAME=${name}`,
            `/DMAINBINARYNAME=${product}`,
            `/DVERSION=${installerVersion}`,
            `/DSTAGE_DIR=${stage}`,
            `/DOUT_FILE=${tmpSetup}`,
            ...(app.publisher ? [`/DPUBLISHER=${app.publisher}`] : []),
            ...(app.copyright ? [`/DCOPYRIGHT=${app.copyright}`] : []),
            ...(iconPath ? [`/DICON_PATH=${iconPath}`] : []),
            windowsPackage.nsis.script,
          ];
          execTool(makensisBin, args, { cwd: dirname(windowsPackage.nsis.script), timeoutSec: 300 });
        } else {
          const stagedFiles = [
            `${product}.exe`,
            ...dlls,
            ...vc,
            'THIRD_PARTY_NOTICES.txt',
            'THIRD_PARTY_NOTICES.json',
            ...intlNotices,
          ];
          const scriptPath = join(nsisDir, 'installer.nsi');
          writeFileSync(
            scriptPath,
            generateNsisScript({
              installMode: windowsPackage.nsis.installMode,
              hooks: windowsPackage.nsis.hooks,
              stagedFiles,
              resources: windowsPackage.resources,
            }),
            'utf8',
          );
          execTool(makensisBin, ['/INPUTCHARSET', 'UTF8', '/NOCD', scriptPath], {
            cwd: nsisDir,
            timeoutSec: 300,
          });
        }
        if (!existsSync(tmpSetup)) throw new Error(`Failed to produce Windows NSIS installer at ${tmpSetup}.`);
        installer = publish(work, dest, setupLeaf);
      }
      const output = publish(work, dest, 'windows');
      return { output, installer };
    } finally {
      rmSync(work, { recursive: true, force: true });
    }
  };
}

function publish(work: string, dest: string, leaf: string) {
  const output = join(dest, leaf);
  const previous = join(work, 'previous');
  if (existsSync(output)) renameSync(output, previous);
  try {
    renameSync(join(work, leaf), output);
  } catch (error) {
    if (existsSync(previous)) renameSync(previous, output);
    throw error;
  }
  return output;
}
