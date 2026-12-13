// Smoke test for the generated-glue half of the Hermes bridge (BakeNativeViews.h,
// bakenative_hermes.h bake_engine_jsi / bake_js_invoker / bake_js_promise): installs the generated
// VideoViewJSI.h with a fake platform, runs views_smoke.js, and checks every command's settle,
// including one settled from another thread and one dropped unsettled.
//   bakenative_views_smoke.exe views_smoke.hbc
#include <chrono>
#include <cstdio>
#include <cstring>
#include <mutex>
#include <string>
#include <thread>
#include <vector>

#include "VideoViewJSI.h"

namespace {

int failures = 0;
void check(bool ok, const std::string &what) {
  std::printf("%s %s\n", ok ? "PASS" : "FAIL", what.c_str());
  if (!ok) failures++;
}

/// The JS thread's job queue (what a core's run loop is): post from any thread, drain on main.
struct Queue {
  std::mutex lock;
  std::vector<std::pair<bake_engine_job, void *>> jobs;
  bake_engine *engine = nullptr;
  int refs = 1;
};

bool post(void *ctx, bake_engine_job job, void *jobCtx) {
  auto q = static_cast<Queue *>(ctx);
  std::lock_guard<std::mutex> g(q->lock);
  q->jobs.emplace_back(job, jobCtx);
  return true;
}
void retain(void *ctx) { std::lock_guard<std::mutex> g(static_cast<Queue *>(ctx)->lock); static_cast<Queue *>(ctx)->refs++; }
void release(void *ctx) { std::lock_guard<std::mutex> g(static_cast<Queue *>(ctx)->lock); static_cast<Queue *>(ctx)->refs--; }

size_t drain(Queue &q) {
  std::vector<std::pair<bake_engine_job, void *>> jobs;
  {
    std::lock_guard<std::mutex> g(q.lock);
    jobs.swap(q.jobs);
  }
  for (auto &[job, ctx] : jobs) job(ctx, q.engine);
  return jobs.size();
}

/// A fake platform: what Swift / Kotlin / Rust entry points do after their one hop to main.
struct Fake : bake::views::video::Commands {
  std::vector<std::thread> threads;
  double seeked = -1;
  void play(int64_t node, bake::views::Promise promise) override {
    // Settled from another thread, as a player callback would.
    threads.emplace_back([promise] { promise.resolve(); });
  }
  void pause(int64_t node, bake::views::Promise promise) override { promise.reject("E_DETACHED", "Video.pause: the view was removed"); }
  void seek(int64_t node, double seconds, bake::views::Promise promise) override {
    if (node == 8) return;  // dropped unsettled: E_DROPPED
    seeked = seconds;
    promise.resolve(seconds);
  }
};

}  // namespace

int main(int argc, char **argv) {
  if (argc < 2) {
    std::fprintf(stderr, "usage: bakenative_views_smoke views_smoke.hbc\n");
    return 2;
  }
  bake_engine *engine = bake_engine_create(0);
  auto rt = static_cast<facebook::jsi::Runtime *>(bake_engine_jsi(engine));
  check(rt != nullptr && bake_engine_from_jsi(rt) == engine, "bake_engine_jsi / bake_engine_from_jsi round trip");

  Queue queue;
  queue.engine = engine;
  bake_js_invoker invoker{&queue, post, retain, release};
  bake_engine_set_js_invoker(engine, &invoker);
  check(queue.refs == 2, "the engine retains its invoker");

  auto fake = std::make_shared<Fake>();
  bake::views::video::install(*rt, fake);

  bake_result r = bake_engine_load_bytecode(engine, argv[1]);
  check(r.ok, std::string("load: ") + (r.error ? r.error : ""));
  bake_result_free(&r);

  for (auto &t : fake->threads) t.join();
  auto deadline = std::chrono::steady_clock::now() + std::chrono::seconds(5);
  bool done = false;
  std::string all;
  while (drain(queue) || std::chrono::steady_clock::now() < deadline) {
    char *seen = bake_engine_take_messages_json(engine);
    all += seen;
    bake_string_free(seen);
    if (all.find("dropped") != std::string::npos && all.find("play") != std::string::npos) {
      std::printf("%s\n", all.c_str());
      auto has = [&](const char *s) { return all.find(s) != std::string::npos; };
      check(has("[\"ok\",\"play undefined\"]"), "play resolves from another thread");
      check(has("[\"ok\",\"seek 2.5\"]") && fake->seeked == 2.5, "seek converts its number argument");
      check(has("seek-bad E_INVALID Video.seek: seconds must be number"), "a wrong argument type rejects E_INVALID");
      check(has("no-node E_INVALID Video.pause: expected (node)"), "a missing node rejects E_INVALID");
      check(has("pause E_DETACHED"), "a platform rejection keeps its code");
      check(has("dropped E_DROPPED"), "an unsettled promise rejects E_DROPPED");
      done = true;
      break;
    }
    std::this_thread::sleep_for(std::chrono::milliseconds(1));
  }
  check(done, "every command settled");
  bake_engine_destroy(engine);
  check(queue.refs == 1, "destroying the engine releases its invoker");
  std::printf(failures ? "views smoke: %d FAILED\n" : "views smoke: all passed\n", failures);
  return failures ? 1 : 0;
}
