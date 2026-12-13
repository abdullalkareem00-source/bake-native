// Network on Android: ConnectivityManager, NetworkCapabilities and NetworkCallback. Spec:
// Network.native.ts next to this file. Copied into the app by `bake add network`
// (registry/modules/network); the app owns it.
//
// Add `<uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />` to
// AndroidManifest.xml.
package bakenative.app.network

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import com.bakenative.generated.NetworkSpec
import com.bakenative.generated.NetworkState
import com.bakenative.generated.NetworkType
import com.bakenative.modules.BakeNativeModuleError
import com.bakenative.modules.BakeNativeSubscription

/** `native.Network`. `context`: the view's context. */
class NetworkModule(context: Context) : NetworkSpec() {
    private val appContext: Context = context.applicationContext ?: context
    private val connectivity: ConnectivityManager? =
        appContext.getSystemService(ConnectivityManager::class.java)

    override suspend fun getState(): NetworkState = try {
        currentState()
    } catch (_: SecurityException) {
        throw BakeNativeModuleError(
            "E_PERMISSION",
            "Network requires android.permission.ACCESS_NETWORK_STATE",
        )
    }

    override fun onChange(emit: (NetworkState) -> Unit): BakeNativeSubscription {
        val cm = connectivity ?: return BakeNativeSubscription {}
        val callback = object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) {
                try {
                    emit(stateFrom(cm.getNetworkCapabilities(network)))
                } catch (_: SecurityException) {
                }
            }

            override fun onLost(network: Network) {
                try {
                    emit(currentState())
                } catch (_: SecurityException) {
                }
            }

            override fun onCapabilitiesChanged(network: Network, capabilities: NetworkCapabilities) {
                emit(stateFrom(capabilities))
            }
        }
        try {
            cm.registerDefaultNetworkCallback(callback)
        } catch (_: SecurityException) {
            throw BakeNativeModuleError(
                "E_PERMISSION",
                "Network requires android.permission.ACCESS_NETWORK_STATE",
            )
        } catch (_: RuntimeException) {
            return BakeNativeSubscription {}
        }
        return BakeNativeSubscription {
            try {
                cm.unregisterNetworkCallback(callback)
            } catch (_: RuntimeException) {
            }
        }
    }

    private fun currentState(): NetworkState {
        val cm = connectivity ?: return OFFLINE
        val active = cm.activeNetwork ?: return OFFLINE
        return stateFrom(cm.getNetworkCapabilities(active))
    }

    private fun stateFrom(caps: NetworkCapabilities?): NetworkState {
        if (caps == null) return OFFLINE
        val hasInternet = caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
        val validated = caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
        val type = when {
            caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> NetworkType.WIFI
            caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> NetworkType.CELLULAR
            caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) -> NetworkType.ETHERNET
            caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN) ||
                caps.hasTransport(NetworkCapabilities.TRANSPORT_BLUETOOTH) -> NetworkType.OTHER
            hasInternet -> NetworkType.UNKNOWN
            else -> NetworkType.NONE
        }
        val connected = type != NetworkType.NONE && hasInternet
        return NetworkState(
            isConnected = connected,
            isInternetReachable = connected && validated,
            connectionType = if (connected) type else NetworkType.NONE,
        )
    }

    companion object {
        private val OFFLINE = NetworkState(
            isConnected = false,
            isInternetReachable = false,
            connectionType = NetworkType.NONE,
        )
    }
}
