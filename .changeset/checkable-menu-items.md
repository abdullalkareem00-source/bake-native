---
"@bake-native/core": patch
---

`role="menuitemcheckbox"` and `role="menuitemradio"` are supported. Their `aria-checked` reaches native accessibility as a checked menu item: on iOS the value says "menu item, checked" and the item is selected; on macOS it carries the menu item mark; on Android it is a checkable `MenuItem`; on Windows a menu item with the Toggle or SelectionItem pattern. Before, a checkable menu item had to use `role="menuitem"`, and its checked state was dropped on every native target. The host schema digest changes: rebuild hosts and bundles.
