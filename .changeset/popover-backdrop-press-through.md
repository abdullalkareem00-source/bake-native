---
"@bake-native/core": patch
---

A press outside an open popover now reaches the element under it on native targets, as in the browser, and still closes the popover. Before, the popover's `::backdrop` took the press whenever a rule styled `::backdrop`, as Tailwind's preflight does. For example, with a menu open, a press on another menu's trigger or on a back button only closed the menu. The backdrop now has `pointer-events: none`, as in the UA style sheet.
