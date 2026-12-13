// Private C ABI for the runtime and generated C++ view glue.
#pragma once
#include "bakenative_native_modules.h"

#ifdef __cplusplus
extern "C" {
#endif

typedef struct bake_result {
  bool ok;
  char *value;    // JSON.stringify(result) or String(result); malloc'd, free with bake_string_free
  char *error;    // set when !ok; malloc'd
  int32_t iterations;
  double total_ns, first_ns, warm_ns;
} bake_result;

/// `time_limit_ms` (0 = off) aborts runaway JS per load / call batch (HBC must be baked with
/// -emit-async-break-check for the VM to notice).
BAKE_HERMES_API bake_engine *bake_engine_create(uint32_t time_limit_ms);
BAKE_HERMES_API void bake_engine_destroy(bake_engine *engine);

/// Bytecode version this VM accepts.
BAKE_HERMES_API uint32_t bake_bytecode_version(void);

/// Evaluates a .hbc file (rejects anything that is not Hermes bytecode).
BAKE_HERMES_API bake_result bake_engine_load_bytecode(bake_engine *engine, const char *path);

/// globalThis[name](...JSON.parse(args_json)), `iterations` times.
BAKE_HERMES_API bake_result bake_engine_call(bake_engine *engine, const char *name, const char *args_json, int32_t iterations);

/// Drains `__host.post(channel, payload)` messages as a JSON array of [channel, payload].
BAKE_HERMES_API char *bake_engine_take_messages_json(bake_engine *engine);
/// Drains console output as a JSON array of strings.
BAKE_HERMES_API char *bake_engine_take_logs_json(bake_engine *engine);
/// Drains console output line by line (`line` borrows each UTF-8 line for the call). Returns the
/// number of lines; with no console output nothing is allocated.
BAKE_HERMES_API size_t bake_engine_take_logs(bake_engine *engine, void (*line)(void *context, const char *utf8, size_t length),
                                           void *context);

// ---------------------------------------------------------------------------------------------
// Typed entry into JS: the host's per-event calls (events, timers, fetch answers, host events).
// No JSON: the function is resolved once, its arguments are built in the VM as JS values, and
// its result is discarded without being described.

/// Handle for `globalThis[name]` when it is a function (0 when it is not, yet). Resolve once and
/// keep it: the handle holds that function value for the engine's lifetime.
typedef uint32_t bake_function;
BAKE_HERMES_API bake_function bake_engine_function(bake_engine *engine, const char *name);

/// The arguments of the next bake_engine_invoke, pushed in order. Scalars push one value.
/// `push_object` opens an object; each `set_key` pops the value pushed last into it; `end_object`
/// pushes the finished object. `push_array(count)` pops the last `count` values into an array.
/// A failure is kept and reported by the next invoke.
BAKE_HERMES_API void bake_engine_push_undefined(bake_engine *engine);
BAKE_HERMES_API void bake_engine_push_null(bake_engine *engine);
BAKE_HERMES_API void bake_engine_push_bool(bake_engine *engine, bool value);
BAKE_HERMES_API void bake_engine_push_number(bake_engine *engine, double value);
BAKE_HERMES_API void bake_engine_push_string(bake_engine *engine, const char *utf8, size_t length);
BAKE_HERMES_API void bake_engine_push_object(bake_engine *engine);
BAKE_HERMES_API void bake_engine_set_key(bake_engine *engine, const char *utf8, size_t length);
BAKE_HERMES_API void bake_engine_end_object(bake_engine *engine);
BAKE_HERMES_API void bake_engine_push_array(bake_engine *engine, size_t count);

/// `function(...pushed values)`, then drains microtasks; the stack is empty afterwards. NULL on
/// success, else the error (message and JS stack; free with bake_string_free).
BAKE_HERMES_API char *bake_engine_invoke(bake_engine *engine, bake_function function);

// ---------------------------------------------------------------------------------------------
// Generated C++ glue (a native view's commands, `<Name>ViewJSI.h` over BakeNativeViews.h): JSI host
// functions that read `jsi::Value`s straight into C++ types, plus the way back onto the JS thread
// to settle their promises from any thread. C hosts and Swift never need these.

/// The engine's `facebook::jsi::Runtime *` (JS thread only).
BAKE_HERMES_API void *bake_engine_jsi(bake_engine *engine);
/// The engine whose runtime is `jsi_runtime` (as bake_engine_jsi returned it); NULL for a runtime
/// no live engine owns. JS thread.
BAKE_HERMES_API bake_engine *bake_engine_from_jsi(void *jsi_runtime);

/// A job on the engine's JS thread. `engine` is NULL when the engine is gone (closed root, a
/// reload replaced it): the job still runs once so `ctx` can be released.
typedef void (*bake_engine_job)(void *ctx, bake_engine *engine);

/// How to reach an engine's JS thread from any thread; the core that runs the engine provides it
/// (bake-runtime: its core-thread queue). `post` never blocks and returns false, without running
/// the job, once the thread is gone. `retain` / `release` count the holders of `ctx` (a copy
/// kept by a pending promise outlives the engine).
typedef struct bake_js_invoker {
  void *ctx;
  bool (*post)(void *ctx, bake_engine_job job, void *job_ctx);
  void (*retain)(void *ctx);
  void (*release)(void *ctx);
} bake_js_invoker;

/// Sets (copies and retains) the engine's invoker; NULL clears it. JS thread, before the bundle
/// runs.
BAKE_HERMES_API void bake_engine_set_js_invoker(bake_engine *engine, const bake_js_invoker *invoker);
/// A retained copy of the engine's invoker in `*out` (release it with `out->release(out->ctx)`);
/// false when none is set.
BAKE_HERMES_API bool bake_engine_js_invoker(bake_engine *engine, bake_js_invoker *out);
/// Any thread: queues `job(ctx, engine)` on the invoker's JS thread; when it cannot (the thread
/// is gone) runs `job(ctx, NULL)` at once. Returns whether it was queued.
BAKE_HERMES_API bool bake_js_invoker_post(const bake_js_invoker *invoker, bake_engine_job job, void *ctx);

/// The promise of one call into native code that settles later, from any thread, exactly once:
/// resolving or rejecting consumes the handle (posting the settle to the JS thread through the
/// engine's invoker); freeing an unsettled handle rejects it with `E_DROPPED`.
typedef struct bake_js_promise bake_js_promise;

/// JS thread: a new pending Promise written into `*out_jsi_value` (a `facebook::jsi::Value *`)
/// and its handle. NULL (nothing written) when the engine has no invoker.
BAKE_HERMES_API bake_js_promise *bake_js_promise_new(bake_engine *engine, void *out_jsi_value);
/// Any thread: resolves with `value` (consumed; NULL = undefined) and frees the handle.
BAKE_HERMES_API void bake_js_promise_resolve(bake_js_promise *promise, bake_value *value);
/// Any thread: rejects with an Error carrying `code` and `message` (UTF-8, copied) and frees the
/// handle.
BAKE_HERMES_API void bake_js_promise_reject(bake_js_promise *promise, const char *code, size_t code_length,
                                          const char *message, size_t message_length);
/// Any thread: frees an unsettled handle, rejecting the promise with `E_DROPPED`.
BAKE_HERMES_API void bake_js_promise_free(bake_js_promise *promise);

// ---------------------------------------------------------------------------------------------
// Intl (docs/design/hermes-intl.md): Hermes built with BakeNative's ICU backend (Android) formats
// through a provider the host installs (intl.oschema, `bake_intl_abi.h`). The core forwards the
// provider it was given here before its first engine runs JS. Elsewhere (Apple: Foundation;
// Windows: icu.dll built in) this does nothing.
struct bake_intl_provider;
/// Any thread, before the first engine runs JS: installs the provider (copied; its `ctx` lives
/// for the process). Later calls are ignored.
BAKE_HERMES_API void bake_intl_install(const struct bake_intl_provider *provider);

BAKE_HERMES_API void bake_result_free(bake_result *result);
BAKE_HERMES_API void bake_string_free(char *s);

#ifdef __cplusplus
}
#endif
