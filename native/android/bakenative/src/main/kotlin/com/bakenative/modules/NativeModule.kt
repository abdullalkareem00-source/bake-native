package com.bakenative.modules

import kotlin.reflect.typeOf

/** A host-owned module. Its definition is evaluated once, at first registration. */
abstract class NativeModule : BakeNativeModule() {
    private val module by lazy { definition() }

    abstract fun definition(): ModuleDefinition
    final override val name: String get() = module.name
    final override fun members(): List<BakeNativeMember> = module.members
}

private val moduleName = Regex("[A-Z][A-Za-z0-9_]*")
private val memberName = Regex("[A-Za-z_][A-Za-z0-9_]*")
private val eventName = Regex("^on[A-Z]")

class ModuleDefinition(build: Builder.() -> Unit) {
    internal val name: String
    internal val members: List<BakeNativeMember>

    init {
        val builder = Builder().apply(build)
        name = requireNotNull(builder.name) { "A native module needs a Name" }
        members = builder.members.values.toList()
    }

    class Builder internal constructor() {
        internal var name: String? = null
        internal val members = mutableMapOf<String, BakeNativeMember>()

        fun Name(name: String) {
            require(this.name == null && moduleName.matches(name)) { "Invalid or repeated module name: $name" }
            this.name = name
        }

        @PublishedApi
        internal fun add(member: BakeNativeMember) {
            val key = member.name
            require(name != null) { "Declare Name before functions" }
            require(memberName.matches(key) && key != "then" && key != "toJSON" && !eventName.containsMatchIn(key)) {
                "Invalid or reserved function name: $key"
            }
            require(key !in members) { "Duplicate function: $key" }
            members[key] = member
        }

        fun Function(name: String, body: () -> Any?) =
            add(BakeNativeGenerated.function(name, emptyList(), "unknown") { body() })

        inline fun <reified A> Function(name: String, crossinline body: (A) -> Any?) {
            val a = ModuleArgument<A>(typeOf<A>())
            add(BakeNativeGenerated.function(name, listOf(a.parameter), "unknown") { body(a.read(it, 0)) })
        }

        inline fun <reified A, reified B> Function(name: String, crossinline body: (A, B) -> Any?) {
            val a = ModuleArgument<A>(typeOf<A>())
            val b = ModuleArgument<B>(typeOf<B>())
            add(BakeNativeGenerated.function(name, listOf(a.parameter, b.parameter), "unknown") { body(a.read(it, 0), b.read(it, 1)) })
        }

        fun AsyncFunction(name: String, body: suspend () -> Any?) =
            add(BakeNativeGenerated.asyncFunction(name, emptyList(), "unknown") { body() })

        inline fun <reified A> AsyncFunction(name: String, crossinline body: suspend (A) -> Any?) {
            val a = ModuleArgument<A>(typeOf<A>())
            add(BakeNativeGenerated.asyncFunction(name, listOf(a.parameter), "unknown") { body(a.read(it, 0)) })
        }

        inline fun <reified A, reified B> AsyncFunction(name: String, crossinline body: suspend (A, B) -> Any?) {
            val a = ModuleArgument<A>(typeOf<A>())
            val b = ModuleArgument<B>(typeOf<B>())
            add(BakeNativeGenerated.asyncFunction(name, listOf(a.parameter, b.parameter), "unknown") { body(a.read(it, 0), b.read(it, 1)) })
        }
    }
}
