import assert from 'node:assert/strict';
import { onTestFinished, test } from 'vitest';
import { createElement as h, useState } from 'react';
import { reactRenderer } from '../../native-reconciler.js';
import {
  BottomSheet,
  ContentUnavailableView,
  Form,
  Host,
  LabeledContent,
  Link,
  Section,
  Text,
  Toggle,
  VStack,
  padding,
} from '@bake-native/react/ui/swift-ui';
import * as SwiftUI from '@bake-native/react/ui/swift-ui';

test('SwiftUI arrangement forwards the style, axes and both child views', () => {
  function TwoPanes() {
    return h(Host, null, h(SwiftUI.ArrangementView, { arrangement: 'split', axes: 'vertical' },
      h(Text, null, 'Editor'), h(Text, null, 'Preview')));
  }
  const root = reactRenderer.createRoot({ id: 'native' });
  onTestFinished(() => root.dispose());
  const { commands } = root.prepare(TwoPanes, {}).batch;
  const panes = commands.find(c => c.type === 'swiftui-arrangementview');
  assert.equal(panes.props.arrangement, 'split');
  assert.equal(panes.props.axes, 'vertical');
  assert.equal(commands.filter(c => c.type === 'swiftui-text').length, 2);
});

test('a glass toolbar button keeps its circular border shape and accessible label', (t) => {
  function Toolbar() {
    return h(
      Host,
      null,
      h(SwiftUI.Button, {
        label: 'Show keyboard',
        systemImage: 'keyboard',
        modifiers: [SwiftUI.buttonStyle('glass'), SwiftUI.buttonBorderShape('circle'), SwiftUI.labelStyle('iconOnly')],
      }),
    );
  }
  const root = reactRenderer.createRoot({ id: 'native' });
  onTestFinished(() => root.dispose());
  const button = root.prepare(Toolbar, {}).batch.commands.find((c) => c.type === 'swiftui-button');
  assert.equal(button.props.label, 'Show keyboard');
  assert.deepEqual(button.props.modifiers, [
    { $type: 'buttonStyle', style: 'glass' },
    { $type: 'buttonBorderShape', shape: 'circle' },
    { $type: 'labelStyle', style: 'iconOnly' },
  ]);
});

test('an empty SwiftUI form bakes its title, symbol and description as a native row', () => {
  function Screen() {
    return h(
      Host,
      null,
      h(
        Form,
        null,
        h(
          Section,
          null,
          h(ContentUnavailableView, {
            title: 'No saved computers',
            systemImage: 'laptopcomputer.and.iphone',
            description: 'Scan a pairing code to add a computer.',
          }),
        ),
      ),
    );
  }

  const root = reactRenderer.createRoot({ id: 'native' });
  const row = root.prepare(Screen, {}).batch.commands.find((c) => c.type === 'swiftui-contentunavailableview');
  assert.equal(row.props.title, 'No saved computers');
  assert.equal(row.props.systemImage, 'laptopcomputer.and.iphone');
  assert.equal(row.props.description, 'Scan a pairing code to add a computer.');
  root.dispose();
});

test('a native settings form keeps link destinations and the values of labeled rows', () => {
  function Settings() {
    return h(
      Host,
      null,
      h(
        Form,
        null,
        h(
          Section,
          null,
          h(LabeledContent, { label: 'Device' }, h(Text, null, 'Studio Mac')),
          h(Link, { label: 'Privacy Policy', destination: 'https://example.com/privacy' }),
        ),
      ),
    );
  }

  const root = reactRenderer.createRoot({ id: 'native' });
  const ops = root.prepare(Settings, {}).batch.commands;
  const link = ops.find((c) => c.type === 'swiftui-link');
  assert.equal(link.props.label, 'Privacy Policy');
  assert.equal(link.props.destination, 'https://example.com/privacy');
  const row = ops.find((c) => c.type === 'swiftui-labeledcontent');
  assert.equal(row.props.label, 'Device');
  assert.ok(ops.some((c) => c.type === '#text' && c.props.value === 'Studio Mac'));
  root.dispose();
});

test('a trailing swipe action removes its saved row without selecting the row or its neighbor', (t) => {
  const selected = [];
  function SavedComputers() {
    const [names, setNames] = useState(['Studio', 'Desktop']);
    const rows = names.map((name) =>
      h(
        SwiftUI.SwipeActions,
        { key: name },
        h(SwiftUI.Button, { label: name, onPress: () => selected.push(name) }),
        h(
          SwiftUI.SwipeActionGroup,
          { edge: 'trailing', allowsFullSwipe: false },
          h(SwiftUI.Button, {
            label: `Delete ${name}`,
            role: 'destructive',
            onPress: () => setNames((old) => old.filter((saved) => saved !== name)),
          }),
        ),
      ),
    );
    return h(Host, null, h(Form, null, h(Section, null, rows)));
  }
  const commits = [];
  const root = reactRenderer.createRoot({
    id: 'native',
    events: {
      classify(name) {
        return { type: name.slice(2).toLowerCase(), priority: 'discrete' };
      },
    },
    updates: {
      classify() {
        return 'update';
      },
    },
    prepareBatch(_, batch) {
      return {
        apply() {
          commits.push(batch.commands);
        },
      };
    },
  });
  onTestFinished(() => root.dispose());
  const baked = root.prepare(SavedComputers, {}).batch.commands;
  root.render(SavedComputers, {});
  const groups = baked.filter((c) => c.op === 'create' && c.type === 'swiftui-swipeactiongroup');
  assert.deepEqual(
    groups.map((c) => c.props),
    [
      { edge: 'trailing', allowsFullSwipe: false },
      { edge: 'trailing', allowsFullSwipe: false },
    ],
  );
  const [studio, desktop] = baked.filter((c) => c.op === 'create' && c.type === 'swiftui-swipeactions');
  const removeStudio = baked.find((c) => c.props?.label === 'Delete Studio');
  assert.equal(removeStudio.props.role, 'destructive');
  root.dispatchEvent(baked.find((c) => c.id === removeStudio.id && c.type === 'press').listener.id, {});
  assert.ok(commits.at(-1).some((c) => c.op === 'remove' && c.id === studio.id));
  assert.ok(!commits.at(-1).some((c) => c.id === desktop.id));
  assert.deepEqual(selected, []);
});

test('a native toggle updates the baked status text without replacing either control', () => {
  function Settings() {
    const [enabled, setEnabled] = useState(false);
    return h(
      Host,
      null,
      h(
        VStack,
        { modifiers: [padding({ all: 12 })] },
        h(Toggle, { label: 'Notifications', isOn: enabled, onIsOnChange: setEnabled }),
        h(Text, null, enabled ? 'Enabled' : 'Disabled'),
      ),
    );
  }

  const commits = [];
  const root = reactRenderer.createRoot({
    id: 'native',
    events: {
      classify(name) {
        return { type: name.slice(2).toLowerCase(), priority: 'discrete' };
      },
    },
    updates: {
      classify() {
        return 'update';
      },
    },
    prepareBatch(_, batch) {
      return {
        apply() {
          commits.push(batch.commands);
        },
      };
    },
  });
  const baked = root.prepare(Settings, {}).batch.commands;
  root.render(Settings, {});
  assert.deepEqual(commits[0], baked);

  const toggle = baked.find((c) => c.type === 'swiftui-toggle');
  const label = baked.find((c) => c.type === '#text' && c.props.value === 'Disabled');
  assert.equal(toggle.props.isOn, false);
  assert.deepEqual(baked.find((c) => c.type === 'swiftui-vstack').props.modifiers, [{ $type: 'padding', all: 12 }]);
  const listener = baked.find((c) => c.id === toggle.id && c.type === 'isonchange').listener;

  root.dispatchEvent(listener.id, { isOn: true });
  const update = commits.at(-1);
  assert.ok(update.every((c) => c.op === 'update'));
  assert.equal(update.find((c) => c.id === toggle.id).props.isOn, true);
  assert.equal(update.find((c) => c.id === label.id).props.value, 'Enabled');
  root.dispose();
});

test('baking a screen with a SwiftUI descendant outside its Host reports the supported rewrite', () => {
  function Status() {
    return h(Text, null, 'Ready');
  }
  function Screen() {
    return h('div', null, h(Status));
  }
  const root = reactRenderer.createRoot({ id: 'native' });
  assert.throws(() => root.prepare(Screen, {}), /ui-swift-ui-host.*Wrap.*<Host>.*@bake-native\/react\/ui\/swift-ui/);
});

test('a full-screen cover can wait for the settings sheet to finish dismissing', (t) => {
  function Settings() {
    const [open, setOpen] = useState(true);
    const [billing, setBilling] = useState(false);
    return h(
      Host,
      null,
      h(
        BottomSheet,
        { isPresented: open, onIsPresentedChange: setOpen, onDismiss: () => setBilling(true) },
        h(Text, null, 'Settings'),
      ),
      h(BottomSheet, { isPresented: billing, fullScreen: true }, h(Text, null, 'Billing')),
    );
  }

  const commits = [];
  const root = reactRenderer.createRoot({
    id: 'native',
    events: {
      classify(name) {
        return { type: name.slice(2).toLowerCase(), priority: 'discrete' };
      },
    },
    updates: {
      classify() {
        return 'update';
      },
    },
    prepareBatch(_, batch) {
      return {
        apply() {
          commits.push(batch.commands);
        },
      };
    },
  });
  onTestFinished(() => root.dispose());
  const baked = root.prepare(Settings, {}).batch.commands;
  root.render(Settings, {});
  const [settings, billing] = baked.filter((c) => c.op === 'create' && c.type === 'swiftui-bottomsheet');
  const listener = (type) => baked.find((c) => c.id === settings.id && c.type === type).listener.id;
  assert.equal(billing.props.isPresented, false);
  assert.equal(billing.props.fullScreen, true);

  root.dispatchEvent(listener('ispresentedchange'), { isPresented: false });
  assert.equal(commits.at(-1).find((c) => c.id === settings.id).props.isPresented, false);
  assert.ok(!commits.at(-1).some((c) => c.id === billing.id));

  root.dispatchEvent(listener('dismiss'), {});
  assert.equal(commits.at(-1).find((c) => c.id === billing.id).props.isPresented, true);
});
