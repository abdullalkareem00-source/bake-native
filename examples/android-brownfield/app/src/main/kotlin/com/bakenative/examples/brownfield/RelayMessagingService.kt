package com.bakenative.examples.brownfield

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import bakenative.app.notifications.NotificationsModule
import com.bakenative.generated.NotificationPayload
import com.google.firebase.FirebaseApp
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import org.json.JSONObject
import java.util.UUID
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlin.coroutines.suspendCoroutine

class RelayMessagingService : FirebaseMessagingService() {
    override fun onNewToken(token: String) = NotificationsModule.setPushToken(token)

    override fun onMessageReceived(message: RemoteMessage) {
        val fields = message.data
        val id = message.messageId ?: UUID.randomUUID().toString()
        val title = fields["title"] ?: message.notification?.title
        val body = fields["message"] ?: message.notification?.body
        val data = fields["body"] ?: JSONObject(fields).toString()
        NotificationsModule.dispatchReceive(payload(id, title, body, data))
        if (title == null && body == null) return
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return
        val row = BrownfieldApp.catalog(this).firstOrNull { it.pushNotifications } ?: return
        val tap = tapIntent(this, row, id, data)
            .putExtra("pushTitle", title).putExtra("pushBody", body)
        val notification = Notification.Builder(this, CHANNEL)
            .setSmallIcon(applicationInfo.icon)
            .setContentTitle(title).setContentText(body).setAutoCancel(true)
            .setContentIntent(PendingIntent.getActivity(this, 0, tap, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
            .build()
        manager(this, row.title).notify(id, 0, notification)
    }

    companion object {
        private const val CHANNEL = "default"

        fun install(context: Context, row: Example): Boolean {
            if (FirebaseApp.getApps(context).isEmpty()) return false
            manager(context, row.title)
            NotificationsModule.tokenProvider = {
                suspendCoroutine { continuation ->
                    FirebaseMessaging.getInstance().token.addOnCompleteListener { task ->
                        if (task.isSuccessful) continuation.resume(task.result)
                        else continuation.resumeWithException(task.exception ?: IllegalStateException("FCM registration cancelled"))
                    }
                }
            }
            return true
        }

        private fun manager(context: Context, title: String) = context.getSystemService(NotificationManager::class.java).apply {
            createNotificationChannel(NotificationChannel(CHANNEL, title, NotificationManager.IMPORTANCE_DEFAULT))
        }

        private fun payload(id: String, title: String?, body: String?, data: String): NotificationPayload {
            val json = runCatching { JSONObject(data) }.getOrNull()
            val fields = buildMap<String, String> {
                if (json != null) for (key in json.keys()) (json.opt(key) as? String)?.let { put(key, it) }
            }
            return NotificationPayload(id, title, body, fields)
        }

        private fun tapIntent(context: Context, row: Example, id: String, data: String) =
            ExampleActivity.intent(context, row)
                .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
                .setAction("com.bakenative.relay.push.$id")
                .putExtra("pushId", id).putExtra("pushData", data)

        // FCM can display background messages itself and send the tap to the launcher.
        fun launcherTap(context: Context, intent: Intent): Intent? {
            val id = intent.getStringExtra("google.message_id") ?: return null
            val data = intent.getStringExtra("body") ?: return null
            val row = BrownfieldApp.catalog(context).firstOrNull { it.pushNotifications } ?: return null
            intent.removeExtra("google.message_id")
            return tapIntent(context, row, id, data)
        }

        fun handleTap(intent: Intent) {
            val id = intent.getStringExtra("pushId") ?: return
            val data = intent.getStringExtra("pushData") ?: return
            NotificationsModule.dispatchResponse(payload(id, intent.getStringExtra("pushTitle"), intent.getStringExtra("pushBody"), data))
            intent.removeExtra("pushId")
        }
    }
}
