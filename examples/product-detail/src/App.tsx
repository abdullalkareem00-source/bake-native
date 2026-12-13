import { createRouter, route, RouterProvider } from '@bake-native/react-router';
import { ProductDetail } from './ProductDetail';
import './styles.css';

const appRouter = createRouter([
  route('/product', {
    defaultSearch: {
      id: '78',
      title: 'Product details',
      imageUrl: 'data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=',
    },
    component: ({ route }) => <ProductDetail key={route.search.id} {...route.search} />,
  }),
]);

export default function App() {
  return <RouterProvider router={appRouter} />;
}
