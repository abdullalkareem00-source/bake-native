import assert from 'node:assert/strict';
import { test } from 'vitest';
import { hasNative, ModuleDefinition, NativeModule, NativeModuleRegistry, registerWebModule } from '@bake-native/core';

class GreetingModule extends NativeModule {
  private readonly prefix: string;
  constructor(prefix: string) {
    super();
    this.prefix = prefix;
  }

  hello(name: string) {
    return this.prefix + name;
  }

  lookup(id: number) {
    if (!id) throw new Error('missing user');
    return this.prefix + id;
  }

  definition() {
    return new ModuleDefinition('Greeting').function('hello', this.hello).asyncFunction('lookup', this.lookup);
  }
}

declare module '@bake-native/core' {
  interface NativeModules {
    Greeting: ReturnType<GreetingModule['definition']>['members'];
    Catalog: { count(): number };
  }
}

test('a module instance exposes just its declared methods and always rejects async failures', async () => {
  registerWebModule(new GreetingModule('Hi '));
  const greeting = NativeModuleRegistry.getEnforcing<ReturnType<GreetingModule['definition']>['members']>('Greeting');
  assert.ok(hasNative('Greeting.hello'));
  assert.deepEqual(Object.keys(greeting), ['hello', 'lookup']);
  assert.equal(greeting.hello('Ada'), 'Hi Ada');
  const result: Promise<string> = greeting.lookup(7);
  assert.ok(result instanceof Promise);
  assert.equal(await result, 'Hi 7');
  await assert.rejects(greeting.lookup(0), /missing user/);
});

test('conflicting definitions fail before replacing a working web module', () => {
  registerWebModule('Catalog', { count: () => 4 });
  class Catalog extends NativeModule {
    definition() {
      return new ModuleDefinition('Catalog').function('count', () => 1).asyncFunction('count', async () => 2);
    }
  }
  assert.throws(() => registerWebModule(new Catalog()), /Catalog\.count/);
  assert.equal(NativeModuleRegistry.getEnforcing<{ count(): number }>('Catalog').count(), 4);
});

test('the definition rejects names that cannot be called through native.Module.method', () => {
  assert.throws(() => new ModuleDefinition('bad.name'), /bad.name/);
  for (const key of ['then', 'toJSON', 'onChange', 'bad.name']) {
    assert.throws(() => new ModuleDefinition('Greeting').function(key, () => 1), /Greeting/);
  }
});
