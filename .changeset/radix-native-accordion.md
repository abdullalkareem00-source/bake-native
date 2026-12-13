---
'@bake-native/react': minor
---

Native Radix Accordion: `@radix-ui/react-accordion` builds for native targets, so shadcn's Accordion runs as the CLI wrote it, on the native Collapsible. The arrow keys, Home and End move the focus through the enabled triggers as published. Items in a native Radix collection (Accordion, the menus, Menubar, NavigationMenu, Select, and the roving focus of Tabs, Radio Group and Toggle Group) now keep the order they mounted in; before, an item that re-rendered moved to the end, so keyboard focus could go to the wrong item.
