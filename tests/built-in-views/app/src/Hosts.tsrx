// The host elements `View` and `Text` render on native targets, written out.
export function Hosts(props) @{
  const card = props.card;
  <bake-container class={card.tone === 'warm' ? 'card card-warm' : 'card'} id={'card-' + card.id} data-testid="card" aria-label={card.name}>
    <bake-container class="head">
      <bake-text class="name">{card.name}</bake-text>
      @if (card.online) {
        <bake-text class="badge" style={{ color: '#16a34a' }}>online</bake-text>
      }
    </bake-container>
    @for (const row of card.rows; key row.id) {
      <bake-container class="row">
        <bake-text class="label">{row.label}</bake-text>
        <bake-container class="bar" style={{ width: row.width + 'px' }} />
        <bake-text class="count" aria-label={row.count + ' items'}>{String(row.count)}</bake-text>
      </bake-container>
    }
    <bake-container class="rule" />
    <bake-text class="hello">Hello {card.name}!</bake-text>
    <bake-text class="rate">{props.rate$} per second</bake-text>
    <bake-text class="note">
      Updated {card.rows.length} lists
      today
    </bake-text>
  </bake-container>
}
