// expect: css-font-face-scoped

export function App() @{
  <>
    <p class="brand">Brand text</p>
    <style>
      @font-face { font-family: Brand; src: url(./brand.ttf); }
      .brand { font-family: Brand, sans-serif; }
    </style>
  </>
}
