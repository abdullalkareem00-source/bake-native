#include "bakenative_hermes.h"

#include <dlfcn.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

static double now_ms(void) {
  struct timespec ts;
  clock_gettime(CLOCK_MONOTONIC, &ts);
  return ts.tv_sec * 1000.0 + ts.tv_nsec / 1000000.0;
}

static void *checked_dl(void *address) {
  if (!address) {
    fprintf(stderr, "%s\n", dlerror());
    exit(1);
  }
  return address;
}

int main(int argc, char **argv) {
  if (argc != 2) {
    fprintf(stderr, "usage: %s APP.hbc\n", argv[0]);
    return 1;
  }

  double start = now_ms();
  void *vm = checked_dl(dlopen("./libhermesvm.so", RTLD_NOW | RTLD_LOCAL));
  void *bridge = checked_dl(dlopen("./libbakehermes.so", RTLD_NOW | RTLD_LOCAL));
  double dlopen_ms = now_ms() - start;

  bake_engine *(*create)(uint32_t) = checked_dl(dlsym(bridge, "bake_engine_create"));
  void (*destroy)(bake_engine *) = checked_dl(dlsym(bridge, "bake_engine_destroy"));
  bake_result (*load)(bake_engine *, const char *) =
      checked_dl(dlsym(bridge, "bake_engine_load_bytecode"));
  char *(*take_messages)(bake_engine *) =
      checked_dl(dlsym(bridge, "bake_engine_take_messages_json"));
  void (*free_result)(bake_result *) = checked_dl(dlsym(bridge, "bake_result_free"));
  void (*free_string)(char *) = checked_dl(dlsym(bridge, "bake_string_free"));

  bake_engine *engine = create(0);
  start = now_ms();
  bake_result result = load(engine, argv[1]);
  double load_ms = now_ms() - start;

  char *messages = take_messages(engine);
  bool passed = result.ok && strstr(messages, "[\"batch\",") != NULL;
  if (passed) {
    printf("%.6f %.6f\n", dlopen_ms, load_ms);
  } else {
    fprintf(stderr, "App did not emit an initial batch. Hermes error: %s\n", result.error);
  }

  free_string(messages);
  free_result(&result);
  destroy(engine);
  dlclose(bridge);
  dlclose(vm);
  return passed ? 0 : 1;
}
