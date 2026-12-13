cmake_minimum_required(VERSION 3.21)
project(BakeNativeHermesAndroid LANGUAGES C CXX)

set(imports "${CMAKE_CURRENT_BINARY_DIR}/ImportHostCompiler.cmake")
configure_file(ImportHostCompiler.cmake.in "${imports}" @ONLY)
set(IMPORT_HOST_COMPILERS "${imports}")

add_subdirectory("${HERMES_SOURCE}" hermes EXCLUDE_FROM_ALL)

# The bridge, Hermes and the native-view / module glue (kolibri, built per app by Gradle) exchange
# C++ objects and exceptions (jsi::Value, jsi::JSError). Each of them links the NDK's shared C++
# runtime (ANDROID_STL=c++_shared, which kolibri's Prefab package requires): the process has one
# libc++_shared.so and no library carries a copy of its own.
target_link_libraries(hermesvm PRIVATE log)

set(bridge "${CMAKE_CURRENT_SOURCE_DIR}/../../../native/hermes")

# android.sh --static: the bridge as a static archive, merged with hermesvm_a, jsi and
# boost_context into android/<abi>/static/libbakehermes.a. Everything is built with the static C++
# runtime (ANDROID_STL=c++_static) and hidden visibility: the single libbakenative.so links them with
# the Rust core and exports only JNI_OnLoad (tools/build-android-aar).
if(BAKE_HERMES_STATIC)
  add_library(bakehermes_a STATIC
    "${bridge}/HermesBridge/HermesBridge.cpp"
    "${bridge}/BakeNativeHermes/bakenative_hermes.cpp")
  target_compile_features(bakehermes_a PRIVATE cxx_std_17)
  # bake_intl_install forwards to the VM's Intl backend (tools/build-hermes/intl).
  target_compile_definitions(bakehermes_a PRIVATE BAKE_HERMES_INTL_PROVIDER)
  target_include_directories(bakehermes_a PRIVATE
    "${bridge}/HermesBridge/include"
    "${bridge}/BakeNativeHermes/include"
    $<TARGET_PROPERTY:hermesvm_a,INTERFACE_INCLUDE_DIRECTORIES>)
  return()
endif()

add_library(bakehermes SHARED
  "${bridge}/HermesBridge/HermesBridge.cpp"
  "${bridge}/BakeNativeHermes/bakenative_hermes.cpp")
target_compile_features(bakehermes PRIVATE cxx_std_17)
target_compile_definitions(bakehermes PRIVATE BAKE_HERMES_INTL_PROVIDER)
target_include_directories(bakehermes PRIVATE
  "${bridge}/HermesBridge/include"
  "${bridge}/BakeNativeHermes/include")
target_link_options(bakehermes PRIVATE "LINKER:--no-undefined")
target_link_libraries(bakehermes PRIVATE hermesvm)

add_executable(bakehermes_smoke EXCLUDE_FROM_ALL smoke.c)
target_include_directories(bakehermes_smoke PRIVATE "${bridge}/BakeNativeHermes/include")
target_link_libraries(bakehermes_smoke PRIVATE bakehermes)

add_executable(bakehermes_bench EXCLUDE_FROM_ALL bench.c)
target_include_directories(bakehermes_bench PRIVATE "${bridge}/BakeNativeHermes/include")
target_link_libraries(bakehermes_bench PRIVATE dl)
