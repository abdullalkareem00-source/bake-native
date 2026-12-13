import { subscribeScreenGroup } from '@bake-native/core';
import {
  NOT_FOUND_SCREEN,
  buildRouteParams,
  buildRouteSearch,
  normalizeScreensConfig,
  resolveActiveScreen,
} from '@bake-native/core/host';
import { createStateStore } from './state.js';
import { reduceStack } from './stack.js';

export { group, route, setScreenGroup } from '@bake-native/core';

// Only the launch visit reads host parameters. Each push owns its own params and search.
function visit(key, entry, params, search, transition) {
  const { path, group } = entry;
  return {
    key,
    entry,
    route: Object.freeze({ key, path, name: path, group, params, search }),
    template: transition?.template,
    context: transition?.context,
  };
}

export function createRouter(entries, options = {}) {
  const config = normalizeScreensConfig(entries, options);
  let sequence = 0;
  let screens;
  let activeGroup;
  let publish;

  function launch() {
    const current = resolveActiveScreen(config);
    activeGroup = current.group;
    const key = String(sequence++);
    const entry = config.entryMap[current.screen];
    if (!entry) {
      const fallback = { component: config.notFoundComponent, path: NOT_FOUND_SCREEN, group: activeGroup };
      return visit(key, fallback, Object.freeze({}), Object.freeze({}));
    }
    return visit(
      key,
      entry,
      buildRouteParams(entry.defaultParams, current.allowParams, current.pathParams),
      buildRouteSearch(entry.defaultSearch, current.allowParams),
    );
  }

  const read = () => (screens ??= [launch()]);
  const state = createStateStore(read);
  function dispatch(action) {
    const next = reduceStack(read(), action);
    if (next === screens) return;
    screens = next;
    publish?.(next);
    state.notify();
  }

  function connect(setScreens) {
    publish = setScreens;
    const relaunch = () => dispatch({ type: 'reset', screen: launch() });
    const unsubscribe = subscribeScreenGroup(relaunch);
    if (screens && resolveActiveScreen(config).group !== activeGroup) relaunch();
    else setScreens(read());
    return () => {
      unsubscribe();
      publish = undefined;
    };
  }

  function navigate(type, path, { params, search, transition } = {}) {
    read();
    const entry = config.entryMap[path];
    if (!entry) throw new RangeError(`Unknown route "${path}"`);
    if (entry.group && entry.group !== activeGroup) throw new RangeError(`Inactive screen group "${entry.group}"`);
    for (const name of Object.keys(entry.defaultParams)) {
      if (typeof params?.[name] !== 'string') throw new TypeError(`Missing string parameter "${name}" for ${path}`);
    }
    const screen = visit(
      String(sequence++),
      entry,
      Object.freeze({ ...params }),
      Object.freeze({ ...entry.defaultSearch, ...search }),
      transition,
    );
    dispatch({ type, screen });
  }

  const pop = (count = 1) => dispatch({ type: 'pop', count });

  return {
    read,
    connect,
    subscribe: state.subscribe,
    select: state.select,
    dismiss: (key) => dispatch({ type: 'dismiss', key }),
    push: (path, options) => navigate('push', path, options),
    replace: (path, options) => navigate('replace', path, options),
    reset: (path, options) => navigate('reset', path, options),
    pop,
    popToTop: () => pop(read().length - 1),
    back: () => pop(),
    canGoBack: () => read().length > 1,
  };
}
