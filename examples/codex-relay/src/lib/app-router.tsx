import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

export type AppRoutePath =
  | "/"
  | "/pair"
  | "/settings"
  | "/image-viewer"
  | "/ssh"
  | "/workspace-file-editor"
  | "/preview";

export type RouteParams = Record<string, string | undefined>;

export interface RouteEntry {
  pathname: AppRoutePath;
  params: RouteParams;
}

export type RouteTarget =
  | AppRoutePath
  | string
  | {
      pathname: AppRoutePath | string;
      params?: Record<string, string | number | boolean | undefined>;
    };

export interface AppRouterApi {
  readonly current: RouteEntry;
  push(target: RouteTarget): void;
  replace(target: RouteTarget): void;
  back(): void;
  canGoBack(): boolean;
  readonly drawerOpen: boolean;
  openDrawer(): void;
  closeDrawer(): void;
  toggleDrawer(): void;
}

const VALID_PATHS = new Set<AppRoutePath>([
  "/",
  "/pair",
  "/settings",
  "/image-viewer",
  "/ssh",
  "/workspace-file-editor",
  "/preview",
]);

function normalizeRouteTarget(target: RouteTarget): RouteEntry {
  const rawPathname = typeof target === "string" ? target : target.pathname;
  const rawParams = typeof target === "string" ? {} : (target.params ?? {});
  const [pathOnly, queryString] = rawPathname.split("?");
  const cleaned = pathOnly.startsWith("/") ? pathOnly : `/${pathOnly}`;
  const pathname: AppRoutePath = VALID_PATHS.has(cleaned as AppRoutePath)
    ? (cleaned as AppRoutePath)
    : "/";
  const params: RouteParams = {};
  if (queryString) {
    const sp = new URLSearchParams(queryString);
    sp.forEach((v, k) => {
      params[k] = v;
    });
  }
  for (const [k, v] of Object.entries(rawParams)) {
    if (v !== undefined) {
      params[k] = String(v);
    }
  }
  return { pathname, params };
}

const RouterContext = createContext<AppRouterApi | null>(null);

let activeRouterRef: AppRouterApi | null = null;

export const router = {
  push(target: RouteTarget) {
    activeRouterRef?.push(target);
  },
  replace(target: RouteTarget) {
    activeRouterRef?.replace(target);
  },
  back() {
    activeRouterRef?.back();
  },
  canGoBack() {
    return activeRouterRef?.canGoBack() ?? false;
  },
};

export function AppRouterProvider({
  initialRoute = { pathname: "/", params: {} },
  children,
}: {
  initialRoute?: RouteEntry;
  children: ReactNode;
}) {
  const [stack, setStack] = useState<RouteEntry[]>([initialRoute]);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const push = useCallback((target: RouteTarget) => {
    const entry = normalizeRouteTarget(target);
    setDrawerOpen(false);
    setStack((prev) => [...prev, entry]);
  }, []);

  const replace = useCallback((target: RouteTarget) => {
    const entry = normalizeRouteTarget(target);
    setDrawerOpen(false);
    setStack((prev) => (prev.length <= 1 ? [entry] : [...prev.slice(0, -1), entry]));
  }, []);

  const back = useCallback(() => {
    setDrawerOpen(false);
    setStack((prev) => (prev.length <= 1 ? prev : prev.slice(0, -1)));
  }, []);

  const canGoBack = useCallback(() => stack.length > 1, [stack.length]);
  const openDrawer = useCallback(() => setDrawerOpen(true), []);
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);
  const toggleDrawer = useCallback(() => setDrawerOpen((open) => !open), []);

  const current = stack[stack.length - 1] ?? initialRoute;

  const api = useMemo<AppRouterApi>(
    () => ({
      current,
      push,
      replace,
      back,
      canGoBack,
      drawerOpen,
      openDrawer,
      closeDrawer,
      toggleDrawer,
    }),
    [current, push, replace, back, canGoBack, drawerOpen, openDrawer, closeDrawer, toggleDrawer],
  );

  activeRouterRef = api;

  return <RouterContext.Provider value={api}>{children}</RouterContext.Provider>;
}

export function useRouter(): AppRouterApi {
  const ctx = useContext(RouterContext);
  if (!ctx) {
    return {
      current: { pathname: "/", params: {} },
      push: () => {},
      replace: () => {},
      back: () => {},
      canGoBack: () => false,
      drawerOpen: false,
      openDrawer: () => {},
      closeDrawer: () => {},
      toggleDrawer: () => {},
    };
  }
  return ctx;
}

export function useLocalSearchParams<T extends Record<string, string | string[] | undefined> = Record<string, string | string[]>>(): T {
  const { current } = useRouter();
  return current.params as unknown as T;
}

export function useNavigation() {
  const api = useRouter();
  return useMemo(
    () => ({
      openDrawer: api.openDrawer,
      closeDrawer: api.closeDrawer,
      toggleDrawer: api.toggleDrawer,
      goBack: api.back,
      navigate: api.push,
    }),
    [api.openDrawer, api.closeDrawer, api.toggleDrawer, api.back, api.push],
  );
}

export function useFocusEffect(effect: () => void | (() => void)) {
  const { current } = useRouter();
  const effectRef = useRef(effect);
  effectRef.current = effect;
  useEffect(() => {
    return effectRef.current();
  }, [current.pathname]);
}

export function Redirect({ href }: { href: RouteTarget }) {
  const { replace } = useRouter();
  useEffect(() => {
    replace(href);
  }, [href, replace]);
  return null;
}

export interface SafeAreaInsets {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

const ZERO_INSETS: SafeAreaInsets = { top: 0, right: 0, bottom: 0, left: 0 };

/**
 * Numeric safe-area insets for dynamic layout offsets alongside `<SafeAreaView>`.
 * SafeAreaView itself applies `env(safe-area-inset-*)` on every target.
 */
export function useSafeAreaInsets(): SafeAreaInsets {
  return ZERO_INSETS;
}
