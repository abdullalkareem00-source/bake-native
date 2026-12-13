package com.bakenative.modules

import kotlin.reflect.KType

/** Build a decoder once per binding. JS numbers arrive through JNI as Double. */
@PublishedApi
internal class ModuleArgument<T>(type: KType) {
    private val decode = decoder(type)
    val parameter = BakeNativeMember.Parameter(null, "unknown", type.isMarkedNullable)

    @Suppress("UNCHECKED_CAST")
    fun read(args: List<Any?>, index: Int): T = BakeNativeGenerated.argument(args, index, decode) as T
}

private fun decoder(type: KType): (Any?) -> Any? {
    val read: (Any?) -> Any? = when (type.classifier) {
        String::class -> BakeNativeGenerated::string
        Boolean::class -> BakeNativeGenerated::boolean
        Double::class -> BakeNativeGenerated::double
        Float::class -> { value -> BakeNativeGenerated.double(value).toFloat() }
        Long::class -> BakeNativeGenerated::long
        Int::class -> { value ->
            val number = BakeNativeGenerated.long(value)
            if (number !in Int.MIN_VALUE..Int.MAX_VALUE) throw BakeNativeGenerated.mismatch("Int", value)
            number.toInt()
        }
        Any::class -> { value -> value ?: throw BakeNativeGenerated.mismatch("non-null value", null) }
        List::class -> {
            val item = type.arguments.single().type?.let(::decoder) ?: { value: Any? -> value }
            { value -> BakeNativeGenerated.list(value, "array", item) }
        }
        Map::class -> {
            require(type.arguments.first().type?.classifier == String::class) { "Module maps need String keys" }
            val item = type.arguments.last().type?.let(::decoder) ?: { value: Any? -> value }
            { value -> BakeNativeGenerated.map(value, "object", item) }
        }
        else -> throw IllegalArgumentException("Unsupported native module argument: $type")
    }
    if (!type.isMarkedNullable) return read
    return { value -> if (value == null) null else read(value) }
}
