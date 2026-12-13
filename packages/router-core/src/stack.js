export function reduceStack(screens, action) {
  switch (action.type) {
    case 'push':
      return [...screens, action.screen];
    case 'replace':
      return [...screens.slice(0, -1), action.screen];
    case 'reset':
      return [action.screen];
    case 'pop': {
      const { count } = action;
      if (screens.length === 1 || !Number.isInteger(count) || count < 1) return screens;
      return screens.slice(0, Math.max(1, screens.length - count));
    }
    case 'dismiss': {
      // A native dismissal can arrive after another push or an app-initiated back.
      const index = screens.findIndex((screen) => screen.key === action.key);
      return index > 0 ? screens.filter((_, i) => i !== index) : screens;
    }
  }
}
