package com.bakenative

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.ImageFormat
import android.graphics.Matrix
import android.graphics.SurfaceTexture
import android.hardware.camera2.CameraCaptureSession
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraDevice
import android.hardware.camera2.CameraManager
import android.hardware.camera2.CaptureRequest
import android.media.ImageReader
import android.os.Handler
import android.os.HandlerThread
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import android.util.Size
import android.view.Surface
import android.view.TextureView
import android.view.ViewGroup
import android.view.ViewTreeObserver
import android.widget.FrameLayout
import com.google.zxing.BinaryBitmap
import com.google.zxing.DecodeHintType
import com.google.zxing.PlanarYUVLuminanceSource
import com.google.zxing.common.GlobalHistogramBinarizer
import com.google.zxing.common.HybridBinarizer
import com.google.zxing.multi.qrcode.QRCodeMultiReader
import com.google.zxing.qrcode.QRCodeReader
import org.json.JSONObject
import java.util.EnumMap
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Built-in native camera preview + QR/barcode scanner custom view (`customTypeId = 201`).
 *
 * Payload JSON:
 * `{ "active": true, "facing": "back" | "front", "barcodeTypes": ["qr"], "requestPermission": false }`
 *
 * Emitted custom events via [BakeNativeCustomView.setCustomEventEmitter]:
 * - `"permission"` -> `{"granted": Boolean, "status": "granted"|"denied"|"undetermined", "canAskAgain": Boolean}`
 * - `"barcodeScanned"` -> `{"type": "qr", "data": String}`
 * - `"ready"` -> `{"facing": "back"|"front"}`
 * - `"error"` -> `{"message": String}`
 */
internal class BakeCameraView(context: Context) : FrameLayout(context), BakeNativeCustomView {
    companion object {
        private const val TAG = "BakeCameraView"
        internal const val CUSTOM_TYPE_ID = 201
        private const val CAMERA_PERMISSION_REQUEST_CODE = 0xBA21
        private const val SCAN_INTERVAL_MS = 220L
        private const val DUPLICATE_COOLDOWN_MS = 1500L

        private val qrHints: Map<DecodeHintType, Any> = EnumMap<DecodeHintType, Any>(DecodeHintType::class.java).apply {
            put(DecodeHintType.TRY_HARDER, true)
            put(DecodeHintType.CHARACTER_SET, "UTF-8")
        }

        internal fun decodeQrLuminance(
            yBytes: ByteArray,
            width: Int,
            height: Int,
            reader: QRCodeReader = QRCodeReader(),
            multiReader: QRCodeMultiReader = QRCodeMultiReader(),
        ): String? {
            if (width <= 0 || height <= 0 || yBytes.size < width * height) return null
            val source = PlanarYUVLuminanceSource(yBytes, width, height, 0, 0, width, height, false)
            val candidates = arrayOf(source, source.invert())
            for (lum in candidates) {
                val bitmaps = arrayOf(
                    BinaryBitmap(HybridBinarizer(lum)),
                    BinaryBitmap(GlobalHistogramBinarizer(lum)),
                )
                for (bitmap in bitmaps) {
                    try {
                        val res = reader.decode(bitmap, qrHints)
                        if (!res?.text.isNullOrEmpty()) return res.text
                    } catch (_: Throwable) {
                        // Fall through to multi-finder reader.
                    } finally {
                        reader.reset()
                    }
                    try {
                        val results = multiReader.decodeMultiple(bitmap, qrHints)
                        val first = results?.firstOrNull { !it.text.isNullOrEmpty() }
                        if (first != null) return first.text
                    } catch (_: Throwable) {
                        // Try next binarizer or inverted polarity.
                    } finally {
                        multiReader.reset()
                    }
                }
            }
            return null
        }
    }

    private val mainHandler = Handler(Looper.getMainLooper())
    private var eventEmitter: ((event: String, payloadJson: String?) -> Unit)? = null

    private var active: Boolean = true
    private var facing: String = "back"
    private var hasAskedPermission: Boolean = false
    private var lastReportedPermission: String? = null
    private var lastPayload: String? = null

    private var textureView: TextureView? = null
    private var previewSurface: Surface? = null
    private var cameraDevice: CameraDevice? = null
    private var captureSession: CameraCaptureSession? = null
    private var previewSize: Size? = null
    private var analysisSize: Size? = null
    private var imageReader: ImageReader? = null
    private var cameraThread: HandlerThread? = null
    private var cameraHandler: Handler? = null
    private var scanThread: HandlerThread? = null
    private var scanHandler: Handler? = null
    private var openingCamera: Boolean = false
    private var barcodeEnabled: Boolean = true
    private val decodingInFlight = AtomicBoolean(false)
    private var previewFrameCount: Int = 0
    private var lastScanAtMs: Long = 0L
    private var lastEmittedData: String? = null
    private var lastEmittedAtMs: Long = 0L
    private val qrReader = QRCodeReader()
    private val qrMultiReader = QRCodeMultiReader()

    private val focusListener = ViewTreeObserver.OnWindowFocusChangeListener { hasFocus ->
        if (hasFocus) {
            emitPermissionState(force = false)
            if (active && isCameraPermissionGranted()) {
                startCameraIfReady()
            }
        }
    }

    init {
        setBackgroundColor(Color.BLACK)
    }

    override fun setCustomEventEmitter(emitter: ((event: String, payloadJson: String?) -> Unit)?) {
        eventEmitter = emitter
        if (emitter != null) {
            emitPermissionState(force = true)
        }
    }

    override fun applyCustomPayload(payload: String) {
        if (payload == lastPayload) return
        lastPayload = payload

        val prevFacing = facing
        var shouldRequestPermission = false
        try {
            val json = JSONObject(payload)
            if (json.has("active")) active = json.optBoolean("active", true)
            if (json.has("facing")) {
                val f = json.optString("facing", "back")
                if (f == "front" || f == "back") facing = f
            }
            if (json.has("barcodeTypes")) {
                val arr = json.optJSONArray("barcodeTypes")
                barcodeEnabled = arr == null || arr.length() > 0
            }
            shouldRequestPermission = json.optBoolean("requestPermission", false)
        } catch (_: Throwable) {
            // Keep prior configuration on malformed payload.
        }

        if (shouldRequestPermission && !isCameraPermissionGranted()) {
            requestCameraPermission()
        } else {
            emitPermissionState(force = lastReportedPermission == null)
        }

        if (!active) {
            stopCamera()
            return
        }

        if (facing != prevFacing) {
            stopCamera()
        }
        if (isCameraPermissionGranted()) {
            ensureTextureView()
            startCameraIfReady()
        }
    }

    internal fun isActive(): Boolean = active
    internal fun currentFacing(): String = facing

    internal fun emitBarcode(data: String, type: String = "qr") {
        val json = JSONObject()
            .put("type", type)
            .put("data", data)
            .toString()
        postEvent("barcodeScanned", json)
    }

    private fun postEvent(event: String, payloadJson: String?) {
        if (Looper.myLooper() == Looper.getMainLooper()) {
            eventEmitter?.invoke(event, payloadJson)
        } else {
            mainHandler.post { eventEmitter?.invoke(event, payloadJson) }
        }
    }

    internal fun isCameraPermissionGranted(): Boolean {
        return try {
            context.checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
        } catch (_: Throwable) {
            false
        }
    }

    private fun findActivity(): Activity? {
        var ctx: Context? = context
        while (ctx is ContextWrapper) {
            if (ctx is Activity) return ctx
            ctx = ctx.baseContext
        }
        return null
    }

    private fun emitPermissionState(force: Boolean) {
        val granted = isCameraPermissionGranted()
        val activity = findActivity()
        val status = when {
            granted -> "granted"
            hasAskedPermission -> "denied"
            else -> "undetermined"
        }
        val canAskAgain = when {
            granted -> true
            !hasAskedPermission -> true
            activity != null -> activity.shouldShowRequestPermissionRationale(Manifest.permission.CAMERA)
            else -> false
        }
        val stateKey = "$status:$canAskAgain"
        if (!force && stateKey == lastReportedPermission) return
        lastReportedPermission = stateKey
        val json = JSONObject()
            .put("granted", granted)
            .put("status", status)
            .put("canAskAgain", canAskAgain)
            .toString()
        postEvent("permission", json)
    }

    private fun requestCameraPermission() {
        hasAskedPermission = true
        val activity = findActivity()
        if (activity != null) {
            try {
                activity.requestPermissions(arrayOf(Manifest.permission.CAMERA), CAMERA_PERMISSION_REQUEST_CODE)
            } catch (_: Throwable) {
                emitPermissionState(force = true)
            }
        } else {
            emitPermissionState(force = true)
        }
    }

    override fun onLayout(changed: Boolean, left: Int, top: Int, right: Int, bottom: Int) {
        super.onLayout(changed, left, top, right, bottom)
        val w = (right - left).coerceAtLeast(0)
        val h = (bottom - top).coerceAtLeast(0)
        val tv = textureView
        if (tv != null && (tv.width != w || tv.height != h)) {
            tv.measure(
                MeasureSpec.makeMeasureSpec(w, MeasureSpec.EXACTLY),
                MeasureSpec.makeMeasureSpec(h, MeasureSpec.EXACTLY),
            )
            tv.layout(0, 0, w, h)
            updateTransform(w, h)
        }
    }

    private fun ensureTextureView() {
        if (textureView != null) return
        val tv = TextureView(context).apply {
            layoutParams = LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
            surfaceTextureListener = object : TextureView.SurfaceTextureListener {
                override fun onSurfaceTextureAvailable(surface: SurfaceTexture, width: Int, height: Int) {
                    updateTransform(width, height)
                    if (active && isCameraPermissionGranted()) {
                        startCameraIfReady()
                    }
                }

                override fun onSurfaceTextureSizeChanged(surface: SurfaceTexture, width: Int, height: Int) {
                    updateTransform(width, height)
                }

                override fun onSurfaceTextureDestroyed(surface: SurfaceTexture): Boolean {
                    stopCamera()
                    return true
                }

                override fun onSurfaceTextureUpdated(surface: SurfaceTexture) {
                    previewFrameCount += 1
                    if (previewFrameCount == 1 || previewFrameCount == 15 || previewFrameCount == 45) {
                        Log.d(TAG, "preview streaming frame #$previewFrameCount (${width}x${height})")
                    }
                }
            }
        }
        textureView = tv
        addView(tv)
        if (width > 0 && height > 0) {
            tv.measure(
                MeasureSpec.makeMeasureSpec(width, MeasureSpec.EXACTLY),
                MeasureSpec.makeMeasureSpec(height, MeasureSpec.EXACTLY),
            )
            tv.layout(0, 0, width, height)
        }
    }

    @SuppressLint("MissingPermission")
    private fun startCameraIfReady() {
        if (!active || openingCamera || cameraDevice != null) return
        if (!isCameraPermissionGranted()) return
        val tv = textureView ?: return
        if (!tv.isAvailable) return

        val manager = context.getSystemService(Context.CAMERA_SERVICE) as? CameraManager ?: return
        val targetLens = if (facing == "front") {
            CameraCharacteristics.LENS_FACING_FRONT
        } else {
            CameraCharacteristics.LENS_FACING_BACK
        }
        val cameraId = try {
            manager.cameraIdList.firstOrNull { id ->
                manager.getCameraCharacteristics(id).get(CameraCharacteristics.LENS_FACING) == targetLens
            } ?: manager.cameraIdList.firstOrNull()
        } catch (_: Throwable) {
            null
        } ?: return

        try {
            val chars = manager.getCameraCharacteristics(cameraId)
            val map = chars.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP)
            val sizes = map?.getOutputSizes(SurfaceTexture::class.java)
            previewSize = sizes?.firstOrNull { it.width <= 1920 && it.height <= 1080 } ?: sizes?.firstOrNull()
            val yuvSizes = map?.getOutputSizes(ImageFormat.YUV_420_888)
            analysisSize = yuvSizes
                ?.filter { it.width in 320..640 && it.height in 240..480 }
                ?.maxByOrNull { it.width * it.height }
                ?: yuvSizes?.minByOrNull { kotlin.math.abs(it.width - 640) }
                ?: Size(640, 480)
        } catch (_: Throwable) {
            previewSize = null
            analysisSize = Size(640, 480)
        }

        val camThread = cameraThread ?: HandlerThread("bake-camera").apply { start() }.also {
            cameraThread = it
            cameraHandler = Handler(it.looper)
        }
        val camHandler = cameraHandler ?: Handler(camThread.looper).also { cameraHandler = it }

        openingCamera = true
        previewFrameCount = 0
        try {
            manager.openCamera(
                cameraId,
                object : CameraDevice.StateCallback() {
                    override fun onOpened(camera: CameraDevice) {
                        openingCamera = false
                        if (!active) {
                            camera.close()
                            return
                        }
                        cameraDevice = camera
                        mainHandler.post {
                            if (active && cameraDevice === camera) {
                                createPreviewSession(camera)
                            }
                        }
                    }

                    override fun onDisconnected(camera: CameraDevice) {
                        openingCamera = false
                        camera.close()
                        if (cameraDevice === camera) cameraDevice = null
                    }

                    override fun onError(camera: CameraDevice, error: Int) {
                        openingCamera = false
                        camera.close()
                        if (cameraDevice === camera) cameraDevice = null
                        Log.w(TAG, "CameraDevice onError=$error")
                        postEvent("error", JSONObject().put("message", "Camera error ($error)").toString())
                    }
                },
                camHandler,
            )
        } catch (t: Throwable) {
            openingCamera = false
            postEvent("error", JSONObject().put("message", t.message ?: "Failed to open camera").toString())
        }
    }

    @Suppress("DEPRECATION")
    private fun createPreviewSession(camera: CameraDevice, enableAnalysis: Boolean = barcodeEnabled) {
        val tv = textureView ?: return
        val st = tv.surfaceTexture ?: return
        previewSize?.let { st.setDefaultBufferSize(it.width, it.height) }
        updateTransform(tv.width, tv.height)

        previewSurface?.release()
        val surface = Surface(st)
        previewSurface = surface

        val targets = ArrayList<Surface>(2)
        targets.add(surface)

        val camHandler = cameraHandler ?: mainHandler

        if (enableAnalysis) {
            val sz = analysisSize ?: Size(640, 480)
            if (scanThread == null) {
                val thread = HandlerThread("bake-qr-decode").apply { start() }
                scanThread = thread
                scanHandler = Handler(thread.looper)
            }
            val decodeHandler = scanHandler
            imageReader?.close()
            // Keep maxImages >= 4 and ALWAYS copy Y-plane & close Image immediately on camHandler
            // before dispatching ZXing decoding to decodeHandler, so Camera2 never stalls waiting
            // for ImageReader buffers.
            val reader = ImageReader.newInstance(sz.width, sz.height, ImageFormat.YUV_420_888, 4)
            reader.setOnImageAvailableListener({ ir ->
                val img = try {
                    ir.acquireLatestImage()
                } catch (_: Throwable) {
                    null
                } ?: return@setOnImageAvailableListener

                var yBytes: ByteArray? = null
                var w = 0
                var h = 0
                val now = SystemClock.uptimeMillis()
                try {
                    if (
                        active &&
                        decodeHandler != null &&
                        now - lastScanAtMs >= SCAN_INTERVAL_MS &&
                        decodingInFlight.compareAndSet(false, true)
                    ) {
                        lastScanAtMs = now
                        val plane = img.planes[0]
                        w = img.width
                        h = img.height
                        val rowStride = plane.rowStride
                        val buf = plane.buffer
                        buf.rewind()
                        val copy = ByteArray(w * h)
                        if (rowStride == w) {
                            buf.get(copy)
                        } else {
                            for (row in 0 until h) {
                                val offset = row * rowStride
                                if (offset + w <= buf.limit()) {
                                    buf.position(offset)
                                    buf.get(copy, row * w, w)
                                }
                            }
                        }
                        yBytes = copy
                    }
                } catch (_: Throwable) {
                    decodingInFlight.set(false)
                    yBytes = null
                } finally {
                    // Release Camera2 buffer immediately (< 1ms) so preview never freezes.
                    img.close()
                }

                val capturedY = yBytes
                if (capturedY != null && decodeHandler != null) {
                    val capturedW = w
                    val capturedH = h
                    val capturedNow = now
                    decodeHandler.post {
                        try {
                            if (!active) return@post
                            val decoded = decodeQrLuminance(capturedY, capturedW, capturedH, qrReader, qrMultiReader)
                            if (!decoded.isNullOrEmpty()) {
                                if (decoded != lastEmittedData || capturedNow - lastEmittedAtMs >= DUPLICATE_COOLDOWN_MS) {
                                    lastEmittedData = decoded
                                    lastEmittedAtMs = capturedNow
                                    emitBarcode(decoded, "qr")
                                }
                            }
                        } catch (_: Throwable) {
                            // Ignore transient decode failures on motion-blurred frames.
                        } finally {
                            decodingInFlight.set(false)
                        }
                    }
                }
            }, camHandler)
            imageReader = reader
            targets.add(reader.surface)
        }

        try {
            val builder = camera.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW).apply {
                for (t in targets) addTarget(t)
                set(CaptureRequest.CONTROL_AF_MODE, CaptureRequest.CONTROL_AF_MODE_CONTINUOUS_PICTURE)
            }
            camera.createCaptureSession(
                targets,
                object : CameraCaptureSession.StateCallback() {
                    override fun onConfigured(session: CameraCaptureSession) {
                        if (!active || cameraDevice !== camera) {
                            session.close()
                            return
                        }
                        captureSession = session
                        try {
                            session.setRepeatingRequest(builder.build(), null, camHandler)
                            Log.d(TAG, "Camera2 repeating preview started (analysis=$enableAnalysis, preview=$previewSize, analysisSize=$analysisSize)")
                            postEvent("ready", JSONObject().put("facing", facing).toString())
                        } catch (t: Throwable) {
                            Log.w(TAG, "setRepeatingRequest failed: ${t.message}")
                            postEvent("error", JSONObject().put("message", t.message ?: "Preview failed").toString())
                        }
                    }

                    override fun onConfigureFailed(session: CameraCaptureSession) {
                        Log.w(TAG, "Camera2 session configure failed (analysis=$enableAnalysis)")
                        if (enableAnalysis && active && cameraDevice === camera) {
                            // Retry preview-only if the ISP rejected the dual-surface combination.
                            mainHandler.post {
                                if (active && cameraDevice === camera) {
                                    createPreviewSession(camera, enableAnalysis = false)
                                }
                            }
                        } else {
                            postEvent("error", JSONObject().put("message", "Camera session configuration failed").toString())
                        }
                    }
                },
                camHandler,
            )
        } catch (t: Throwable) {
            postEvent("error", JSONObject().put("message", t.message ?: "Failed to create capture session").toString())
        }
    }

    private fun updateTransform(viewWidth: Int, viewHeight: Int) {
        val tv = textureView ?: return
        val ps = previewSize ?: return
        if (viewWidth <= 0 || viewHeight <= 0 || ps.width <= 0 || ps.height <= 0) return
        val bufferAspect = ps.height.toFloat() / ps.width.toFloat()
        val viewAspect = viewWidth.toFloat() / viewHeight.toFloat()
        val scaleX: Float
        val scaleY: Float
        if (viewAspect > bufferAspect) {
            scaleX = 1f
            scaleY = viewAspect / bufferAspect
        } else {
            scaleX = bufferAspect / viewAspect
            scaleY = 1f
        }
        val matrix = Matrix()
        matrix.setScale(scaleX, scaleY, viewWidth / 2f, viewHeight / 2f)
        tv.setTransform(matrix)
    }

    private fun stopCamera() {
        openingCamera = false
        decodingInFlight.set(false)
        try {
            captureSession?.stopRepeating()
        } catch (_: Throwable) {}
        try {
            captureSession?.close()
        } catch (_: Throwable) {}
        captureSession = null
        try {
            cameraDevice?.close()
        } catch (_: Throwable) {}
        cameraDevice = null
        try {
            previewSurface?.release()
        } catch (_: Throwable) {}
        previewSurface = null
        try {
            imageReader?.close()
        } catch (_: Throwable) {}
        imageReader = null
        try {
            scanThread?.quitSafely()
        } catch (_: Throwable) {}
        scanThread = null
        scanHandler = null
        try {
            cameraThread?.quitSafely()
        } catch (_: Throwable) {}
        cameraThread = null
        cameraHandler = null
    }

    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        viewTreeObserver.addOnWindowFocusChangeListener(focusListener)
        emitPermissionState(force = true)
        if (active && isCameraPermissionGranted()) {
            ensureTextureView()
            startCameraIfReady()
        }
    }

    override fun onDetachedFromWindow() {
        viewTreeObserver.removeOnWindowFocusChangeListener(focusListener)
        stopCamera()
        super.onDetachedFromWindow()
    }
}
