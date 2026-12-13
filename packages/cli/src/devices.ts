// Which simulator or Android device `bake dev` uses (dev.ts). Plain functions over the tools'
// output, so the rules are tested without a device (dev.test.ts). They never guess: an explicit
// id, else the only candidate, else an error that lists them.

export interface SimulatorDevice {
  udid: string;
  name: string;
  state: string;
  [key: string]: any;
}

export interface BootedSimulator extends SimulatorDevice {
  runtime: string;
}

export interface AdbDevice {
  serial: string;
  state: string;
}

/** The booted simulator bake dev uses: `udid` when given (it must be booted), else the only booted one. */
export function pickSimulator(devices: Record<string, SimulatorDevice[]>, udid?: string): BootedSimulator {
  const booted: BootedSimulator[] = [];
  for (const [runtime, list] of Object.entries(devices))
    for (const d of list)
      if (d.state === 'Booted') booted.push({ ...d, runtime: runtime.replace(/^.*SimRuntime\./, '') });
  if (udid) {
    const d = booted.find((b) => b.udid === udid);
    if (!d)
      throw new Error(
        `simulator ${udid} is not booted (bake dev never boots one): \`xcrun simctl boot ${udid}\`, then run bake dev again`,
      );
    return d;
  }
  if (booted.length === 1) return booted[0];
  if (!booted.length) throw new Error('no booted iOS simulator: boot one (bake dev never boots one), or pass --udid');
  throw new Error(
    `several simulators are booted; pass --udid:\n  ${booted.map((b) => `${b.udid}  ${b.name} (${b.runtime})`).join('\n  ')}`,
  );
}

/** `adb devices` output as [{ serial, state }]. */
export function adbDevices(text: string): AdbDevice[] {
  return text
    .split('\n')
    .slice(1)
    .map((l) => l.trim().split(/\s+/))
    .filter((p) => p.length >= 2 && p[0])
    .map(([serial, state]) => ({ serial, state }));
}

/** The device bake dev uses: `serial` (--serial, else $ANDROID_SERIAL) when given, else the only one adb lists. */
export function pickAndroid(devices: AdbDevice[], serial?: string): string {
  if (serial) {
    const d = devices.find((x) => x.serial === serial);
    if (!d) throw new Error(`adb does not list ${serial} (bake dev never starts an emulator)`);
    if (d.state !== 'device') throw new Error(`${serial} is ${d.state}`);
    return d.serial;
  }
  const ready = devices.filter((d) => d.state === 'device');
  if (ready.length === 1) return ready[0].serial;
  if (!ready.length)
    throw new Error('no Android device or emulator: start one (bake dev never starts one), or pass --serial');
  throw new Error(
    `several Android devices are attached; pass --serial (or set ANDROID_SERIAL):\n  ${ready.map((d) => d.serial).join('\n  ')}`,
  );
}
