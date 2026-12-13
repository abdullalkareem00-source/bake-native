// A name the file uses as a value keeps its component: these are the `View` and `Text` components
// themselves, which is what a use with a `ref` or a spread also gets.
import { Text, View } from '@bake-native/octane';

const Box = View;
const Label = Text;

export function Components(props) @{
  const card = props.card;
  <Box class={card.tone === 'warm' ? 'card card-warm' : 'card'} nativeID={'card-' + card.id} testID="card" accessibilityLabel={card.name}>
    <Box class="head">
      <Label class="name">{card.name}</Label>
      @if (card.online) {
        <Label class="badge" style={{ color: '#16a34a' }}>online</Label>
      }
    </Box>
    @for (const row of card.rows; key row.id) {
      <Box class="row">
        <Label class="label">{row.label}</Label>
        <Box class="bar" style={{ width: row.width + 'px' }} />
        <Label class="count" accessibilityLabel={row.count + ' items'}>{String(row.count)}</Label>
      </Box>
    }
    <Box class="rule" />
    <Label class="hello">Hello {card.name}!</Label>
    <Label class="rate">{props.rate$} per second</Label>
    <Label class="note">
      Updated {card.rows.length} lists
      today
    </Label>
  </Box>
}
