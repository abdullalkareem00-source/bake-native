package com.bakenative

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Color
import android.os.Handler
import android.os.Looper
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import org.json.JSONObject

/**
 * Built-in native WebView custom view (`customTypeId = 202`) with bidirectional
 * `window.ReactNativeWebView.postMessage(data)` <-> `onCustomEvent("message", ...)` bridge.
 *
 * Payload JSON:
 * `{ "html": "...", "baseUrl": "...", "uri": "...", "backgroundColor": "#191919",
 *    "javaScriptEnabled": true, "injectedJavaScript": "...", "evalJs": "...", "evalId": 1 }`
 */
internal class BakeWebView(context: Context) : FrameLayout(context), BakeNativeCustomView {
    companion object {
        internal const val CUSTOM_TYPE_ID = 202
    }

    private val mainHandler = Handler(Looper.getMainLooper())
    private var eventEmitter: ((event: String, payloadJson: String?) -> Unit)? = null

    private var webView: WebView? = null
    private var lastHtml: String? = null
    private var lastBaseUrl: String? = null
    private var lastUri: String? = null
    private var lastEvalId: Int = -1
    private var injectedJavaScript: String? = null
    private var injectedJavaScriptBeforeContentLoaded: String? = null
    private var jsEnabled: Boolean = true
    private var destroyed: Boolean = false

    private inner class Bridge {
        @JavascriptInterface
        fun postMessage(data: String?) {
            val json = JSONObject().put("data", data ?: "").toString()
            mainHandler.post { eventEmitter?.invoke("message", json) }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun ensureWebView(): WebView {
        webView?.let { return it }
        val wv = WebView(context).apply {
            layoutParams = LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
            setBackgroundColor(Color.TRANSPARENT)
            settings.javaScriptEnabled = jsEnabled
            settings.domStorageEnabled = true
            addJavascriptInterface(Bridge(), "ReactNativeWebView")
            webChromeClient = WebChromeClient()
            webViewClient = object : WebViewClient() {
                override fun onPageFinished(view: WebView?, url: String?) {
                    val script = injectedJavaScript
                    if (!script.isNullOrEmpty() && view != null) {
                        view.evaluateJavascript(script, null)
                    }
                    val json = JSONObject().put("url", url ?: "").toString()
                    eventEmitter?.invoke("load", json)
                }

                override fun onReceivedError(
                    view: WebView?,
                    request: WebResourceRequest?,
                    error: WebResourceError?,
                ) {
                    if (request?.isForMainFrame == false) return
                    val json = JSONObject()
                        .put("code", error?.errorCode ?: -1)
                        .put("description", error?.description?.toString() ?: "WebView load error")
                        .toString()
                    eventEmitter?.invoke("error", json)
                }
            }
        }
        webView = wv
        addView(wv)
        return wv
    }

    override fun setCustomEventEmitter(emitter: ((event: String, payloadJson: String?) -> Unit)?) {
        eventEmitter = emitter
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun applyCustomPayload(payload: String) {
        if (destroyed || payload.isEmpty()) return
        val json = try {
            JSONObject(payload)
        } catch (_: Throwable) {
            return
        }

        val wv = ensureWebView()

        if (json.has("javaScriptEnabled")) {
            jsEnabled = json.optBoolean("javaScriptEnabled", true)
            wv.settings.javaScriptEnabled = jsEnabled
        }

        val bg = json.optString("backgroundColor", "")
        if (bg.isNotEmpty()) {
            try {
                val parsed = Color.parseColor(bg)
                setBackgroundColor(parsed)
                wv.setBackgroundColor(parsed)
            } catch (_: Throwable) {}
        }

        injectedJavaScript = if (json.has("injectedJavaScript") && !json.isNull("injectedJavaScript")) {
            json.optString("injectedJavaScript", "")
        } else {
            null
        }
        val beforeLoad = if (json.has("injectedJavaScriptBeforeContentLoaded") && !json.isNull("injectedJavaScriptBeforeContentLoaded")) {
            json.optString("injectedJavaScriptBeforeContentLoaded", "")
        } else {
            null
        }
        val beforeLoadChanged = beforeLoad != injectedJavaScriptBeforeContentLoaded
        injectedJavaScriptBeforeContentLoaded = beforeLoad

        val html = if (json.has("html") && !json.isNull("html")) json.optString("html", "") else null
        val baseUrl = if (json.has("baseUrl") && !json.isNull("baseUrl")) json.optString("baseUrl", "") else null
        val uri = if (json.has("uri") && !json.isNull("uri")) json.optString("uri", "") else null

        if (html != null) {
            if (html != lastHtml || baseUrl != lastBaseUrl || beforeLoadChanged) {
                lastHtml = html
                lastBaseUrl = baseUrl
                lastUri = null
                val finalHtml = if (!beforeLoad.isNullOrEmpty()) {
                    val snippet = "<script>$beforeLoad</script>"
                    val headIdx = html.indexOf("<head>", ignoreCase = true)
                    if (headIdx >= 0) html.substring(0, headIdx + 6) + snippet + html.substring(headIdx + 6)
                    else snippet + html
                } else {
                    html
                }
                wv.loadDataWithBaseURL(baseUrl ?: "https://localhost/", finalHtml, "text/html", "utf-8", null)
            }
        } else if (!uri.isNullOrEmpty() && uri != lastUri) {
            lastUri = uri
            lastHtml = null
            lastBaseUrl = null
            wv.loadUrl(uri)
        }

        val evalJs = if (json.has("evalJs") && !json.isNull("evalJs")) json.optString("evalJs", "") else null
        val evalId = json.optInt("evalId", -1)
        if (!evalJs.isNullOrEmpty() && evalId != lastEvalId) {
            lastEvalId = evalId
            wv.evaluateJavascript(evalJs, null)
        }
    }

    internal fun simulatePostMessage(data: String) {
        val json = JSONObject().put("data", data).toString()
        eventEmitter?.invoke("message", json)
    }

    internal fun loadedHtml(): String? = lastHtml
    internal fun loadedUri(): String? = lastUri

    override fun onDetachedFromWindow() {
        destroyed = true
        webView?.let { wv ->
            try {
                wv.removeJavascriptInterface("ReactNativeWebView")
                wv.stopLoading()
                removeView(wv)
                wv.destroy()
            } catch (_: Throwable) {}
        }
        webView = null
        super.onDetachedFromWindow()
    }
}
