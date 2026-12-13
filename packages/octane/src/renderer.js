import { createUniversalRoot, createUniversalStyleRegistry, universalHostTemplates } from 'octane/universal/native';
import { NO_DIRECT } from '@bake-native/core/host';
import { mountNative, sendStyles } from '@bake-native/core/host-runtime';

export const registerUniversalStyles = createUniversalStyleRegistry(sendStyles);

// bake.config.ts direct.exclude: `bake build` wraps those files' style values in this (build.ts).
if (typeof __BAKE_DIRECT__ !== 'undefined' && __BAKE_DIRECT__)
  globalThis.__bakeNoDirect = (style) => {
    // Not enumerable: Octane's copies of the style ({...style}) do not carry it to the host.
    if (style !== null && typeof style === 'object' && !Object.isFrozen(style))
      Object.defineProperty(style, NO_DIRECT, { value: true });
    return style;
  };

const octaneRenderer = {
  reservedRootProps: ['then', 'toJSON', 'constructor', '$$typeof'],
  isInactiveListenerError: (e) => String(e?.message).includes('inactive universal event listener'),
  createRoot(driver, options) {
    const directEnabled = typeof __BAKE_DIRECT__ !== 'undefined' && __BAKE_DIRECT__;
    const mutableBatches = Boolean(driver.signal);
    const mutations = driver.signal?.createHostMutations(directEnabled);
    return createUniversalRoot(
      {},
      {
        ...driver,
        // Template programs: fresh intrinsic subtrees arrive as `mount-template*` commands carrying the
        // compiler's static host plan as an immutable program plus per-instance slot values, with
        // contiguous host and listener ids (HostTree.swift expands them).
        capabilities: __BAKE_HOST_TEMPLATES__
          ? {
              text: 'host',
              visibility: true,
              mutableBatches,
              templateMount: true,
              stableStaticHostProps: true,
              collapsedTemplateMount: true,
              templateProgramMount: true,
              templateProgramRuns: true,
              templateProgramStructuredValues: true,
            }
          : { text: 'host', visibility: true, mutableBatches },
        templates: __BAKE_HOST_TEMPLATES__ ? universalHostTemplates : undefined,
        // In-process hosts mutate live handles directly via driver.mutations (Octane's in-process
        // mutation contract requires driver.updates to be undefined), skipping command/batch
        // allocation and Object.freeze.
        updates: mutations ? undefined : driver.updates,
        mutations,
      },
      options,
    );
  },
};

export function mount(App) {
  mountNative(App, octaneRenderer);
}
