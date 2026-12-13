import { useEffect, useState } from 'react';
import { Gallery } from './Gallery';

type Preview = { id: string; title: string; imageUrl: string };
type Product = { title: string; price: number; description: string; images: string[] };

export function ProductDetail({ id, title, imageUrl }: Preview) {
  const [product, setProduct] = useState<Product | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      if (!/^\d+$/.test(id)) throw new Error('Invalid product ID');
      const response = await fetch(`https://dummyjson.com/products/${id}`, { signal: controller.signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data: Product = await response.json();
      if (!controller.signal.aborted) setProduct(data);
    }
    load().catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [id, attempt]);

  return (
    <main className="product">
      <p className="label">SHOP / PRODUCT {id}</p>
      <Gallery preview={imageUrl} images={product?.images} />
      <h1>{product?.title ?? title}</h1>
      {product ? (
        <>
          <p className="price">{`$${product.price.toFixed(2)}`}</p>
          <p className="description">{product.description}</p>
        </>
      ) : failed ? (
        <>
          <p>Could not load product details.</p>
          <button
            onClick={() => {
              setFailed(false);
              setAttempt(attempt + 1);
            }}
          >
            Try again
          </button>
        </>
      ) : (
        <div className="skeleton">
          <div className="bar amount" />
          <div className="bar" />
          <div className="bar short" />
          <p className="description">Loading details…</p>
        </div>
      )}
    </main>
  );
}
