import { useState } from 'react';
import { Header } from '@bake-native/react/ui';
import { createRouter, group, route, RouterProvider, useRouter, useRouterState, useIsFocused, setScreenGroup, type RouteProps } from '@bake-native/react-router';
import '../../src/styles.css';

function Trips() {
  const router = useRouter<typeof appRouter>();
  const [visits, setVisits] = useState(0);
  const [backResult, setBackResult] = useState('');
  function back() {
    setBackResult(router.canGoBack() ? 'Going back' : 'Already at start');
    router.back();
  }
  function open() {
    setVisits(visits + 1);
    router.push('/city/$id', { params: { id: 'Kyoto' }, search: { tab: 'map' } });
  }
  return (
    <main>
      <Header title="Itinerary" rightItems={[{ id: 'action', title: 'Explore' }]} onItemPress={open} />
      <h1>My trips</h1>
      <p>{'Trips opened ' + visits}</p>
      <button onClick={open}>Open Kyoto</button>
      <button onClick={back}>Try back</button>
      <p>{backResult}</p>
    </main>
  );
}

function City({ route }: RouteProps<'/city/$id', { tab: string }>) {
  const router = useRouter<typeof appRouter>();
  const focused = useIsFocused();
  const canGoBack = useRouterState((state) => state.canGoBack);
  const [stars, setStars] = useState(0);
  return (
    <main>
      <Header
        title={route.params.id + ' · ' + stars}
        rightItems={[{ id: 'action', title: 'Save' }]}
        onItemPress={() => setStars(stars + 1)}
      />
      <h1>{route.params.id + ' ' + route.search.tab}</h1>
      <p>{focused ? (canGoBack ? 'Previous stop available' : 'Start of trip') : 'Trip paused'}</p>
      <button onClick={() => setStars(stars + 1)}>{'Stars ' + stars}</button>
      <button onClick={() => router.push('/city/$id', { params: route.params })}>Open guide</button>
      <button onClick={() => router.replace('/city/$id', { params: { id: 'Osaka' } })}>Replace with Osaka</button>
      <button onClick={() => router.back()}>Previous stop</button>
      <button onClick={() => router.pop(2)}>Back two stops</button>
      <button onClick={() => router.popToTop()}>All trips</button>
      <button onClick={() => router.reset('/')}>Start over</button>
      <button onClick={() => setScreenGroup('guest')}>Sign out</button>
    </main>
  );
}

function Login() {
  return (
    <main>
      <h1>Signed out</h1>
      <button onClick={() => setScreenGroup('traveler')}>Sign in</button>
    </main>
  );
}

function Missing() {
  return (
    <main>
      <h1>Trip not found</h1>
    </main>
  );
}

const appRouter = createRouter(
  [
    group('traveler', [
      route('/', { component: Trips }),
      route('/city/$id', { component: City, defaultParams: { id: 'Kyoto' }, defaultSearch: { tab: 'guide' } }),
    ]),
    group('guest', [route('/login', { component: Login })]),
  ],
  { notFound: Missing },
);

export function App() {
  return <RouterProvider router={appRouter} />;
}
