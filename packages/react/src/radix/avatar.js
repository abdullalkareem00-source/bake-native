// @radix-ui/react-avatar on native targets. The published module probes the image with
// `new window.Image()` and renders the <img> only once that probe has loaded. Native targets have
// no detached image, so the <img> itself is the probe: it is mounted while it loads, transparent
// and out of flow over the fallback, and its own load and error events (native-support.json:
// onLoad/onError on <img>) drive the status. Once loaded it is shown and the fallback unmounts;
// on an error it unmounts and the fallback stays, as on the web. `asChild` is not supported on
// the image (it would carry `src` through a spread) and fails the element check.
import * as React from 'react';
import { createContextScope } from '@radix-ui/react-context';
import { useCallbackRef } from '@radix-ui/react-use-callback-ref';
import { useLayoutEffect } from '@radix-ui/react-use-layout-effect';
import { Primitive } from '@radix-ui/react-primitive';
import { jsx } from 'react/jsx-runtime';

const AVATAR_NAME = 'Avatar';
const [createAvatarContext, createAvatarScope] = createContextScope(AVATAR_NAME);
const [AvatarProvider, useAvatarContext] = createAvatarContext(AVATAR_NAME);

// While loading, the probe sits over the avatar without taking space or input. Only properties
// the native style check accepts (checked-host.js INLINE_STYLE_RULES).
const PROBE_STYLE = { position: 'absolute', top: 0, left: 0, opacity: 0, pointerEvents: 'none' };

export const Avatar = React.forwardRef(function Avatar(props, forwardedRef) {
  const { __scopeAvatar, ...avatarProps } = props;
  const [imageLoadingStatus, setImageLoadingStatus] = React.useState('idle');
  return jsx(AvatarProvider, {
    scope: __scopeAvatar,
    imageLoadingStatus,
    setImageLoadingStatus,
    children: jsx(Primitive.span, { ...avatarProps, ref: forwardedRef }),
  });
});
Avatar.displayName = AVATAR_NAME;

const IMAGE_NAME = 'AvatarImage';
export const AvatarImage = React.forwardRef(function AvatarImage(props, forwardedRef) {
  const { __scopeAvatar, src, onLoadingStatusChange, onLoad, onError, style, ...imageProps } = props;
  const context = useAvatarContext(IMAGE_NAME, __scopeAvatar);
  const { imageLoadingStatus: status, setImageLoadingStatus: setStatus } = context;

  useLayoutEffect(() => {
    setStatus(src ? 'loading' : 'error');
    return () => setStatus('idle');
  }, [src, setStatus]);

  const handleLoadingStatusChange = useCallbackRef((next) => onLoadingStatusChange?.(next));
  const previous = React.useRef(status);
  useLayoutEffect(() => {
    if (previous.current === status) return;
    previous.current = status;
    handleLoadingStatusChange(status);
  }, [status, handleLoadingStatusChange]);

  // Mount the transparent probe on the initial render when `src` is present (before
  // `useLayoutEffect` advances `idle -> loading`) so `.baked` adoption claims the existing
  // `<img>` with zero views created on adopt.
  if (!src || status === 'error') return null;
  const loaded = status === 'loaded';
  // A host <img>, not Primitive.img: `src` has to be written on the element for bake build to
  // read it (checked-host.js), and the rest goes through the checked spread.
  const rest = {
    ...imageProps,
    'aria-hidden': loaded ? imageProps['aria-hidden'] : true,
    style: loaded ? style : style === undefined ? PROBE_STYLE : { ...style, ...PROBE_STYLE },
  };
  return jsx('img', {
    ...rest,
    ref: forwardedRef,
    src,
    onLoad: (event) => {
      onLoad?.(event);
      setStatus('loaded');
    },
    onError: (event) => {
      onError?.(event);
      setStatus('error');
    },
  });
});
AvatarImage.displayName = IMAGE_NAME;

const FALLBACK_NAME = 'AvatarFallback';
export const AvatarFallback = React.forwardRef(function AvatarFallback(props, forwardedRef) {
  const { __scopeAvatar, delayMs, ...fallbackProps } = props;
  const context = useAvatarContext(FALLBACK_NAME, __scopeAvatar);
  const [canRender, setCanRender] = React.useState(delayMs === undefined);
  React.useEffect(() => {
    if (delayMs === undefined) return;
    const timer = setTimeout(() => setCanRender(true), delayMs);
    return () => clearTimeout(timer);
  }, [delayMs]);
  return canRender && context.imageLoadingStatus !== 'loaded'
    ? jsx(Primitive.span, { ...fallbackProps, ref: forwardedRef })
    : null;
});
AvatarFallback.displayName = FALLBACK_NAME;

export const Root = Avatar;
export const Image = AvatarImage;
export const Fallback = AvatarFallback;
export { createAvatarScope };
