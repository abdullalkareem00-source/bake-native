export default {
  targets: ['web', 'ios', 'mac', 'android', 'windows'],
  fonts: ['geist'],
  css: {
    // Generated CSS that native targets do not draw yet. Each target leaves out what it rejects.
    webOnly: [
      // Tailwind's preflight: parts of browser controls, Firefox and shadow hosts.
      '::file-selector-button',
      '::placeholder',
      '::-webkit-*',
      ':-moz-*',
      ':host',
      'resize',
      // shadcn/ui Card, Button and Dialog.
      'text-underline-offset',
      // The rest of the gallery's components. Each is left out on native targets, which draw:
      // - no list bullets, tabular digits or selection color (Field's error list,
      //   Badge, Native Select);
      'list-style-type',
      'font-variant-numeric',
      '::selection',
      // - no blending of Avatar's ring;
      'mix-blend-mode',
      'background-blend-mode',
    ],
  },
  // react-remove-scroll-bar (Radix Dialog's scroll lock) is MIT but ships no license file.
  notices: [
    {
      name: 'react-remove-scroll-bar',
      version: '2.3.8',
      license: 'MIT',
      url: 'https://github.com/theKashey/react-remove-scroll-bar',
      file: 'licenses/react-remove-scroll-bar.txt',
    },
  ],
};
