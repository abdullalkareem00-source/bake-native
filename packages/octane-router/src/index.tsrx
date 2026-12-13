import { createContext, memo, useContext, useLayoutEffect, useMemo, useState, useSyncExternalStore } from 'octane';
import { ScreenStack } from '@bake-native/octane/screens';
import { resolveRouteComponent } from '@bake-native/core/host';

export { createRouter, group, route, setScreenGroup } from '@bake-native/router-core';

const RouterContext = createContext(null);
const VisitContext = createContext(null);

export function useRouter() {
  const router = useContext(RouterContext);
  if (router === null) throw new Error('useRouter must be called inside a RouterProvider.');
  return router;
}

export function useRouterState(selector) {
  const router = useRouter();
  const read = useMemo(() => router.select(selector), [router, selector]);
  return useSyncExternalStore(router.subscribe, read, read);
}

export function useIsFocused() {
  const key = useContext(VisitContext);
  return useRouterState((state) => state.current.key === key);
}

function RoutePage({ screen }) @{
  const Component = resolveRouteComponent(screen.entry);
  @if (Component) {
    <VisitContext value={screen.key}>
      <Component route={screen.route} />
    </VisitContext>
  }
}

const Page = memo(RoutePage);

export function RouterProvider({ router }) @{
  const [screens, setScreens] = useState(router.read);
  useLayoutEffect(() => router.connect(setScreens), [router]);
  <RouterContext value={router}>
    <ScreenStack screens={screens} renderScreen={(screen) => <Page screen={screen} />} onDismiss={router.dismiss} />
  </RouterContext>
}
