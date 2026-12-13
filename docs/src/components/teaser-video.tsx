// Videos in the docs and on the landing page: no controls, muted, looping forever, sized and
// rounded like the page's other media so they read as part of the page rather than a player.

const videos = {
  indexed: {
    src: '/videos/norrow-iphone12-indexed-bakenative-expo.mp4',
    poster: '/videos/norrow-iphone12-indexed-bakenative-expo-poster.jpg',
    label:
      'BakeNative and Expo cold-starting Norrow from the iPhone Home Screen with heavy startup JavaScript: a 10 MiB catalog and a search index',
  },
  brownfield: {
    src: '/videos/norrow-iphone12-brownfield-indexed-bakenative-expo.mp4',
    poster: '/videos/norrow-iphone12-brownfield-indexed-bakenative-expo-poster.jpg',
    label:
      'BakeNative and Expo opening Norrow from the same row in an existing app with heavy startup JavaScript: a 10 MiB catalog and a search index',
  },
  platforms: {
    src: '/videos/bakenative-every-platform.mp4',
    poster: '/videos/bakenative-every-platform-poster.jpg',
    label: 'The same BakeNative app on macOS, Windows, the web, iOS and Android',
  },
} as const;

export function TeaserVideo({ video, caption }: { video: keyof typeof videos; caption?: string }) {
  const { src, poster, label } = videos[video];
  return (
    <figure className="not-prose my-6">
      <video
        src={src}
        poster={poster}
        width={1920}
        height={1080}
        autoPlay
        muted
        loop
        playsInline
        disablePictureInPicture
        disableRemotePlayback
        preload="auto"
        aria-label={label}
        className="block w-full h-auto rounded-xl border bg-black pointer-events-none select-none"
        style={{ aspectRatio: '16 / 9' }}
      />
      {caption ? (
        <figcaption className="mt-2 text-center text-sm text-fd-muted-foreground">{caption}</figcaption>
      ) : null}
    </figure>
  );
}
