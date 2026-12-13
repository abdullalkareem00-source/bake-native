// A module with native dependencies on every host (native/core/Core.native.json): the fixture the
// PC compiles to prove the generated Gradle module and crate link them (docs/design/bake-add.md,
// "Native dependencies"). packages/cli/test/native-deps.test.ts builds it through the CLI.
import { defineConfig } from 'bake-native';

export default defineConfig({ targets: ['ios', 'android', 'windows'] });
