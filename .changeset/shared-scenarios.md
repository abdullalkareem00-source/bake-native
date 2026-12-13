---
"@bake-native/core": minor
---

Shared test scenarios: a module's `<Name>.scenarios.json` (calls that are taken, return a value, or are rejected with a code or message) runs on the Apple hosts (`BakeNativeScenarios.run`), the Rust hosts (`run_scenarios`) and the web (`runScenarios` from `@bake-native/core/native-scenarios`) by the same rules.
