import { createContext } from 'react';

// Direct children of a Universal Host fill its width. Deeper SwiftUI content uses its own frame.
export const InSwiftHost = createContext(false);
