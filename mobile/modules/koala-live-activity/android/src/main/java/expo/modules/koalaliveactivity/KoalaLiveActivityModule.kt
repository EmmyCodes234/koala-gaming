package expo.modules.koalaliveactivity

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class KoalaLiveActivityModule : Module() {
  private val context
    get() = appContext.reactContext ?: appContext.currentActivity?.applicationContext

  override fun definition() = ModuleDefinition {
    Name("KoalaLiveActivity")

    Function("isSupported") {
      true
    }

    AsyncFunction("startOrUpdate") { snapshot: Map<String, Any?>, promise: expo.modules.kotlin.Promise ->
      try {
        val ctx = context
        if (ctx == null) {
          promise.resolve(null)
        } else {
          LiveScoreboardNotifier.startOrUpdate(ctx, snapshot)
          promise.resolve(snapshot["gameId"] as? String)
        }
      } catch (e: Exception) {
        promise.reject("ERR_LIVE_NOTIFICATION", e.message ?: "Could not update live notification", e)
      }
    }

    AsyncFunction("end") { gameId: String?, promise: expo.modules.kotlin.Promise ->
      try {
        context?.let { LiveScoreboardNotifier.end(it, gameId) }
        promise.resolve(null)
      } catch (e: Exception) {
        promise.reject("ERR_LIVE_NOTIFICATION", e.message ?: "Could not end live notification", e)
      }
    }

    AsyncFunction("endAll") { promise: expo.modules.kotlin.Promise ->
      try {
        context?.let { LiveScoreboardNotifier.endAll(it) }
        promise.resolve(null)
      } catch (e: Exception) {
        promise.reject("ERR_LIVE_NOTIFICATION", e.message ?: "Could not end live notifications", e)
      }
    }
  }
}
