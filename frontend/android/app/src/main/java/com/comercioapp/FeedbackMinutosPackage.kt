package com.comercioapp

import android.os.Build
import android.view.HapticFeedbackConstants
import android.view.SoundEffectConstants
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.uimanager.ViewManager

class FeedbackMinutosModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  override fun getName() = "FeedbackMinutos"

  @ReactMethod
  fun tic(pasos: Int) {
    context.runOnUiQueueThread {
      val vista = context.currentActivity?.window?.decorView ?: return@runOnUiQueueThread
      val pulso = if (Build.VERSION.SDK_INT >= 34) {
        HapticFeedbackConstants.SEGMENT_FREQUENT_TICK
      } else {
        HapticFeedbackConstants.CLOCK_TICK
      }
      // Un evento de scroll puede abarcar varias marcas en un deslizamiento rápido.
      repeat(pasos.coerceIn(0, 59)) { paso ->
        vista.postDelayed({
          vista.playSoundEffect(SoundEffectConstants.CLICK)
          vista.performHapticFeedback(pulso)
        }, paso * 24L)
      }
    }
  }
}

class FeedbackMinutosPackage : ReactPackage {
  override fun createNativeModules(context: ReactApplicationContext): List<NativeModule> =
    listOf(FeedbackMinutosModule(context))

  override fun createViewManagers(context: ReactApplicationContext): List<ViewManager<*, *>> = emptyList()
}
