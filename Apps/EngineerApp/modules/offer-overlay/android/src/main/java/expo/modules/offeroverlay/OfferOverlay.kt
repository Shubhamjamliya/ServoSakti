package expo.modules.offeroverlay

import android.app.ActivityManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.MediaPlayer
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator
import android.provider.Settings
import android.text.TextUtils
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import kotlin.concurrent.thread

/**
 * Job-offer alert while the engineer app is in the background, closed or the phone is locked.
 *
 * A data-only FCM push ("offer" / "offer_closed") wakes the app's background notification task, which calls [sync].
 * [sync] asks the server for the engineer's open offers (GET /dispatch/offers) and then:
 *  - rings until the offer is answered, muted, opened or expires, also on the lock screen. With the card allowed, this
 *    object loops the ring itself at ringer volume from the file the app hands over ([setRingSound]; an OTA update can
 *    change it) next to a quiet notification on [CHANNEL_QUIET]. Without the card the app may be closed again in the
 *    background, so the notification on [CHANNEL] rings by itself instead (bundled raw/offer_ring, insistent).
 *  - shows a card over other apps (needs "Display over other apps"): Accept / Reject / Mute, tap opens the app.
 *    Android keeps overlays under the lock screen, so after unlocking the card is already there.
 * When the app is on screen it does neither: the app's own pop-up (OfferPopup) handles offers.
 */
object OfferOverlay {
  private const val PREFS = "aftenza_offer_overlay"
  // Channels can never change their sound once created on a phone: a new bundled sound needs new ids.
  const val CHANNEL = "offers_v3"
  const val CHANNEL_QUIET = "offers_v3_quiet"
  private const val NOTIFICATION_ID = 7301
  private const val SCHEME = "aftenza-engineer"

  private val main = Handler(Looper.getMainLooper())
  private var card: View? = null
  private var offerId: String? = null
  private var tick: Runnable? = null
  private var muted = false
  private var savedMusicVolume = -1
  private var player: MediaPlayer? = null
  private var vibrating: Vibrator? = null
  private val stopAtExpiry = Runnable { stopPlayer() }

  // ---- session (the app hands over its API url and login token; cleared at logout) ----

  /** Ring for offers: a file:// uri of the app's current sound asset, or null for the bundled raw/offer_ring. */
  fun setRingSound(ctx: Context, uri: String?) {
    ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("ringUri", uri).apply()
  }

  fun configure(ctx: Context, apiUrl: String?, token: String?) {
    ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
      .putString("apiUrl", apiUrl).putString("token", token).apply()
    if (token == null) main.post { dismiss(ctx) }
  }

  private fun session(ctx: Context): Pair<String, String>? {
    val p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val api = p.getString("apiUrl", null) ?: return null
    val token = p.getString("token", null) ?: return null
    return api.trimEnd('/') to token
  }

  private class Reply(val code: Int, val body: JSONObject?) {
    val ok get() = code in 200..299
    val message get() = body?.optString("message")?.takeIf { it.isNotBlank() } ?: "Something went wrong. Open the app."
  }

  private fun call(ctx: Context, method: String, path: String, body: JSONObject? = null): Reply {
    val (api, token) = session(ctx) ?: return Reply(401, null)
    return try {
      val c = URL(api + path).openConnection() as HttpURLConnection
      c.requestMethod = method
      c.connectTimeout = 10000
      c.readTimeout = 15000
      c.setRequestProperty("Authorization", "Bearer $token")
      c.setRequestProperty("Accept", "application/json")
      if (body != null) {
        c.doOutput = true
        c.setRequestProperty("Content-Type", "application/json")
        c.outputStream.use { it.write(body.toString().toByteArray()) }
      }
      val code = c.responseCode
      val text = (if (code in 200..299) c.inputStream else c.errorStream)?.bufferedReader()?.use { it.readText() }
      c.disconnect()
      Reply(code, text?.let { runCatching { JSONObject(it) }.getOrNull() })
    } catch (e: Exception) {
      Reply(0, JSONObject().put("message", "No internet. Open the app to respond."))
    }
  }

  fun isAppInForeground(): Boolean {
    val info = ActivityManager.RunningAppProcessInfo()
    ActivityManager.getMyMemoryState(info)
    return info.importance == ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND
  }

  // ---- entry point from the push task (blocking: run off the main thread) ----

  fun sync(ctx: Context) {
    val reply = call(ctx, "GET", "/dispatch/offers")
    if (!reply.ok) return
    val items = reply.body?.optJSONArray("items")
    val offer = if (items != null && items.length() > 0) items.getJSONObject(0) else null
    main.post {
      if (offer == null) { dismiss(ctx); return@post }
      if (isAppInForeground()) return@post
      if (firstTime(ctx, offer.optString("_id"))) { muted = false; ring(ctx, offer) }
      show(ctx, offer, items!!.length())
    }
  }

  /** True once per offer id, also across app restarts, so a later push never rings the same offer again. */
  private fun firstTime(ctx: Context, id: String): Boolean {
    val p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val seen = p.getString("rung", "")!!.split(',').filter { it.isNotBlank() }
    if (id in seen) return false
    p.edit().putString("rung", (seen + id).takeLast(30).joinToString(",")).apply()
    return true
  }

  // ---- ringing notification ----

  private val ringAttributes: AudioAttributes = AudioAttributes.Builder()
    .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
    .build()

  private fun bundledRing(ctx: Context): Uri = Uri.parse("android.resource://${ctx.packageName}/raw/offer_ring")

  private fun ensureChannels(ctx: Context, nm: NotificationManager) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    if (nm.getNotificationChannel(CHANNEL) == null) {
      val ch = NotificationChannel(CHANNEL, "Job offer alerts", NotificationManager.IMPORTANCE_HIGH)
      ch.description = "Rings until you accept or reject a new job offer"
      ch.setSound(bundledRing(ctx), ringAttributes)
      ch.enableVibration(true)
      ch.vibrationPattern = longArrayOf(0, 700, 400, 700, 400, 700)
      ch.lockscreenVisibility = Notification.VISIBILITY_PUBLIC
      nm.createNotificationChannel(ch)
    }
    if (nm.getNotificationChannel(CHANNEL_QUIET) == null) {
      val ch = NotificationChannel(CHANNEL_QUIET, "Job offers (app rings)", NotificationManager.IMPORTANCE_HIGH)
      ch.description = "Shows a new job offer while the app plays the ring itself"
      ch.setSound(null, null)
      ch.enableVibration(false)
      ch.lockscreenVisibility = Notification.VISIBILITY_PUBLIC
      nm.createNotificationChannel(ch)
    }
  }

  /** Loops the ring (the app's current sound file, else the bundled one) at ringer volume and vibrates, until stopped. */
  private fun startPlayer(ctx: Context, untilMs: Long?) {
    stopPlayer()
    val custom = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("ringUri", null)
    val sources = listOfNotNull(custom?.let { Uri.parse(it) }, bundledRing(ctx))
    for (source in sources) {
      val mp = MediaPlayer()
      try {
        mp.setAudioAttributes(ringAttributes)
        mp.setDataSource(ctx, source)
        mp.isLooping = true
        mp.prepare()
        mp.start()
        player = mp
        break
      } catch (_: Exception) {
        mp.release()
      }
    }
    val v = ctx.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
    if (v != null) {
      val pattern = longArrayOf(0, 700, 500, 700, 1500)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) v.vibrate(VibrationEffect.createWaveform(pattern, 0))
      else v.vibrate(pattern, 0)
      vibrating = v
    }
    if (untilMs != null && untilMs > 0) main.postDelayed(stopAtExpiry, untilMs)
  }

  private fun stopPlayer() {
    main.removeCallbacks(stopAtExpiry)
    player?.let { runCatching { it.stop() }; it.release() }
    player = null
    vibrating?.cancel()
    vibrating = null
  }

  private fun ring(ctx: Context, offer: JSONObject) {
    val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    ensureChannels(ctx, nm)
    // with the card allowed the process stays alive while it is on screen, so the app can play the ring itself
    val selfPlayed = canDraw(ctx)
    val sr = offer.optJSONObject("sr") ?: JSONObject()
    val title = if (offer.optInt("priority", 2) == 0) "Job assigned to you" else "New job offer"
    val text = listOf(offer.optString("srNumber"), jobName(sr, offer), sr.optString("city")).filter { it.isNotBlank() }.joinToString(" · ")
    val icon = ctx.resources.getIdentifier("notification_icon", "drawable", ctx.packageName).takeIf { it != 0 } ?: ctx.applicationInfo.icon
    val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) Notification.Builder(ctx, if (selfPlayed) CHANNEL_QUIET else CHANNEL) else Notification.Builder(ctx)
    builder.setSmallIcon(icon)
      .setColor(Color.parseColor("#1456d8"))
      .setContentTitle(title)
      .setContentText(text)
      .setCategory(Notification.CATEGORY_EVENT)
      .setVisibility(Notification.VISIBILITY_PUBLIC)
      .setAutoCancel(true)
      .setContentIntent(openAppIntent(ctx))
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
      builder.setPriority(Notification.PRIORITY_MAX)
      if (!selfPlayed) builder.setSound(bundledRing(ctx)).setVibrate(longArrayOf(0, 700, 400, 700, 400, 700))
    }
    val left = expiresAt(offer)?.let { it - System.currentTimeMillis() }
    if (left != null && left > 0 && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) builder.setTimeoutAfter(left)
    val n = builder.build()
    if (!selfPlayed) n.flags = n.flags or Notification.FLAG_INSISTENT // repeat the sound until it is answered / muted / expires
    try { nm.notify(NOTIFICATION_ID, n) } catch (_: SecurityException) { /* notifications not allowed */ }
    if (selfPlayed) startPlayer(ctx, left)
  }

  private fun stopRinging(ctx: Context) {
    stopPlayer()
    (ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).cancel(NOTIFICATION_ID)
  }

  private fun openAppIntent(ctx: Context): PendingIntent {
    val launch = ctx.packageManager.getLaunchIntentForPackage(ctx.packageName)!!
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED)
    return PendingIntent.getActivity(ctx, 0, launch, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  private fun openApp(ctx: Context, path: String? = null) {
    val intent = if (path != null) Intent(Intent.ACTION_VIEW, Uri.parse("$SCHEME://$path")).setPackage(ctx.packageName)
    else ctx.packageManager.getLaunchIntentForPackage(ctx.packageName) ?: return
    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    try { ctx.startActivity(intent) } catch (_: Exception) { }
  }

  // ---- the card over other apps ----

  fun dismiss(ctx: Context) {
    tick?.let { main.removeCallbacks(it) }
    tick = null
    card?.let { v -> runCatching { (ctx.getSystemService(Context.WINDOW_SERVICE) as WindowManager).removeView(v) } }
    card = null
    offerId = null
    stopRinging(ctx)
  }

  fun canDraw(ctx: Context) = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && Settings.canDrawOverlays(ctx)

  private fun show(ctx: Context, offer: JSONObject, count: Int) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || !canDraw(ctx)) return
    val id = offer.optString("_id")
    if (card != null && offerId == id) return
    card?.let { v -> runCatching { (ctx.getSystemService(Context.WINDOW_SERVICE) as WindowManager).removeView(v) } }
    tick?.let { main.removeCallbacks(it) }
    offerId = id
    val view = build(ctx, offer, count)
    val params = WindowManager.LayoutParams(
      ViewGroup.LayoutParams.MATCH_PARENT,
      ViewGroup.LayoutParams.WRAP_CONTENT,
      WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
      WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
      PixelFormat.TRANSLUCENT
    ).apply { gravity = Gravity.TOP; y = dp(ctx, 28) }
    try {
      (ctx.getSystemService(Context.WINDOW_SERVICE) as WindowManager).addView(view, params)
      card = view
    } catch (_: Exception) {
      card = null
      offerId = null
    }
  }

  private val JOB_TYPES = mapOf(
    "pm" to "PM (servicing)", "breakdown" to "Breakdown repair", "installation" to "Installation",
    "uninstallation" to "Uninstallation", "inspection" to "Inspection", "other" to "Other"
  )

  private fun jobName(sr: JSONObject, offer: JSONObject): String =
    sr.optString("subtypeName").ifBlank { listOf(sr.optString("brand"), sr.optString("model")).filter { it.isNotBlank() }.joinToString(" ") }
      .ifBlank { offer.optString("srNumber") }

  private fun parseDate(iso: String?): Long? {
    if (iso.isNullOrBlank()) return null
    for (pattern in listOf("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", "yyyy-MM-dd'T'HH:mm:ss'Z'")) {
      val f = SimpleDateFormat(pattern, Locale.US).apply { timeZone = TimeZone.getTimeZone("UTC") }
      runCatching { return f.parse(iso)!!.time }
    }
    return null
  }

  private fun expiresAt(offer: JSONObject) = parseDate(offer.optString("expiresAt"))

  private fun slotText(sr: JSONObject): String? = when (sr.optString("slot")) {
    "urgent" -> "Urgent"
    "same_day" -> "Today"
    "scheduled" -> parseDate(sr.optString("scheduledAt"))?.let { SimpleDateFormat("d MMM, h:mm a", Locale("en", "IN")).format(Date(it)) } ?: "Scheduled"
    else -> null
  }

  private fun dp(ctx: Context, v: Int) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), ctx.resources.displayMetrics).toInt()

  private fun rounded(ctx: Context, color: Int, radius: Int, stroke: Int? = null) = GradientDrawable().apply {
    setColor(color)
    cornerRadius = dp(ctx, radius).toFloat()
    stroke?.let { setStroke(dp(ctx, 1), it) }
  }

  private fun text(ctx: Context, value: String, sp: Float, color: Int, bold: Boolean = false, lines: Int = 1) = TextView(ctx).apply {
    text = value
    setTextSize(TypedValue.COMPLEX_UNIT_SP, sp)
    setTextColor(color)
    if (bold) typeface = Typeface.DEFAULT_BOLD
    maxLines = lines
    ellipsize = TextUtils.TruncateAt.END
  }

  private fun build(ctx: Context, offer: JSONObject, count: Int): View {
    val sr = offer.optJSONObject("sr") ?: JSONObject()
    val urgent = sr.optString("slot") == "urgent" || sr.optString("priority") == "Urgent"
    val accent = Color.parseColor(if (urgent) "#d92d20" else "#1456d8")
    val ink = Color.parseColor("#0b1324")
    val grey = Color.parseColor("#5d667a")
    val hold = offer.optJSONObject("hold")
    val holdDue = hold != null && hold.optDouble("amount", 0.0) > 0 && !hold.optBoolean("paid", false)

    val root = FrameLayout(ctx).apply { setPadding(dp(ctx, 12), 0, dp(ctx, 12), 0) }
    val box = LinearLayout(ctx).apply {
      orientation = LinearLayout.VERTICAL
      background = rounded(ctx, Color.WHITE, 22)
      clipToOutline = true
      elevation = dp(ctx, 14).toFloat()
    }
    root.addView(box, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))

    // header: label, mute, countdown
    val header = LinearLayout(ctx).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER_VERTICAL
      setBackgroundColor(accent)
      setPadding(dp(ctx, 18), dp(ctx, 12), dp(ctx, 12), dp(ctx, 12))
    }
    val label = if (offer.optInt("priority", 2) == 0) "JOB ASSIGNED TO YOU" else if (urgent) "URGENT JOB OFFER" else "NEW JOB OFFER"
    header.addView(text(ctx, label, 15f, Color.WHITE, true), LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
    val mute = text(ctx, if (muted) "🔕 Muted" else "🔔 Mute", 13f, Color.WHITE, true).apply {
      background = rounded(ctx, Color.argb(46, 255, 255, 255), 14)
      setPadding(dp(ctx, 10), dp(ctx, 5), dp(ctx, 10), dp(ctx, 5))
      setOnClickListener {
        this@OfferOverlay.muted = true
        stopRinging(ctx)
        text = "🔕 Muted"
      }
    }
    header.addView(mute)
    val timer = text(ctx, "", 15f, Color.WHITE, true).apply {
      background = rounded(ctx, Color.argb(46, 0, 0, 0), 14)
      setPadding(dp(ctx, 10), dp(ctx, 5), dp(ctx, 10), dp(ctx, 5))
    }
    header.addView(timer, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { leftMargin = dp(ctx, 8) })
    box.addView(header)

    // body
    val body = LinearLayout(ctx).apply {
      orientation = LinearLayout.VERTICAL
      setPadding(dp(ctx, 18), dp(ctx, 14), dp(ctx, 18), dp(ctx, 16))
    }
    val top = LinearLayout(ctx).apply { orientation = LinearLayout.HORIZONTAL }
    val left = LinearLayout(ctx).apply { orientation = LinearLayout.VERTICAL }
    left.addView(text(ctx, jobName(sr, offer), 21f, ink, true, 2))
    val sub = listOf(offer.optString("srNumber"), JOB_TYPES[sr.optString("jobType")] ?: "").filter { it.isNotBlank() }.joinToString(" · ")
    left.addView(text(ctx, sub, 13f, grey))
    top.addView(left, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
    val right = LinearLayout(ctx).apply { orientation = LinearLayout.VERTICAL; gravity = Gravity.END }
    if (offer.has("distanceKm") && !offer.isNull("distanceKm")) {
      right.addView(text(ctx, String.format(Locale.US, "%.1f km away", offer.optDouble("distanceKm")), 13f, grey, true))
    }
    slotText(sr)?.let { slot ->
      right.addView(text(ctx, slot, 12.5f, Color.parseColor(if (urgent) "#b42318" else "#b45309"), true).apply {
        background = rounded(ctx, Color.parseColor(if (urgent) "#fef3f2" else "#fff7e6"), 12)
        setPadding(dp(ctx, 10), dp(ctx, 4), dp(ctx, 10), dp(ctx, 4))
      }, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(ctx, 6) })
    }
    top.addView(right)
    body.addView(top)

    val place = listOf(sr.optString("address"), sr.optString("city")).filter { it.isNotBlank() }.distinct().joinToString(", ")
    if (place.isNotBlank()) {
      body.addView(text(ctx, "📍  $place", 15f, ink, false, 2), LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(ctx, 12) })
    }
    sr.optString("issue").takeIf { it.isNotBlank() }?.let {
      body.addView(text(ctx, it, 13.5f, grey, false, 2), LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(ctx, 6) })
    }
    if (holdDue) {
      body.addView(text(ctx, "Urgent job: pay the ₹${hold!!.optInt("amount")} hold in the app to accept", 12.5f, Color.parseColor("#b45309"), true, 2).apply {
        background = rounded(ctx, Color.parseColor("#fff7e6"), 10)
        setPadding(dp(ctx, 10), dp(ctx, 6), dp(ctx, 10), dp(ctx, 6))
      }, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(ctx, 10) })
    }
    if (count > 1) body.addView(text(ctx, "+${count - 1} more offer${if (count > 2) "s" else ""} waiting", 12.5f, accent, true), LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(ctx, 6) })
    val error = text(ctx, "", 13f, Color.parseColor("#d92d20"), true, 3).apply { visibility = View.GONE }
    body.addView(error, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(ctx, 8) })

    // buttons
    val buttons = LinearLayout(ctx).apply { orientation = LinearLayout.HORIZONTAL }
    val reject = text(ctx, "Reject", 18f, ink, true).apply {
      gravity = Gravity.CENTER
      background = rounded(ctx, Color.WHITE, 16, Color.parseColor("#d0d5dd"))
    }
    val accept = text(ctx, if (holdDue) "Open to accept" else "Accept", 18f, Color.WHITE, true).apply {
      gravity = Gravity.CENTER
      background = rounded(ctx, accent, 16)
    }
    buttons.addView(reject, LinearLayout.LayoutParams(0, dp(ctx, 54), 1f))
    buttons.addView(accept, LinearLayout.LayoutParams(0, dp(ctx, 54), 1.5f).apply { leftMargin = dp(ctx, 12) })
    body.addView(buttons, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(ctx, 14) })
    box.addView(body)

    val id = offer.optString("_id")
    var openOnAccept = holdDue
    fun busy(on: Boolean, label: String? = null) {
      reject.isEnabled = !on; accept.isEnabled = !on
      reject.alpha = if (on) 0.5f else 1f; accept.alpha = if (on) 0.6f else 1f
      label?.let { accept.text = it }
    }
    fun fail(message: String, gone: Boolean) {
      if (gone) { dismiss(ctx); thread { sync(ctx) }; return }
      error.text = message
      error.visibility = View.VISIBLE
      openOnAccept = true
      busy(false, "Open app")
    }
    val gone = Regex("already accepted|no longer available|expired|not found", RegexOption.IGNORE_CASE)

    accept.setOnClickListener {
      if (openOnAccept) { dismiss(ctx); openApp(ctx); return@setOnClickListener }
      stopRinging(ctx)
      busy(true, "Accepting…")
      thread {
        val r = call(ctx, "POST", "/dispatch/offers/$id/accept", JSONObject())
        main.post {
          if (r.ok) { dismiss(ctx); openApp(ctx, "jobs/${offer.optString("serviceRequestId")}") }
          else fail(r.message, gone.containsMatchIn(r.message))
        }
      }
    }
    reject.setOnClickListener {
      stopRinging(ctx)
      busy(true)
      reject.text = "Rejecting…"
      thread {
        val r = call(ctx, "POST", "/dispatch/offers/$id/reject", JSONObject().put("reason", "Declined by engineer"))
        main.post {
          if (r.ok || gone.containsMatchIn(r.message)) { dismiss(ctx); thread { sync(ctx) } }
          else { reject.text = "Reject"; fail(r.message, false) }
        }
      }
    }
    // tapping the card (not a button) opens the app on the offer
    box.setOnClickListener { dismiss(ctx); openApp(ctx) }

    val ends = expiresAt(offer)
    val runnable = object : Runnable {
      override fun run() {
        if (ends == null) { timer.visibility = View.GONE; return }
        val s = ((ends - System.currentTimeMillis()) / 1000).coerceAtLeast(0)
        timer.text = if (s >= 60) String.format(Locale.US, "%d:%02d", s / 60, s % 60) else "${s}s"
        if (s <= 0L) { dismiss(ctx); return }
        main.postDelayed(this, 1000)
      }
    }
    tick = runnable
    runnable.run()
    return root
  }

  // ---- in-app ring at full volume ----

  fun raiseVolume(ctx: Context) {
    val am = ctx.getSystemService(Context.AUDIO_SERVICE) as AudioManager
    if (savedMusicVolume < 0) savedMusicVolume = am.getStreamVolume(AudioManager.STREAM_MUSIC)
    runCatching { am.setStreamVolume(AudioManager.STREAM_MUSIC, am.getStreamMaxVolume(AudioManager.STREAM_MUSIC), 0) }
  }

  fun restoreVolume(ctx: Context) {
    if (savedMusicVolume < 0) return
    val am = ctx.getSystemService(Context.AUDIO_SERVICE) as AudioManager
    runCatching { am.setStreamVolume(AudioManager.STREAM_MUSIC, savedMusicVolume, 0) }
    savedMusicVolume = -1
  }
}
