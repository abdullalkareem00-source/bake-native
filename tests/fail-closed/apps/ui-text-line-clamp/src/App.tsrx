// expect: (none)
// target: android
// numberOfLines > 1 is a CSS line clamp (display: -webkit-box; -webkit-box-orient: vertical;
// -webkit-line-clamp: N; overflow: hidden), which the core draws as Chrome does: it builds for
// native targets, static or dynamic.
import { useState } from 'octane';
import { Column, Text } from '@bake-native/octane/ui';

export function App() @{
  const [n, setN] = useState(3);
  <Column spacing={8} style={{ width: '200px' }}>
    <Text numberOfLines={1}>One line that is longer than the column is wide, so it ends in an ellipsis</Text>
    <Text numberOfLines={2}>Two lines of a paragraph that is longer than two lines at this width, so the second line ends in an ellipsis</Text>
    <Text numberOfLines={n} textStyle={{ fontSize: 13, lineHeight: 18 }}>A clamp from state: three lines of a paragraph that is longer than three lines at this width</Text>
  </Column>
}
