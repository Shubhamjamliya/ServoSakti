package expo.modules.offeroverlay

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** JS side: Apps/EngineerApp/modules/offer-overlay/index.ts. */
class OfferOverlayModule : Module() {
  private val context: Context
    get() = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()

  private fun pkg() = context.packageName

  /** Opens a settings screen; true when it opened. */
  private fun open(intent: Intent): Boolean {
    val activity = appContext.currentActivity
    return try {
      if (activity != null) activity.startActivity(intent) else context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      true
    } catch (_: Exception) {
      false
    }
  }

  private fun appDetails() = open(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${pkg()}")))

  // Phone makers' own "start in background" screens (not part of Android, so each is tried in turn).
  private val autostartScreens = listOf(
    ComponentName("com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity"),
    ComponentName("com.coloros.safecenter", "com.coloros.safecenter.permission.startup.StartupAppListActivity"),
    ComponentName("com.coloros.safecenter", "com.coloros.safecenter.startupapp.StartupAppListActivity"),
    ComponentName("com.oplus.safecenter", "com.oplus.safecenter.permission.startup.StartupAppListActivity"),
    ComponentName("com.vivo.permissionmanager", "com.vivo.permissionmanager.activity.BgStartUpManagerActivity"),
    ComponentName("com.iqoo.secure", "com.iqoo.secure.ui.phoneoptimize.AddWhiteListActivity"),
    ComponentName("com.huawei.systemmanager", "com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity"),
    ComponentName("com.asus.mobilemanager", "com.asus.mobilemanager.autostart.AutoStartActivity"),
  )

  override fun definition() = ModuleDefinition {
    Name("OfferOverlay")

    Function("configure") { apiUrl: String?, token: String? -> OfferOverlay.configure(context, apiUrl, token) }

    // file:// uri of the ring the app ships (changes with OTA updates); null = the sound bundled in the APK
    Function("setRingSound") { uri: String? -> OfferOverlay.setRingSound(context, uri) }

    // Called by the background push task. Network on the module's background queue; UI is posted to the main thread.
    AsyncFunction("sync") { OfferOverlay.sync(context) }

    Function("dismiss") {
      val ctx = context
      android.os.Handler(android.os.Looper.getMainLooper()).post { OfferOverlay.dismiss(ctx) }
    }

    Function("manufacturer") { Build.MANUFACTURER.lowercase() }

    Function("canDrawOverlays") { OfferOverlay.canDraw(context) }

    Function("openOverlaySettings") {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) appDetails()
      else open(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:${pkg()}"))) || appDetails()
    }

    Function("isIgnoringBatteryOptimizations") {
      (context.getSystemService(Context.POWER_SERVICE) as PowerManager).isIgnoringBatteryOptimizations(pkg())
    }

    // App info page: Battery → Unrestricted. (The direct "ignore optimizations" prompt needs a Play-restricted permission.)
    Function("openBatterySettings") { appDetails() }

    Function("openAutostartSettings") {
      autostartScreens.any { open(Intent().setComponent(it)) } || appDetails()
    }

    // Xiaomi / Redmi / POCO: "Display pop-up windows while running in background" lives on this MIUI screen.
    Function("openBackgroundPopupSettings") {
      open(
        Intent("miui.intent.action.APP_PERM_EDITOR")
          .setClassName("com.miui.securitycenter", "com.miui.permcenter.permissions.PermissionsEditorActivity")
          .putExtra("extra_pkgname", pkg())
      ) || appDetails()
    }

    Function("raiseVolume") { OfferOverlay.raiseVolume(context) }
    Function("restoreVolume") { OfferOverlay.restoreVolume(context) }
  }
}
