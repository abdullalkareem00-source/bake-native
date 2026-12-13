// Audio on Android: platform MediaPlayer and MediaRecorder. Spec: Audio.native.ts next to this
// file. Copied into the app by `bake add audio` (registry/modules/audio); the app owns it.
//
// Add `<uses-permission android:name="android.permission.RECORD_AUDIO" />` for recording.
package bakenative.app.audio

import android.content.Context
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.media.MediaRecorder
import android.net.Uri
import android.os.Build
import com.bakenative.generated.AudioPlayOptions
import com.bakenative.generated.AudioRecordingResult
import com.bakenative.generated.AudioSpec
import com.bakenative.generated.AudioStatus
import com.bakenative.modules.BakeNativeModuleError
import com.bakenative.modules.BakeNativeSubscription
import java.io.File
import java.util.UUID
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/** `native.Audio`. `context`: the view's context. */
class AudioModule(context: Context) : AudioSpec() {
    private val appContext: Context = context.applicationContext ?: context
    private val lock = Any()
    private val scheduler = Executors.newSingleThreadScheduledExecutor()

    private var player: MediaPlayer? = null
    private var isLoaded = false
    private var isLooping = false
    private var volume = 1.0f

    private var recorder: MediaRecorder? = null
    private var recordingFile: File? = null
    private var recordingStartMs: Long = 0L

    override suspend fun load(uri: String, options: AudioPlayOptions?): AudioStatus {
        val trimmed = uri.trim()
        if (trimmed.isEmpty()) {
            throw BakeNativeModuleError("E_ARGUMENT", "Audio.load: uri must not be empty")
        }
        val requestedVolume = options?.volume
        if (requestedVolume != null && (!requestedVolume.isFinite() || requestedVolume < 0.0 || requestedVolume > 1.0)) {
            throw BakeNativeModuleError("E_ARGUMENT", "Audio.load: volume must be finite and in [0, 1]")
        }
        val vol = (requestedVolume ?: synchronized(lock) { volume.toDouble() }).toFloat()
        val loop = options?.isLooping ?: false

        val mp = MediaPlayer()
        try {
            mp.setAudioAttributes(
                AudioAttributes.Builder()
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .build()
            )
            if (trimmed.startsWith("content://") || trimmed.startsWith("file://")) {
                mp.setDataSource(appContext, Uri.parse(trimmed))
            } else {
                mp.setDataSource(trimmed)
            }
            mp.isLooping = loop
            mp.setVolume(vol, vol)
            mp.prepare()
        } catch (e: Exception) {
            mp.release()
            throw BakeNativeModuleError("E_FAILED", "Audio.load failed: ${e.message ?: e}")
        }

        synchronized(lock) {
            player?.release()
            player = mp
            isLoaded = true
            isLooping = loop
            volume = vol
        }
        return currentStatus()
    }

    override suspend fun unload() {
        synchronized(lock) {
            player?.release()
            player = null
            isLoaded = false
            isLooping = false
        }
    }

    override suspend fun play() {
        synchronized(lock) {
            val mp = player ?: throw BakeNativeModuleError("E_FAILED", "Audio.play: no audio source is loaded")
            mp.start()
        }
    }

    override suspend fun pause() {
        synchronized(lock) {
            player?.let { if (it.isPlaying) it.pause() }
        }
    }

    override suspend fun stop() {
        synchronized(lock) {
            player?.let {
                if (it.isPlaying) it.pause()
                it.seekTo(0)
            }
        }
    }

    override suspend fun seek(seconds: Double) {
        if (!seconds.isFinite() || seconds < 0.0) {
            throw BakeNativeModuleError("E_ARGUMENT", "Audio.seek: seconds must be finite and >= 0")
        }
        synchronized(lock) {
            val mp = player ?: throw BakeNativeModuleError("E_FAILED", "Audio.seek: no audio source is loaded")
            mp.seekTo((seconds * 1000.0).toInt())
        }
    }

    override suspend fun setVolume(volume: Double) {
        if (!volume.isFinite() || volume < 0.0 || volume > 1.0) {
            throw BakeNativeModuleError("E_ARGUMENT", "Audio.setVolume: volume must be finite and in [0, 1]")
        }
        val next = volume.toFloat()
        synchronized(lock) {
            this.volume = next
            player?.setVolume(next, next)
        }
    }

    override suspend fun getStatus(): AudioStatus = currentStatus()

    override suspend fun startRecording() {
        val output = File(appContext.cacheDir, "bakenative-recording-${UUID.randomUUID()}.m4a")
        val rec = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            MediaRecorder(appContext)
        } else {
            @Suppress("DEPRECATION")
            MediaRecorder()
        }
        try {
            rec.setAudioSource(MediaRecorder.AudioSource.MIC)
            rec.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
            rec.setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
            rec.setAudioEncodingBitRate(128_000)
            rec.setAudioSamplingRate(44_100)
            rec.setOutputFile(output.absolutePath)
            rec.prepare()
            rec.start()
        } catch (e: SecurityException) {
            rec.release()
            throw BakeNativeModuleError("E_PERMISSION", "Audio.startRecording: microphone permission denied")
        } catch (e: Exception) {
            rec.release()
            throw BakeNativeModuleError("E_FAILED", "Audio.startRecording failed: ${e.message ?: e}")
        }

        synchronized(lock) {
            recorder?.release()
            recorder = rec
            recordingFile = output
            recordingStartMs = System.currentTimeMillis()
        }
    }

    override suspend fun stopRecording(): AudioRecordingResult {
        val (rec, file, startedMs) = synchronized(lock) {
            val triple = Triple(recorder, recordingFile, recordingStartMs)
            recorder = null
            recordingFile = null
            recordingStartMs = 0L
            triple
        }
        if (rec == null || file == null) {
            throw BakeNativeModuleError("E_FAILED", "Audio.stopRecording: no active recording")
        }
        val durationSec = ((System.currentTimeMillis() - startedMs).coerceAtLeast(0L)) / 1000.0
        try {
            rec.stop()
        } catch (_: RuntimeException) {
        } finally {
            rec.release()
        }
        return AudioRecordingResult(
            uri = Uri.fromFile(file).toString(),
            durationSeconds = durationSec,
        )
    }

    override fun onStatusUpdate(emit: (AudioStatus) -> Unit): BakeNativeSubscription {
        val future = scheduler.scheduleAtFixedRate(
            { emit(currentStatus()) },
            0L,
            250L,
            TimeUnit.MILLISECONDS,
        )
        return BakeNativeSubscription {
            future.cancel(false)
        }
    }

    private fun currentStatus(): AudioStatus = synchronized(lock) {
        val mp = player
        if (mp == null || !isLoaded) {
            AudioStatus(
                isLoaded = false,
                isPlaying = false,
                positionSeconds = 0.0,
                durationSeconds = 0.0,
                volume = volume.toDouble(),
                isLooping = isLooping,
            )
        } else {
            val pos = try { mp.currentPosition / 1000.0 } catch (_: IllegalStateException) { 0.0 }
            val dur = try { mp.duration.coerceAtLeast(0) / 1000.0 } catch (_: IllegalStateException) { 0.0 }
            val playing = try { mp.isPlaying } catch (_: IllegalStateException) { false }
            AudioStatus(
                isLoaded = true,
                isPlaying = playing,
                positionSeconds = pos,
                durationSeconds = dur,
                volume = volume.toDouble(),
                isLooping = isLooping,
            )
        }
    }
}
