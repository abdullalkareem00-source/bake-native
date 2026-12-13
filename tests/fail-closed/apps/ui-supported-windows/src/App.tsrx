// expect: (none)
// target: windows
// Every v0.1 component and prop of @bake-native/octane/ui builds for Windows (drawn with CSS, as on the
// web), TabBar included (the CSS bar: no <bake-tabbar> in the Windows bundle).
import { useState } from 'octane';
import * as UI from '@bake-native/octane/ui';
import { Host, Column, Row, Spacer, Text, Button, Switch, Checkbox, Slider, Picker, PickerItem, TextInput, Header, TabBar } from '@bake-native/octane/ui';

export function App() @{
  const [v, setV] = useState(1);
  <>
    <Header title="Universal" largeTitle rightItems={[{ id: 'add', systemImage: 'plus' }]} onItemPress={() => {}} />
    <Host matchContents colorScheme="dark" style={{ padding: '8px' }} testID="host" hidden={false}>
      <Column spacing={8} alignment="center" testID="col">
        <Row spacing={4} alignment="end">
          <Text textStyle={{ fontSize: 17, fontWeight: 'bold', color: '#333333' }} numberOfLines={1}>Title</Text>
          <Spacer flexible />
          <Spacer size={8} />
          <Button label="Go" variant="outlined" disabled={false} onPress={() => setV(v + 1)} />
          <UI.Button variant="text">Child label</UI.Button>
        </Row>
        <Text numberOfLines={2}>Two lines at most: a longer paragraph ends in an ellipsis on the second line</Text>
        <Switch label="On" value={v > 0} onValueChange={() => {}} disabled={false} testID="sw" />
        <Checkbox label="Check" value onValueChange={() => {}} />
        <Slider value={0.5} min={0} max={1} step={0.25} onValueChange={() => {}} />
        <Picker selectedValue={v} onValueChange={setV} appearance="menu" enabled accessibilityLabel="Pick">
          <Picker.Item label="One" value={1} />
          <PickerItem label="Two" value={2} />
        </Picker>
        <TextInput value="a" onChangeText={() => {}} placeholder="Name" secureTextEntry maxLength={20} autoCapitalize="none"
          autoCorrect={false} inputMode="email" enterKeyHint="done" autoComplete="email" onSubmitEditing={() => {}}
          onFocus={() => {}} onBlur={() => {}} accessibilityLabel="Name" />
        <TextInput defaultValue="" multiline rows={3} />
      </Column>
    </Host>
    <TabBar tabs={[{ id: 'a', title: 'A', icon: 'home', badge: 2 }, { id: 'b', label: 'B', icon: 'star' }]} selected="a"
      onSelect={() => {}} tintColor="#ff0000" inactiveTintColor="#888888" backgroundColor="#ffffff" labeled hidden={false} minimizeBehavior="never" />
  </>
}
