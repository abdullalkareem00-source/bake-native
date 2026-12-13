#include "bakenative_hermes.h"

#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <mutex>
#include <string>
#include <unordered_map>
#include <vector>

#include "HermesBridge.h"

#if defined(BAKE_HERMES_INTL_PROVIDER)
// hermesvm's Intl backend (tools/build-hermes/intl/PlatformIntlBake.cpp).
extern "C" void bake_hermes_intl_install(const struct bake_intl_provider *provider);
#endif

BAKE_HERMES_API void bake_intl_install(const struct bake_intl_provider *provider) {
#if defined(BAKE_HERMES_INTL_PROVIDER)
  bake_hermes_intl_install(provider);
#else
  (void)provider;
#endif
}

struct bake_engine {
  bake::HermesEngine engine;
  /// How generated glue reaches this engine's JS thread (bake_engine_set_js_invoker).
  bake_js_invoker invoker{};
  ~bake_engine() {
    if (invoker.release) invoker.release(invoker.ctx);
  }
};

namespace {
/// jsi::Runtime * -> its engine, for glue that only sees the runtime (BakeNativeViews.h).
/// Never destroyed: exit() runs static destructors while root threads may still be tearing
/// their engines down (bake_engine_destroy erasing from a destroyed map crashed the process at
/// exit, after a clean run).
std::mutex &enginesMutex() {
  static auto *m = new std::mutex;
  return *m;
}
std::unordered_map<void *, bake_engine *> &engines() {
  static auto *map = new std::unordered_map<void *, bake_engine *>;
  return *map;
}
} // namespace

namespace {

char *dup(const std::string &s) {
  char *out = static_cast<char *>(std::malloc(s.size() + 1));
  std::memcpy(out, s.c_str(), s.size() + 1);
  return out;
}

std::string jsonString(const std::string &s) {
  std::string out = "\"";
  for (unsigned char c : s) {
    switch (c) {
      case '"': out += "\\\""; break;
      case '\\': out += "\\\\"; break;
      case '\n': out += "\\n"; break;
      case '\r': out += "\\r"; break;
      case '\t': out += "\\t"; break;
      default:
        if (c < 0x20) {
          char buf[8];
          std::snprintf(buf, sizeof buf, "\\u%04x", c);
          out += buf;
        } else {
          out += static_cast<char>(c);
        }
    }
  }
  return out + "\"";
}

bake_result convert(const bake::JSResult &r) {
  bake_result out{};
  out.ok = r.ok;
  out.value = dup(r.value);
  out.error = dup(r.error);
  out.iterations = r.iterations;
  out.total_ns = r.totalNs;
  out.first_ns = r.firstNs;
  out.warm_ns = r.warmNs;
  return out;
}

} // namespace

extern "C" {

bake_engine *bake_engine_create(uint32_t time_limit_ms) {
  auto engine = new bake_engine{bake::HermesEngine::create(time_limit_ms)};
  std::lock_guard<std::mutex> lock(enginesMutex());
  engines()[engine->engine.jsiRuntime()] = engine;
  return engine;
}

void bake_engine_destroy(bake_engine *engine) {
  if (!engine) return;
  {
    std::lock_guard<std::mutex> lock(enginesMutex());
    engines().erase(engine->engine.jsiRuntime());
  }
  delete engine;
}

uint32_t bake_bytecode_version(void) { return bake::HermesEngine::bytecodeVersion(); }

bake_result bake_engine_load_bytecode(bake_engine *engine, const char *path) {
  return convert(engine->engine.loadBytecode(path));
}

bake_result bake_engine_call(bake_engine *engine, const char *name, const char *args_json, int32_t iterations) {
  return convert(engine->engine.call(name, args_json ? args_json : "[]", iterations));
}

char *bake_engine_take_messages_json(bake_engine *engine) {
  std::string out = "[";
  bool first = true;
  for (const auto &m : engine->engine.takeMessages()) {
    if (!first) out += ",";
    first = false;
    out += "[" + jsonString(m.channel) + "," + jsonString(m.payload) + "]";
  }
  return dup(out + "]");
}

char *bake_engine_take_logs_json(bake_engine *engine) {
  std::string out = "[";
  bool first = true;
  for (const auto &l : engine->engine.takeLogs()) {
    if (!first) out += ",";
    first = false;
    out += jsonString(l);
  }
  return dup(out + "]");
}

size_t bake_engine_take_logs(bake_engine *engine, void (*line)(void *context, const char *utf8, size_t length),
                            void *context) {
  if (!engine->engine.hasLogs()) return 0;
  auto logs = engine->engine.takeLogs();
  if (line)
    for (const auto &l : logs) line(context, l.data(), l.size());
  return logs.size();
}

// ---- typed entry

bake_function bake_engine_function(bake_engine *engine, const char *name) {
  return name ? engine->engine.function(name) : 0;
}
void bake_engine_push_undefined(bake_engine *engine) { engine->engine.pushUndefined(); }
void bake_engine_push_null(bake_engine *engine) { engine->engine.pushNull(); }
void bake_engine_push_bool(bake_engine *engine, bool value) { engine->engine.pushBool(value); }
void bake_engine_push_number(bake_engine *engine, double value) { engine->engine.pushNumber(value); }
void bake_engine_push_string(bake_engine *engine, const char *utf8, size_t length) {
  engine->engine.pushString(utf8 ? utf8 : "", utf8 ? length : 0);
}
void bake_engine_push_object(bake_engine *engine) { engine->engine.pushObject(); }
void bake_engine_set_key(bake_engine *engine, const char *utf8, size_t length) {
  engine->engine.setKey(utf8 ? utf8 : "", utf8 ? length : 0);
}
void bake_engine_end_object(bake_engine *engine) { engine->engine.endObject(); }
void bake_engine_push_array(bake_engine *engine, size_t count) { engine->engine.pushArray(count); }

char *bake_engine_invoke(bake_engine *engine, bake_function function) {
  std::string error = engine->engine.invoke(function);
  return error.empty() ? nullptr : dup(error);
}

// ---- values

bake_value_kind bake_value_get_kind(const bake_value *v) { return v ? static_cast<bake_value_kind>(v->kind) : BAKE_VALUE_UNDEFINED; }
bool bake_value_get_bool(const bake_value *v) { return v && v->boolean; }
double bake_value_get_number(const bake_value *v) { return v ? v->number : 0; }
const char *bake_value_get_string(const bake_value *v, size_t *length) {
  if (v && v->kind == BAKE_VALUE_ARRAY_BUFFER && v->bytes) {
    if (length) *length = v->bytesLength;
    return v->bytes;
  }
  if (length) *length = v ? v->string.size() : 0;
  return v ? v->string.c_str() : "";
}
size_t bake_value_count(const bake_value *v) { return v ? v->items.size() : 0; }
const bake_value *bake_value_item(const bake_value *v, size_t index) {
  return v && index < v->items.size() ? &v->items[index] : nullptr;
}
const char *bake_value_key(const bake_value *v, size_t index, size_t *length) {
  if (!v || index >= v->keys.size()) { if (length) *length = 0; return ""; }
  if (length) *length = v->keys[index].size();
  return v->keys[index].c_str();
}
bake_value *bake_value_new(bake_value_kind kind) { auto v = new bake_value; v->kind = kind; return v; }
bake_value *bake_value_new_bool(bool b) { auto v = bake_value_new(BAKE_VALUE_BOOL); v->boolean = b; return v; }
bake_value *bake_value_new_number(double n) { auto v = bake_value_new(BAKE_VALUE_NUMBER); v->number = n; return v; }
bake_value *bake_value_new_string(const char *utf8, size_t length) {
  auto v = bake_value_new(BAKE_VALUE_STRING);
  v->string.assign(utf8 ? utf8 : "", utf8 ? length : 0);
  return v;
}
void bake_value_append(bake_value *container, const char *key, size_t key_length, bake_value *item) {
  if (!container || !item) { delete item; return; }
  if (container->kind == BAKE_VALUE_OBJECT) container->keys.emplace_back(key ? key : "", key ? key_length : 0);
  container->items.push_back(std::move(*item));
  delete item;
}
void bake_value_free(bake_value *v) { delete v; }

// ---- native functions

namespace {
/// Calls `release(context)` when the last copy of the host function goes away.
struct Context {
  void *context;
  bake_release_context release;
  Context(void *context, bake_release_context release) : context(context), release(release) {}
  Context(const Context &) = delete;
  Context &operator=(const Context &) = delete;
  ~Context() { if (release) release(context); }
};
} // namespace

bool bake_engine_define_function(bake_engine *engine, const char *path, bake_native_function fn, void *context,
                                bake_release_context release) {
  auto ctx = std::make_shared<Context>(context, release);
  return engine->engine.defineFunction(path, [fn, ctx](const bake_value &args, bake_value &error) {
    bake_value *err = nullptr;
    bake_value *result = fn(ctx->context, &args, &err);
    if (err) { error = std::move(*err); delete err; }
    bake_value out;
    if (result) { out = std::move(*result); delete result; }
    return out;
  });
}

bool bake_engine_define_async_function(bake_engine *engine, const char *path, bake_native_async_function fn,
                                      void *context, bake_release_context release) {
  auto ctx = std::make_shared<Context>(context, release);
  return engine->engine.defineAsyncFunction(path, [fn, ctx](const bake_value &args, uint64_t promise) {
    fn(ctx->context, &args, promise);
  });
}

bool bake_engine_define_value(bake_engine *engine, const char *path, const bake_value *value) {
  return value && engine->engine.defineValue(path, *value);
}

bool bake_engine_settle(bake_engine *engine, uint64_t promise, bool ok, bake_value *value) {
  bake_value v;
  if (value) { v = std::move(*value); delete value; }
  return engine->engine.settle(promise, ok, v);
}

// ---- generated C++ glue

void *bake_engine_jsi(bake_engine *engine) { return engine ? engine->engine.jsiRuntime() : nullptr; }

bake_engine *bake_engine_from_jsi(void *jsi_runtime) {
  std::lock_guard<std::mutex> lock(enginesMutex());
  auto it = engines().find(jsi_runtime);
  return it == engines().end() ? nullptr : it->second;
}

void bake_engine_set_js_invoker(bake_engine *engine, const bake_js_invoker *invoker) {
  if (!engine) return;
  bake_js_invoker old = engine->invoker;
  engine->invoker = invoker && invoker->post ? *invoker : bake_js_invoker{};
  if (engine->invoker.retain) engine->invoker.retain(engine->invoker.ctx);
  if (old.release) old.release(old.ctx);
}

bool bake_engine_js_invoker(bake_engine *engine, bake_js_invoker *out) {
  if (!engine || !out || !engine->invoker.post) return false;
  *out = engine->invoker;
  if (out->retain) out->retain(out->ctx);
  return true;
}

bool bake_js_invoker_post(const bake_js_invoker *invoker, bake_engine_job job, void *ctx) {
  if (!job) return false;
  if (invoker && invoker->post && invoker->post(invoker->ctx, job, ctx)) return true;
  job(ctx, nullptr);
  return false;
}

struct bake_js_promise {
  bake_js_invoker invoker;  // retained
  uint64_t id;
};

namespace {
struct SettleJob {
  uint64_t id;
  bool ok;
  bake_value *value;
};

void settleJob(void *ctx, bake_engine *engine) {
  auto job = static_cast<SettleJob *>(ctx);
  if (engine) bake_engine_settle(engine, job->id, job->ok, job->value);  // consumes value
  else bake_value_free(job->value);
  delete job;
}

void settle(bake_js_promise *promise, bool ok, bake_value *value) {
  if (!promise) {
    bake_value_free(value);
    return;
  }
  bake_js_invoker_post(&promise->invoker, settleJob, new SettleJob{promise->id, ok, value});
  if (promise->invoker.release) promise->invoker.release(promise->invoker.ctx);
  delete promise;
}

bake_value *errorValue(const char *code, size_t codeLength, const char *message, size_t messageLength) {
  auto error = bake_value_new(BAKE_VALUE_OBJECT);
  bake_value_append(error, "message", 7, bake_value_new_string(message, message ? messageLength : 0));
  bake_value_append(error, "code", 4, bake_value_new_string(code, code ? codeLength : 0));
  return error;
}
} // namespace

bake_js_promise *bake_js_promise_new(bake_engine *engine, void *out_jsi_value) {
  if (!engine || !out_jsi_value || !engine->invoker.post) return nullptr;
  auto promise = new bake_js_promise{};
  if (!bake_engine_js_invoker(engine, &promise->invoker)) {
    delete promise;
    return nullptr;
  }
  promise->id = engine->engine.newPromise(out_jsi_value);
  return promise;
}

void bake_js_promise_resolve(bake_js_promise *promise, bake_value *value) { settle(promise, true, value); }

void bake_js_promise_reject(bake_js_promise *promise, const char *code, size_t code_length, const char *message,
                           size_t message_length) {
  if (promise) settle(promise, false, errorValue(code, code_length, message, message_length));
}

void bake_js_promise_free(bake_js_promise *promise) {
  static const char code[] = "E_DROPPED", message[] = "the call's promise was dropped without being settled";
  bake_js_promise_reject(promise, code, sizeof code - 1, message, sizeof message - 1);
}

void bake_result_free(bake_result *result) {
  std::free(result->value);
  std::free(result->error);
  result->value = nullptr;
  result->error = nullptr;
}

void bake_string_free(char *s) { std::free(s); }

} // extern "C"
