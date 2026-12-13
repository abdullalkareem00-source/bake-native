// The README's primitive (vercel-labs/ui) without its focus recovery: createFocusRecovery reads
// `document` and `Element`, which native targets do not have (see full/ and README.md).
import { definePrimitive } from '@ui-sdk/core';

const searchField = definePrimitive({
  name: 'search-field',
  state: () => ({ value: '' }),
  api: (context) => ({
    set: (value: string) => context.store.set({ value }),
  }),
  slots: (slot) => ({
    input: slot({
      attrs: (state) => ({ value: state.value }),
      on: {
        input: (event, { api }) => api.set((event.target as HTMLInputElement).value),
      },
    }),
    clear: slot({
      present: (state) => state.value !== '',
      attrs: () => ({ type: 'button' }),
      press: ({ api }) => api.set(''),
    }),
  }),
});

export { searchField };
