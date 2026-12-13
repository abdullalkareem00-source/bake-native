package com.bakenative

import android.os.Handler
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import okio.ByteString
import okio.ByteString.Companion.toByteString

internal class BakeWebSockets(
    private val main: Handler,
    private val dispatch: (String, Any?) -> Unit,
) {
    private companion object {
        val client by lazy { OkHttpClient.Builder().followRedirects(false).build() }
    }

    // Only the root's main thread touches this map, including after a reload.
    private val sockets = mutableMapOf<Int, WebSocket>()

    fun invoke(method: String, args: List<Any?>): Array<Any?> {
        val id = (args.firstOrNull() as? Number)?.toInt() ?: return arrayOf(-1, "Missing socket id")
        val socket = sockets[id]
        val result = when (method) {
            "open" -> {
                val protocols = args[2] as List<*>
                val request = Request.Builder().url(args[1] as String)
                if (protocols.isNotEmpty()) request.header("Sec-WebSocket-Protocol", protocols.joinToString(", "))
                sockets[id] = client.newWebSocket(request.build(), Listener(id, protocols))
                true
            }
            "send" -> {
                val data = args[1]
                val ok = if (data is ByteArray) socket?.send(data.toByteString()) else socket?.send(data as String)
                if (ok == true) {
                    val size = if (data is ByteArray) data.size else (data as String).toByteArray().size
                    main.post { if (sockets[id] === socket) emit(id, "sent", size) }
                }
                ok == true
            }
            "close" -> socket?.close((args[1] as Number).toInt(), args[2] as String) == true
            "cancel" -> { sockets.remove(id)?.cancel(); true }
            else -> return arrayOf(-1, "Unknown WebSocket method")
        }
        return arrayOf(1, result)
    }

    fun cancelAll() {
        sockets.values.forEach { it.cancel() }
        sockets.clear()
    }

    private fun emit(id: Int, type: String, data: Any? = null, code: Int? = null, reason: String? = null) {
        dispatch("WebSocket", mapOf("id" to id, "type" to type, "data" to data, "code" to code, "reason" to reason))
    }

    private inner class Listener(val id: Int, val protocols: List<*>) : WebSocketListener() {
        private fun post(socket: WebSocket, type: String, data: Any? = null, code: Int? = null, reason: String? = null) {
            main.post {
                if (sockets[id] !== socket) return@post
                if (type == "close" || type == "error") sockets.remove(id)
                emit(id, type, data, code, reason)
            }
        }

        override fun onOpen(webSocket: WebSocket, response: Response) {
            val selected = response.headers("Sec-WebSocket-Protocol")
            val valid = if (protocols.isEmpty()) selected.isEmpty() else selected.size == 1 && selected.first() in protocols
            if (!valid) {
                webSocket.cancel()
                post(webSocket, "error")
            } else post(webSocket, "open", selected.firstOrNull().orEmpty())
        }

        override fun onMessage(webSocket: WebSocket, text: String) = post(webSocket, "message", text)
        override fun onMessage(webSocket: WebSocket, bytes: ByteString) = post(webSocket, "message", bytes.toByteArray())
        override fun onClosing(webSocket: WebSocket, code: Int, reason: String) {
            webSocket.close(if (code == 1005) 1000 else code, reason)
        }
        override fun onClosed(webSocket: WebSocket, code: Int, reason: String) = post(webSocket, "close", code = code, reason = reason)
        override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) = post(webSocket, "error")
    }
}
