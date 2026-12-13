import { BakeStudio } from '@/components/studio/bake-studio';
import { siteUrl } from '@/lib/shared';

const studioDescription =
  'Inspect and preview BakeNative .baked first-screen snapshots live in the browser with the real Rust bake-core engine compiled to WebAssembly.';

export default function StudioPage() {
  return (
    <main className="flex flex-1 flex-col">
      <title>Bake Inspector — Preview .baked snapshots in Rust WASM · BakeNative</title>
      <meta name="description" content={studioDescription} />
      <link rel="canonical" href={siteUrl + '/playground'} />
      <meta property="og:url" content={siteUrl + '/playground'} />
      <meta property="og:title" content="Bake Inspector — BakeNative" />
      <meta property="og:description" content={studioDescription} />
      <BakeStudio />
    </main>
  );
}

export async function getConfig() {
  return {
    render: 'static',
  } as const;
}
