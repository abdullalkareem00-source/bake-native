#include "bakenative_hermes.h"

#include <stdio.h>
#include <string.h>

int main(int argc, char **argv) {
  if (argc != 2) {
    fprintf(stderr, "usage: %s SMOKE.hbc\n", argv[0]);
    return 1;
  }

  bake_engine *engine = bake_engine_create(0);
  bake_result load = bake_engine_load_bytecode(engine, argv[1]);
  bake_result answer = bake_engine_call(engine, "answer", "[40]", 1);
  bake_result failure = bake_engine_call(engine, "fail", "[]", 1);
  bool passed = load.ok && answer.ok && strcmp(answer.value, "42") == 0 &&
      !failure.ok && strstr(failure.error, "bridge exception") != NULL;
  if (passed) {
    printf("HBC v%u: answer(40) = %s, JS exception caught\n",
           bake_bytecode_version(), answer.value);
  } else {
    fprintf(stderr, "load: %s, answer: %s (%s), fail: %s\n",
            load.error, answer.value, answer.error, failure.error);
  }

  bake_result_free(&failure);
  bake_result_free(&answer);
  bake_result_free(&load);
  bake_engine_destroy(engine);
  return passed ? 0 : 1;
}
