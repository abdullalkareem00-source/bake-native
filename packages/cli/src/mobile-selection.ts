// Identity is deliberately separate from a display name. AVDs have no adb serial until boot.
export type MobileTarget = 'ios' | 'android';
export interface MobileDevice {
  target: MobileTarget;
  kind: 'simulator' | 'emulator' | 'device';
  id: string;
  name: string;
  state: string;
  os?: string;
  abi?: string;
}

export interface MobileSelection {
  device?: boolean;
  simulator?: string;
  emulator?: string;
  udid?: string;
  serial?: string;
  json?: boolean;
}

export function selector(target: MobileTarget, options: MobileSelection, androidSerial?: string) {
  const { device, simulator, emulator, udid, serial } = options;
  if (target === 'ios' && (emulator !== undefined || serial !== undefined))
    throw new Error('--emulator and --serial apply only to Android.');
  if (target === 'android' && (simulator !== undefined || udid !== undefined))
    throw new Error('--simulator and --udid apply only to iOS.');
  const name = simulator ?? emulator;
  const explicit = udid ?? serial;
  if (name !== undefined && (device || explicit !== undefined))
    throw new Error('Choose a simulator or emulator by name, or use --device or a device ID.');
  if ((name !== undefined && !name.trim()) || (explicit !== undefined && !explicit.trim()))
    throw new Error('A device name or ID cannot be empty.');
  const id = explicit ?? (target === 'android' && !device && !name ? androidSerial || undefined : undefined);
  const kind = device ? 'device' : id ? undefined : target === 'ios' ? 'simulator' : 'emulator';
  return { target, kind, name, id };
}

export function candidates(devices: MobileDevice[], wanted: ReturnType<typeof selector>) {
  const { target, kind, id, name } = wanted;
  const matches = devices.filter(
    (d) => d.target === target && (!kind || d.kind === kind) && (!id || d.id === id) && (!name || d.name === name),
  );
  const ready = matches.filter((d) => d.state === 'booted' || d.state === 'connected');
  if (ready.length) return ready;
  const booting = matches.filter((d) => d.kind === 'simulator' && d.state === 'booting');
  if (booting.length) return booting;
  const stopped = matches.filter((d) => d.kind !== 'device' && d.state === 'shutdown');
  if (stopped.length) return stopped;
  const detail = matches.map((d) => `${d.id} is ${d.state}`).join(', ');
  const hint =
    kind === 'device'
      ? target === 'ios'
        ? 'Connect, unlock and trust the device in Xcode and enable Developer Mode.'
        : 'Connect the device and authorize USB debugging.'
      : 'Use --device for physical hardware.';
  throw new Error(
    `No available ${target} ${kind ?? 'device'}${name || id ? ` matching ${name ?? id}` : ''}.` +
      ` ${detail ? detail + '. ' : ''}${hint} See \`bake devices ${target}\`.`,
  );
}
