---
"@bake-native/react-router": minor
"@bake-native/octane-router": minor
"@bake-native/router-core": patch
"@bake-native/react": minor
"@bake-native/octane": minor
"bake-native": patch
"@bake-native/core": patch
"@bake-native/screens": patch
---

Use `createRouter` and `RouterProvider` from the matching router package for both launch routes and in-app navigation. The renderer roots no longer export the previous screen registration helper.

Read the nearest RouterProvider's router with `useRouter()` from a screen or any child component. Pass the app router type to check navigation paths, parameters and search keys across files.

Use `useRouterState(selector)` to subscribe to a value in the navigation history, `useRouterState()` for the whole stack, and `useIsFocused()` to track the active visit.
