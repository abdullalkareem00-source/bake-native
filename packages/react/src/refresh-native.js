// React Fast Refresh for a native `bake dev` bundle (packages/core/src/hmr-runtime.js): the refresh
// runtime without `__hmr_import`, whose dynamic import() Hermes does not compile.
export {
  createSignatureFunctionForTransform,
  injectIntoGlobalHook,
  performReactRefresh,
  register,
  registerExportsForReactRefresh,
  validateRefreshBoundaryAndEnqueueUpdate,
} from './refresh-runtime.js';
