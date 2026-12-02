package com.noortasbih.app

import android.os.Build
import android.os.Bundle
import android.view.KeyEvent
import android.widget.EditText

import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate

import expo.modules.ReactActivityDelegateWrapper

/**
 * MainActivity with Expo ReactActivityDelegateWrapper + global Android BLE HID key interception.
 * Captures hardware keystrokes from "Noor Ring" and "Noor Bio" even when no TextInput is focused:
 *  - KEYCODE_SPACE (HID 0x2C)      -> +1 Dhikr count
 *  - KEYCODE_DPAD_RIGHT (HID 0x4F) -> Switch to Next Dhikr in activeQueue
 *  - KEYCODE_R (HID 0x15)          -> Unified Reset (with 3.5s Undo toast)
 */
class MainActivity : ReactActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    // Set the theme to AppTheme BEFORE onCreate to support
    // coloring the background, status bar, and navigation bar.
    setTheme(R.style.AppTheme)
    super.onCreate(null)
  }

  override fun getMainComponentName(): String = "main"

  override fun createReactActivityDelegate(): ReactActivityDelegate {
    return ReactActivityDelegateWrapper(
      this,
      BuildConfig.IS_NEW_ARCHITECTURE_ENABLED,
      object : DefaultReactActivityDelegate(
        this,
        mainComponentName,
        fabricEnabled
      ) {}
    )
  }

  override fun dispatchKeyEvent(event: KeyEvent): Boolean {
    // Allow normal typing when an EditText/TextInput has focus
    val isTypingInInput = currentFocus is EditText
    if (!isTypingInInput && event.action == KeyEvent.ACTION_DOWN && event.repeatCount == 0) {
      val deviceName = event.device?.name ?: "Noor Ring"

      when (event.keyCode) {
        KeyEvent.KEYCODE_SPACE -> {
          HidKeyModule.emitHidKey(
            keyCode = event.keyCode,
            hidUsageHex = "0x2C",
            action = "increment",
            deviceName = deviceName
          )
          return true
        }

        KeyEvent.KEYCODE_DPAD_RIGHT -> {
          HidKeyModule.emitHidKey(
            keyCode = event.keyCode,
            hidUsageHex = "0x4F",
            action = "next_dhikr",
            deviceName = deviceName
          )
          return true
        }

        KeyEvent.KEYCODE_R -> {
          HidKeyModule.emitHidKey(
            keyCode = event.keyCode,
            hidUsageHex = "0x15",
            action = "reset",
            deviceName = deviceName
          )
          return true
        }
      }
    }

    return super.dispatchKeyEvent(event)
  }

  override fun invokeDefaultOnBackPressed() {
    if (Build.VERSION.SDK_INT <= Build.VERSION_CODES.R) {
      if (!moveTaskToBack(false)) {
        super.invokeDefaultOnBackPressed()
      }
      return
    }
    super.invokeDefaultOnBackPressed()
  }
}
