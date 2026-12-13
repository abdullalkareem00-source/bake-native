import type {
  BakeExtractPathParams,
  BakeGroupOptions,
  BakeRouteOptions,
  BakeScreenRoute,
} from '@bake-native/core';
import type { ScreenEntry } from '@bake-native/screens';

export { setScreenGroup } from '@bake-native/core';

type Search = Readonly<Record<string, string>>;
export interface RouteProps<Path extends string, Query extends Search = Record<string, never>> {
  /** This visit keeps the same key and parameters while another screen is on top. */
  readonly route: BakeScreenRoute<Path, BakeExtractPathParams<Path>, Query> & { readonly key: string };
}

type RouterVisit = BakeScreenRoute<string, Search, Search> & { readonly key: string };
export interface RouterState {
  /** Visits in order, starting with the root. */
  readonly routes: readonly RouterVisit[];
  /** Zero-based index of the focused visit. */
  readonly index: number;
  /** The same visit as routes[index]. */
  readonly current: RouterVisit;
  readonly canGoBack: boolean;
}

type Route<Path extends string = string, Query extends Search = Search> = {
  readonly __bnKind: 'route';
  readonly path: Path;
  readonly __bnRoute: { readonly defaultSearch: Query };
};

type Group<Name extends string = string, Routes extends readonly Route[] = readonly Route[]> = {
  readonly __bnKind: 'group';
  readonly name: Name;
  readonly __bnGroup: { readonly routes: Routes };
};

export function route<Path extends `/${string}`, Query extends Search = Record<string, never>>(
  path: Path,
  options: Pick<BakeRouteOptions<Path>, 'defaultParams' | 'default' | 'bake'> & {
    component: (props: RouteProps<Path, Query>) => unknown;
    defaultSearch?: Query;
  },
): Route<Path, NoInfer<Query>>;

export function group<Name extends string, const Routes extends readonly Route[]>(
  name: Name,
  routes: Routes,
  options?: BakeGroupOptions,
): Group<Name, Routes>;

type Routes<Entry> = Entry extends Group ? Entry['__bnGroup']['routes'][number] : Entry extends Route ? Entry : never;
type Table = Record<string, Search>;
// Without an application route table a hook still accepts string path parameters.
type Destination<T extends Table> = string extends keyof T
  ? [path: string, options?: Options<Search> & { params?: Search }]
  : {
      [Path in keyof T & string]: Path extends `${string}/$${string}`
        ? [path: Path, options: Options<T[Path]> & { params: BakeExtractPathParams<Path> }]
        : [path: Path, options?: Options<T[Path]>];
    }[keyof T & string];

interface Options<Query extends Search> {
  search?: Partial<Query>;
  transition?: Pick<ScreenEntry, 'template' | 'context'>;
}

declare const routerBrand: unique symbol;
export interface Router<T extends Table = Table> {
  readonly [routerBrand]: true;
  /** A new visit, even when the path and params are unchanged. */
  push(...destination: Destination<T>): void;
  /** Replace the current visit, starting with fresh component state. */
  replace(...destination: Destination<T>): void;
  /** Start a new stack with a single fresh visit. */
  reset(...destination: Destination<T>): void;
  /** Remove up to count visits, stopping at the root. Defaults to one. Invalid counts do nothing. */
  pop(count?: number): void;
  /** Return to the original root, keeping its component state. */
  popToTop(): void;
  /** At the root this is a no-op. */
  back(): void;
  canGoBack(): boolean;
}

/** Create the app's memory stack at module scope, then mount one RouterProvider. */
export function createRouter<const Entries extends readonly (Route | Group)[]>(
  entries: Entries,
  options?: {
    default?: Routes<Entries[number]>['path'];
    defaultGroup?: Extract<Entries[number], Group>['name'];
    notFound?: () => unknown;
  },
): Router<{ [R in Routes<Entries[number]> as R['path']]: R['__bnRoute']['defaultSearch'] }>;
