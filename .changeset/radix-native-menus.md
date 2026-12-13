---
'@bake-native/react': minor
---

Native Radix menus: `@radix-ui/react-menu`, `-dropdown-menu`, `-context-menu` and `-menubar` build for native targets, so shadcn's DropdownMenu, ContextMenu and Menubar run as the CLI wrote them. The Popper takes a `virtualRef` point anchor (ContextMenu) and keeps content shown by the press that opened it; a DismissableLayer hears Escape and Back as a close request (`CloseWatcher`), so the newest layer closes wherever the focus is.
