package dev.playliberty.applicationexit

import android.content.Context
import android.content.SharedPreferences
import android.os.Build
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class ApplicationExitModule : Module() {
  companion object {
    private const val PREFERENCES = "playliberty.diagnostics"
    private const val KEY_LAST_HANDLED = "lastHandledExit"
  }

  override fun definition() = ModuleDefinition {
    Name("ApplicationExit")

    Function("getAbi") {
      Build.SUPPORTED_ABIS.firstOrNull() ?: "unknown"
    }

    /* Android 11 is the first release with ApplicationExitInfo. On 7 to 10 a
     * native crash leaves no report; the module still answers the ABI. */
    Function("getLastExit") {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) {
        return@Function null
      }

      val context = appContext.reactContext ?: return@Function null
      val handled = preferences()?.getLong(KEY_LAST_HANDLED, 0L) ?: 0L

      ApplicationExitReader30.read(context, handled)
    }

    Function("acknowledgeExit") { timestamp: Double ->
      preferences()
        ?.edit()
        ?.putLong(KEY_LAST_HANDLED, timestamp.toLong())
        ?.apply()
    }
  }

  private fun preferences(): SharedPreferences? {
    val context: Context = appContext.reactContext ?: return null

    return context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE)
  }
}
