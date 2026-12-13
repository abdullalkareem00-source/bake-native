// A package's own JNI library; it calls the vendor C library.
#include <jni.h>
int vendorc_add(int a, int b);
JNIEXPORT jint JNICALL JNI_OnLoad(JavaVM *vm, void *reserved) {
  (void)vm; (void)reserved;
  return vendorc_add(JNI_VERSION_1_6, 0);
}
