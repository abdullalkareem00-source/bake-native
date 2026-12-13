// Smoke test for bakenative_hermes.dll, in plain C: loads a .hbc baked by hermesc, calls into it,
// and reads values back through the C ABI (bakenative_hermes.h) only.
//   bakenative_hermes_smoke.exe smoke.hbc
#include <stdio.h>
#include <string.h>

#include "bakenative_hermes.h"

static int failures = 0;

static void check(int ok, const char *what) {
  printf("%s %s\n", ok ? "PASS" : "FAIL", what);
  if (!ok) failures++;
}

// native.host.square(x) -> x * x
static bake_value *square(void *context, const bake_value *args, bake_value **error) {
  (void)context;
  const bake_value *x = bake_value_item(args, 0);
  if (bake_value_get_kind(x) != BAKE_VALUE_NUMBER) {
    *error = bake_value_new_string("square: expected a number", strlen("square: expected a number"));
    return NULL;
  }
  double n = bake_value_get_number(x);
  return bake_value_new_number(n * n);
}

// native.host.fail(message) throws an Error with code "E_SMOKE".
static bake_value *fail(void *context, const bake_value *args, bake_value **error) {
  (void)context;
  size_t len = 0;
  const char *message = bake_value_get_string(bake_value_item(args, 0), &len);
  bake_value *err = bake_value_new(BAKE_VALUE_OBJECT);
  bake_value_append(err, "message", 7, bake_value_new_string(message, len));
  bake_value_append(err, "code", 4, bake_value_new_string("E_SMOKE", 7));
  *error = err;
  return NULL;
}

static void count_line(void *context, const char *utf8, size_t length) {
  (void)utf8;
  (void)length;
  ++*(int *)context;
}

static void push_string(bake_engine *engine, const char *s) { bake_engine_push_string(engine, s, strlen(s)); }
static void set_key(bake_engine *engine, const char *key) { bake_engine_set_key(engine, key, strlen(key)); }

static void print_result(const char *label, const bake_result *r) {
  printf("  %s -> ok=%d value=%s%s%s\n", label, r->ok, r->value, r->ok ? "" : " error=", r->ok ? "" : r->error);
}

int main(int argc, char **argv) {
  if (argc < 2) {
    fprintf(stderr, "usage: %s <file.hbc>\n", argv[0]);
    return 2;
  }
  printf("VM bytecode version: %u\n", bake_bytecode_version());

  bake_engine *engine = bake_engine_create(0);
  check(engine != NULL, "bake_engine_create");

  bake_value *platform = bake_value_new_string("windows", 7);
  check(bake_engine_define_value(engine, "host.platform", platform), "define native.host.platform");
  bake_value_free(platform);
  check(bake_engine_define_function(engine, "host.square", square, NULL, NULL), "define native.host.square");
  check(bake_engine_define_function(engine, "host.fail", fail, NULL, NULL), "define native.host.fail");

  bake_result r = bake_engine_load_bytecode(engine, argv[1]);
  print_result("load", &r);
  check(r.ok && strcmp(r.value, "loaded") == 0, "load .hbc, global code returns \"loaded\"");
  bake_result_free(&r);

  char *logs = bake_engine_take_logs_json(engine);
  printf("  logs -> %s\n", logs);
  check(strcmp(logs, "[\"hello from Hermes on windows\"]") == 0, "console.log captured");
  bake_string_free(logs);

  char *messages = bake_engine_take_messages_json(engine);
  printf("  messages -> %s\n", messages);
  check(strstr(messages, "\"ready\"") != NULL, "__host.post captured");
  bake_string_free(messages);

  r = bake_engine_call(engine, "add", "[40, 2]", 1);
  print_result("add(40, 2)", &r);
  check(r.ok && strcmp(r.value, "42") == 0, "add(40, 2) == 42");
  bake_result_free(&r);

  r = bake_engine_call(engine, "summary", "[4]", 1000);
  print_result("summary(4) x1000", &r);
  check(r.ok && strstr(r.value, "\"squares\":[1,4,9,16]") && strstr(r.value, "\"total\":30"),
        "summary(4) uses native.host.square");
  printf("  timing: first %.0f ns, warm %.0f ns over %d calls\n", r.first_ns, r.warm_ns, r.iterations - 1);
  bake_result_free(&r);

  r = bake_engine_call(engine, "fails", "[]", 1);
  print_result("fails()", &r);
  check(!r.ok && strstr(r.error, "boom") != NULL, "native error becomes a JS exception (C++ throw across DLLs)");
  bake_result_free(&r);

  // Typed entry: receive(12, {type, x, list: [1, true, null], __proto__: 1}), no JSON.
  logs = bake_engine_take_logs_json(engine);
  bake_string_free(logs);
  check(bake_engine_function(engine, "noSuchFunction") == 0, "bake_engine_function: missing global is 0");
  bake_function receive = bake_engine_function(engine, "receive");
  check(receive != 0, "bake_engine_function(receive)");
  bake_engine_push_number(engine, 12);
  bake_engine_push_object(engine);
  push_string(engine, "click");
  set_key(engine, "type");
  bake_engine_push_number(engine, 10.5);
  set_key(engine, "x");
  bake_engine_push_number(engine, 1);
  bake_engine_push_bool(engine, true);
  bake_engine_push_null(engine);
  bake_engine_push_array(engine, 3);
  set_key(engine, "list");
  bake_engine_push_number(engine, 1);
  set_key(engine, "__proto__");
  bake_engine_end_object(engine);
  char *error = bake_engine_invoke(engine, receive);
  check(error == NULL, "bake_engine_invoke(receive)");
  bake_string_free(error);
  int lines = 0;
  check(bake_engine_take_logs(engine, count_line, &lines) == 1 && lines == 1, "bake_engine_take_logs: one line");
  check(bake_engine_take_logs(engine, count_line, &lines) == 0, "bake_engine_take_logs: drained");
  r = bake_engine_call(engine, "lastSeen", "[]", 1);
  print_result("lastSeen()", &r);
  check(r.ok && strstr(r.value, "\"listener\":12") && strstr(r.value, "\"type\":\"click\",\"x\":10.5,\"list\":[1,true,null]") &&
            strstr(r.value, "\"plainPrototype\":true") && strstr(r.value, "\"ownProto\":true"),
        "typed arguments arrive as JS values (key order kept, __proto__ an own key)");
  bake_result_free(&r);
  bake_function throws = bake_engine_function(engine, "throwsTyped");
  bake_engine_push_number(engine, 1);
  error = bake_engine_invoke(engine, throws);
  check(error != NULL && strstr(error, "typed boom") != NULL, "bake_engine_invoke reports a JS exception");
  bake_string_free(error);
  bake_engine_push_object(engine);
  error = bake_engine_invoke(engine, receive);
  check(error != NULL && strstr(error, "not closed") != NULL, "bake_engine_invoke rejects an unclosed object");
  bake_string_free(error);
  bake_engine_set_key(engine, "x", 1);
  error = bake_engine_invoke(engine, receive);
  check(error != NULL && strstr(error, "arguments:") != NULL, "a failed push is reported by the next invoke");
  bake_string_free(error);
  error = bake_engine_invoke(engine, 9999);
  check(error != NULL && strstr(error, "unknown function") != NULL, "unknown handle");
  bake_string_free(error);

  r = bake_engine_load_bytecode(engine, argv[0]);
  check(!r.ok && strstr(r.error, "not Hermes bytecode") != NULL, "non-HBC file rejected");
  bake_result_free(&r);

  bake_engine_destroy(engine);
  printf(failures ? "SMOKE FAILED (%d)\n" : "SMOKE OK\n", failures);
  return failures ? 1 : 0;
}
