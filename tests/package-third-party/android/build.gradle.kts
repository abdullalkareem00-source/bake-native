// AGP 9.2.1 by its artifact (no plugin marker needed): the newest AGP whose lint jars (annotation
// extraction) are in the offline cache. The AAR layout the check reads is the same in AGP 8 and 9.
buildscript {
    repositories {
        google()
        mavenCentral()
    }
    dependencies { classpath("com.android.tools.build:gradle:9.2.1") }
}
