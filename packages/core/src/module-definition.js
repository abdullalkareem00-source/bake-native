/** Web counterpart of a host module. Subclasses implement definition(). */
export class NativeModule {}

export class ModuleDefinition {
  constructor(name) {
    if (typeof name !== 'string' || !/^[A-Z][A-Za-z0-9_]*$/.test(name)) {
      throw new TypeError(`Invalid native module name: ${name}`);
    }
    this.name = name;
    this.members = Object.create(null);
  }

  function(name, call) {
    // The native proxy hides then/toJSON and treats onX as an event subscription.
    if (typeof name !== 'string' || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(name) || /^(then$|toJSON$|on[A-Z])/.test(name)) {
      throw new TypeError(`Invalid function name: ${this.name}.${name}`);
    }
    if (name in this.members) throw new TypeError(`Duplicate function: ${this.name}.${name}`);
    this.members[name] = call;
    return this;
  }

  asyncFunction(name, call) {
    return this.function(name, async function (...args) {
      return call.apply(this, args);
    });
  }
}
