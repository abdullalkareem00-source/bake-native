// `input-otp` (1.x) on native targets: one transparent <input> over the slots takes typing and
// feeds OTPInputContext (or the `render` prop) with each slot's char, placeholderChar, isActive
// and hasFakeCaret. No <style>, <noscript>, `document.selectionchange` or DOM Event dispatch.
// Browser-only options (pasteTransformer, noScriptCSSFallback, pushPasswordManagerStrategy,
// textAlign, nonce, merged inline style) fail closed.
import * as React from 'react';
import { jsx, jsxs } from 'react/jsx-runtime';

export const REGEXP_ONLY_DIGITS = '^\\d+$';
export const REGEXP_ONLY_CHARS = '^[a-zA-Z]+$';
export const REGEXP_ONLY_DIGITS_AND_CHARS = '^[a-zA-Z0-9]+$';

export const OTPInputContext = React.createContext({
  slots: [],
  isFocused: false,
  isHovering: false,
});

function unsupported(name, reason, instead) {
  throw new Error(`input-otp ${name} is not supported on native targets: ${reason}. Instead: ${instead}.`);
}

export const OTPInput = React.forwardRef(function OTPInput(
  {
    maxLength,
    value: valueProp,
    defaultValue,
    onChange,
    onComplete,
    pattern,
    inputMode = 'numeric',
    autoComplete = 'one-time-code',
    containerClassName,
    className,
    children,
    render,
    disabled,
    placeholder,
    pushPasswordManagerStrategy,
    pasteTransformer,
    noScriptCSSFallback,
    textAlign,
    nonce,
    style,
    onFocus,
    onBlur,
    onPointerEnter,
    onPointerLeave,
    ...props
  },
  forwardedRef,
) {
  if (!Number.isInteger(maxLength) || maxLength <= 0) {
    unsupported('maxLength', 'maxLength must be a positive integer', 'pass a positive integer such as maxLength={6}');
  }
  if (pasteTransformer !== undefined) {
    unsupported(
      'pasteTransformer',
      'native inputs do not intercept DOM clipboard paste events',
      'normalize the value inside onChange',
    );
  }
  if (noScriptCSSFallback !== undefined && noScriptCSSFallback !== null) {
    unsupported(
      'noScriptCSSFallback',
      '<noscript> and <style> elements do not exist on native targets',
      'omit noScriptCSSFallback or pass null',
    );
  }
  if (pushPasswordManagerStrategy !== undefined && pushPasswordManagerStrategy !== 'none') {
    unsupported(
      `pushPasswordManagerStrategy="${pushPasswordManagerStrategy}"`,
      'browser password-manager badge width shifting is DOM-only',
      'omit pushPasswordManagerStrategy or pass "none"',
    );
  }
  if (textAlign !== undefined && textAlign !== 'left') {
    unsupported(
      `textAlign="${textAlign}"`,
      'the hidden native input overlay does not align invisible selection text',
      'omit textAlign or align characters inside each slot',
    );
  }
  if (nonce !== undefined) {
    unsupported('nonce', 'CSP style nonces do not exist on native targets', 'omit nonce');
  }
  if (style !== undefined) {
    unsupported(
      'style',
      'dynamic inline styles cannot be merged with the transparent OTP overlay input on native targets',
      'style with className or containerClassName',
    );
  }

  const [uncontrolled, setUncontrolled] = React.useState(() => String(defaultValue ?? '').slice(0, maxLength));
  const controlled = valueProp !== undefined;
  const value = controlled ? String(valueProp) : uncontrolled;
  const [focused, setFocused] = React.useState(false);
  const [hovering, setHovering] = React.useState(false);
  const prevLength = React.useRef(value.length);

  const regex = React.useMemo(() => {
    if (!pattern) return null;
    return typeof pattern === 'string' ? new RegExp(pattern) : pattern;
  }, [pattern]);

  const active = Math.min(value.length, maxLength - 1);
  const contextValue = React.useMemo(() => {
    const slots = Array.from({ length: maxLength }, (_, i) => {
      const isActive = focused && i === active;
      return {
        char: value[i] ?? null,
        placeholderChar: placeholder?.[i] ?? null,
        isActive,
        hasFakeCaret: isActive && value[i] === undefined,
      };
    });
    return { slots, isFocused: focused, isHovering: hovering };
  }, [maxLength, focused, hovering, active, value, placeholder]);

  const content = render ? render(contextValue) : children;

  return jsx(OTPInputContext.Provider, {
    value: contextValue,
    children: jsxs('div', {
      'data-input-otp-container': '',
      className: containerClassName,
      style: { position: 'relative' },
      onPointerEnter: (event) => {
        setHovering(true);
        onPointerEnter?.(event);
      },
      onPointerLeave: (event) => {
        setHovering(false);
        onPointerLeave?.(event);
      },
      children: [
        content,
        // Keep the real field hittable and accessible. Only the slots draw its characters.
        jsx('div', {
          style: { position: 'absolute', inset: 0 },
          children: jsx('input', {
            ref: forwardedRef,
            'data-input-otp': '',
            autoComplete,
            inputMode,
            value,
            disabled,
            maxLength,
            className,
            style: {
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              color: 'transparent',
              backgroundColor: 'transparent',
            },
            onChange: (event) => {
              const next = String(event.target?.value ?? '').slice(0, maxLength);
              if (next.length > 0 && regex && !regex.test(next)) return;
              if (!controlled) setUncontrolled(next);
              onChange?.(next);
              if (next.length === maxLength && prevLength.current < maxLength) {
                onComplete?.(next);
              }
              prevLength.current = next.length;
            },
            onFocus: (event) => {
              setFocused(true);
              onFocus?.(event);
            },
            onBlur: (event) => {
              setFocused(false);
              onBlur?.(event);
            },
            ...props,
          }),
        }),
      ],
    }),
  });
});
