import { createContext, useContext, useState } from 'react';
import { createRouter, route, RouterProvider, useRouter, type RouteProps } from '@bake-native/react-router';
import { startPostponedEnterTransition } from '@bake-native/screens';
import coast from './coast.jpg';

const Favorites = createContext({ count: 0, add: () => {} });

const appRouter = createRouter([
  route('/', { component: Library }),
  route('/photo/$id', { component: Photo, defaultParams: { id: 'coast' } }),
]);

function Library() {
  const router = useRouter<typeof appRouter>();
  const [visits, setVisits] = useState(0);
  const { count } = useContext(Favorites);
  function open() {
    setVisits((n) => n + 1);
    router.push('/photo/$id', {
      params: { id: 'coast' },
      transition: {
        template: 'zoom',
        context: { sourceId: 'coast', destinationId: 'full', postpone: true },
      },
    });
  }
  return (
    <main className="page">
      <h1>Photo library</h1>
      <p>{'Opened ' + visits + ' times'}</p>
      <p>{'Favorites ' + count}</p>
      <button onClick={open}>
        <img id="coast" className="thumbnail" src={coast} alt="" />
        <span>Open coast</span>
      </button>
    </main>
  );
}

function Photo({ route }: RouteProps<'/photo/$id'>) {
  const router = useRouter<typeof appRouter>();
  const { add } = useContext(Favorites);
  const [copies, setCopies] = useState(0);
  function openAgain() {
    setCopies((n) => n + 1);
    router.push('/photo/$id', { params: route.params });
  }
  return (
    <main className="page">
      <img
        id="full"
        className="photo"
        src={coast}
        alt="Blue water"
        onLoad={startPostponedEnterTransition}
        onError={startPostponedEnterTransition}
      />
      <h1>{'Photo ' + route.params.id}</h1>
      <button onClick={openAgain}>{'Open again (' + copies + ')'}</button>
      <button
        onClick={() => {
          add();
          router.back();
        }}
      >
        Save and go back
      </button>
    </main>
  );
}

export default function App() {
  const [count, setCount] = useState(0);
  return (
    <Favorites.Provider value={{ count, add: () => setCount((n) => n + 1) }}>
      <RouterProvider router={appRouter} />
    </Favorites.Provider>
  );
}
