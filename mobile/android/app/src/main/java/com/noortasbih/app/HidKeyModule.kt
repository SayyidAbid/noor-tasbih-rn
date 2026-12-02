package com.noortasbih.app

import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule

/**
 * Native Android module forwarding global BLE HID key events from MainActivity
 * to React Native JavaScript (hidKeyListener.ts) even when no TextInput is focused.
 */
class HidKeyModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    companion object {
        const val MODULE_NAME = "NoorHidKeyModule"
        const val EVENT_NAME = "NoorHardwareHidKey"

        @Volatile
        private var activeInstance: HidKeyModule? = null

        fun emitHidKey(keyCode: Int, hidUsageHex: String, action: String, deviceName: String) {
            val instance = activeInstance ?: return
            val context = instance.reactContext
            if (!context.hasActiveReactInstance()) {
                return
            }

            val payload = Arguments.createMap().apply {
                putInt("keyCode", keyCode)
                putString("hidUsageHex", hidUsageHex)
                putString("action", action)
                putString("deviceName", deviceName)
                putDouble("timestamp", System.currentTimeMillis().toDouble())
            }

            context
                .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                .emit(EVENT_NAME, payload)
        }
    }

    init {
        activeInstance = this
    }

    override fun getName(): String = MODULE_NAME

    override fun invalidate() {
        if (activeInstance === this) {
            activeInstance = null
        }
        super.invalidate()
    }

    @ReactMethod
    fun addListener(eventName: String) {
        // Required for React Native NativeEventEmitter
    }

    @ReactMethod
    fun removeListeners(count: Int) {
        // Required for React Native NativeEventEmitter
    }
}
