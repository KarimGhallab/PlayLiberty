package dev.playliberty.applicationexit

import android.app.ActivityManager
import android.app.ApplicationExitInfo
import android.content.Context

/* Kept in its own class so an Android 7 to 10 verifier never has to resolve
 * the API 30 type. The module enters it only behind the version guard. */
object ApplicationExitReader30 {
  private const val MAX_DESCRIPTION_CHARS = 1_000
  private const val MAX_TRACE_CHARS = 128_000
  private const val HISTORY_SIZE = 20

  fun read(context: Context, handledTimestamp: Long): Map<String, Any?>? {
    val manager = context.getSystemService(ActivityManager::class.java)
      ?: return null
    val exits = try {
      manager.getHistoricalProcessExitReasons(
        context.packageName,
        0,
        HISTORY_SIZE
      )
    } catch (_: Exception) {
      return null
    }

    val exit = exits
      .asSequence()
      .filter { it.timestamp > handledTimestamp && isCrashReason(it.reason) }
      .maxByOrNull { it.timestamp }
      ?: return null

    return mapOf(
      "reason" to reasonName(exit.reason),
      "timestamp" to exit.timestamp.toDouble(),
      "description" to exit.description?.take(MAX_DESCRIPTION_CHARS),
      "trace" to readTrace(exit)
    )
  }

  private fun isCrashReason(reason: Int): Boolean =
    reason == ApplicationExitInfo.REASON_CRASH ||
      reason == ApplicationExitInfo.REASON_CRASH_NATIVE ||
      reason == ApplicationExitInfo.REASON_ANR ||
      reason == ApplicationExitInfo.REASON_LOW_MEMORY ||
      reason == ApplicationExitInfo.REASON_SIGNALED

  private fun reasonName(reason: Int): String = when (reason) {
    ApplicationExitInfo.REASON_CRASH -> "REASON_CRASH"
    ApplicationExitInfo.REASON_CRASH_NATIVE -> "REASON_CRASH_NATIVE"
    ApplicationExitInfo.REASON_ANR -> "REASON_ANR"
    ApplicationExitInfo.REASON_LOW_MEMORY -> "REASON_LOW_MEMORY"
    ApplicationExitInfo.REASON_SIGNALED -> "REASON_SIGNALED"
    else -> "REASON_$reason"
  }

  private fun readTrace(exit: ApplicationExitInfo): String? {
    if (exit.reason != ApplicationExitInfo.REASON_ANR) {
      return null
    }

    return try {
      exit.traceInputStream
        ?.bufferedReader()
        ?.use { reader -> reader.readText().take(MAX_TRACE_CHARS) }
    } catch (_: Exception) {
      null
    }
  }
}
