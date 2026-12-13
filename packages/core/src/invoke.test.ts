import assert from 'node:assert/strict';
import { test } from 'vitest';
import { hasNative, invoke, NativeModuleRegistry, registerWebModule } from '@bake-native/core';

declare module '@bake-native/core' {
  interface NativeModules {
    Legacy: { hello(): string };
  }
}

function hello() {
  return invoke<string>('Greeting', 'hello');
}

test('a typed wrapper preserves the module receiver, arguments and sync or async result', async () => {
  const greeting = {
    message: 'Hello',
    hello() {
      return this.message;
    },
    async greet(first: string, last: string) {
      return `${this.message} ${first} ${last}`;
    },
  };
  registerWebModule('Greeting', greeting);
  const message: string = hello();
  assert.equal(message, 'Hello');
  const response = invoke<Promise<string>>('Greeting', 'greet', 'Ada', 'Lovelace');
  assert.ok(response instanceof Promise);
  assert.equal(await response, 'Hello Ada Lovelace');
});

test('a web module registered by name still exposes methods inherited from its class', () => {
  class Legacy {
    message = 'Hello';
    hello() {
      return this.message;
    }
  }
  registerWebModule('Legacy', new Legacy());
  const legacy = NativeModuleRegistry.getEnforcing<{ hello(): string }>('Legacy');
  assert.ok(hasNative('Legacy.hello'));
  assert.ok('hello' in legacy);
  assert.equal(legacy.hello(), 'Hello');
  assert.equal(invoke('Legacy', 'hello'), 'Hello');
  assert.throws(() => invoke('Legacy', 'constructor'), { code: 'E_UNKNOWN_FUNCTION' });
});

test('invoke reports unavailable modules and cannot call Object.prototype methods', () => {
  assert.throws(() => invoke('Missing', 'hello'), { code: 'E_UNAVAILABLE' });
  registerWebModule('Calendar', { today: () => 'Monday' });
  for (const method of ['unknown', 'constructor', 'toString', '__proto__']) {
    assert.equal(hasNative(`Calendar.${method}`), false);
    assert.throws(() => invoke('Calendar', method), { code: 'E_UNKNOWN_FUNCTION' });
  }
});
