@file:OptIn(com.bakenative.BakeNativeTestingApi::class)

package bakenative.app.appinfo

import com.bakenative.modules.invoke
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** AppInfo.kt's members as JS reads them (`invoke`), without a runtime or a device. */
class AppInfoTest {
    private val values = AppInfoModule.Values(
        appVersion = "1.4.2", buildNumber = "17", bundleId = "com.example.app",
        deviceModel = "Pixel 9", deviceName = "Ada's Pixel", osName = "Android", osVersion = "15",
    )

    @Test fun constantsAreTheValues() {
        val m = AppInfoModule(null, values)
        assertEquals("1.4.2", m.invoke("appVersion"))
        assertEquals("17", m.invoke("buildNumber"))
        assertEquals("com.example.app", m.invoke("bundleId"))
        assertEquals("Pixel 9", m.invoke("deviceModel"))
        assertEquals("Ada's Pixel", m.invoke("deviceName"))
        assertEquals("Android", m.invoke("osName"))
        assertEquals("15", m.invoke("osVersion"))
    }

    @Test fun missingValuesAreNull() {
        val m = AppInfoModule(null, values.copy(appVersion = null, deviceName = null))
        assertNull(m.invoke("appVersion"))
        assertNull(m.invoke("deviceName"))
    }
}
