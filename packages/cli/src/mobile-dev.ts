import { resolve } from 'node:path';

type Run = (...args: string[]) => Promise<unknown>;

/**
 * devicectl sees app-relative paths, not the simulator's shared filesystem. Alternate
 * between two scratch directories on successful launches so a failed copy or build
 * never removes the files in use. The dev server stays on loopback.
 */
export function iosDeviceReload(device: string, bundleId: string, devicectl: Run) {
  let slot = 0;
  return async (dir: string) => {
    const destination = `tmp/bake-dev-${slot}`;
    await devicectl(
      'device',
      'copy',
      'to',
      '--device',
      device,
      '--domain-type',
      'appDataContainer',
      '--domain-identifier',
      bundleId,
      '--source',
      resolve(dir),
      '--destination',
      destination,
      '--remove-existing-content',
      'true',
    );
    await devicectl(
      'device',
      'process',
      'launch',
      '--device',
      device,
      '--terminate-existing',
      '--environment-variables',
      JSON.stringify({ BAKE_BUNDLE: destination }),
      bundleId,
    );
    slot = 1 - slot;
  };
}

/** Transfer as the shell user, then write files as the debuggable app. A failed
 *  extraction must fail the launch even when cleaning up the staging area succeeds. */
export async function pushAndroidDevBundle(adb: Run, pkg: string, dir: string, build: number) {
  const stage = `/data/local/tmp/bake-dev-${pkg}-${process.pid}-${build}`;
  const destination = `files/bake-dev/${build}`;
  await adb('shell', 'mkdir', stage);
  try {
    await adb('push', resolve(dir), stage + '/bundle');
    // Android restricts the app user's direct access to /data/local/tmp. Stream
    // the directory through the shell instead, preserving nested assets and fonts.
    await adb(
      'shell',
      `run-as ${pkg} rm -rf ${destination} && run-as ${pkg} mkdir -p ${destination} && ` +
        `tar -C ${stage}/bundle -cf - . | run-as ${pkg} tar -C ${destination} -xf - && run-as ${pkg} test -f ${destination}/app.hbc`,
    );
    return `/data/user/0/${pkg}/${destination}`;
  } finally {
    await adb('shell', 'rm', '-rf', stage).catch(() => {});
  }
}
