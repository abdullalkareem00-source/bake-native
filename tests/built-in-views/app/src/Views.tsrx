// Every use here only passes its props on, so the build puts the host element in its place.
import { Text, View } from '@bake-native/octane';

export function Views(props) @{
  const card = props.card;
  <View class={card.tone === 'warm' ? 'card card-warm' : 'card'} nativeID={'card-' + card.id} testID="card" accessibilityLabel={card.name}>
    <View class="head">
      <Text class="name">{card.name}</Text>
      @if (card.online) {
        <Text class="badge" style={{ color: '#16a34a' }}>online</Text>
      }
    </View>
    @for (const row of card.rows; key row.id) {
      <View class="row">
        <Text class="label">{row.label}</Text>
        <View class="bar" style={{ width: row.width + 'px' }} />
        <Text class="count" accessibilityLabel={row.count + ' items'}>{String(row.count)}</Text>
      </View>
    }
    <View class="rule" />
    <Text class="hello">Hello {card.name}!</Text>
    <Text class="rate">{props.rate$} per second</Text>
    <Text class="note">
      Updated {card.rows.length} lists
      today
    </Text>
  </View>
}
