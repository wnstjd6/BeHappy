package app.behappy.icons

import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ShortcutInfo
import android.content.pm.ShortcutManager
import android.graphics.BitmapFactory
import android.graphics.drawable.Icon
import android.media.ThumbnailUtils
import android.net.Uri
import android.os.Build
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class BeHappyIconsModule : Module() {
  private val names = listOf("AppIcon", "NightIcon", "PhotoIcon")

  override fun definition() = ModuleDefinition {
    Name("BeHappyIcons")

    AsyncFunction("pinPhoto") { uri: String, title: String ->
      check(Build.VERSION.SDK_INT >= 26) { "이 Android 버전은 홈 화면 바로가기를 지원하지 않아요." }
      val context = requireNotNull(appContext.reactContext)
      val manager = requireNotNull(context.getSystemService(ShortcutManager::class.java))
      check(manager.isRequestPinShortcutSupported) { "현재 홈 화면 앱은 사진 바로가기를 지원하지 않아요." }
      val path = requireNotNull(Uri.parse(uri).path)
      val size = minOf(manager.iconMaxWidth, manager.iconMaxHeight).coerceIn(1, 256)
      val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
      BitmapFactory.decodeFile(path, bounds)
      check(bounds.outWidth > 0 && bounds.outHeight > 0) { "이 사진을 읽을 수 없어요." }
      val options = BitmapFactory.Options().apply { inSampleSize = 1 }
      while (maxOf(bounds.outWidth, bounds.outHeight) / options.inSampleSize > size * 2) {
        options.inSampleSize *= 2
      }
      val bitmap = requireNotNull(BitmapFactory.decodeFile(path, options)) { "사진을 불러올 수 없어요." }
      val icon = ThumbnailUtils.extractThumbnail(bitmap, size, size, ThumbnailUtils.OPTIONS_RECYCLE_INPUT)
      val intent = Intent(Intent.ACTION_VIEW, Uri.parse("behappy:///"))
        .setClassName(context.packageName, context.packageName + ".MainActivity")
      val id = "behappy-couple-photo"
      val shortcut = ShortcutInfo.Builder(context, id)
        .setShortLabel(title.ifBlank { "BeHappy" })
        .setIntent(intent)
        .setIcon(Icon.createWithBitmap(icon))
        .build()
      if (manager.pinnedShortcuts.any { it.id == id }) {
        check(manager.updateShortcuts(listOf(shortcut))) { "바로가기를 잠시 후 다시 변경해 주세요." }
        "updated"
      } else {
        check(manager.requestPinShortcut(shortcut, null)) { "홈 화면 추가 요청을 열 수 없어요." }
        "requested"
      }
    }

    AsyncFunction("current") {
      val context = requireNotNull(appContext.reactContext)
      names.firstOrNull { name ->
        val component = ComponentName(context.packageName, context.packageName + ".launcher." + name)
        context.packageManager.getComponentEnabledSetting(component) == PackageManager.COMPONENT_ENABLED_STATE_ENABLED
      } ?: "AppIcon"
    }

    AsyncFunction("select") { selected: String ->
      require(selected in names)
      val context = requireNotNull(appContext.reactContext)
      val manager = context.packageManager
      val changes = (listOf(selected) + (names - selected)).map { name ->
        val component = ComponentName(context.packageName, context.packageName + ".launcher." + name)
        val state = if (name == selected) PackageManager.COMPONENT_ENABLED_STATE_ENABLED else PackageManager.COMPONENT_ENABLED_STATE_DISABLED
        component to state
      }
      if (Build.VERSION.SDK_INT >= 33) {
        manager.setComponentEnabledSettings(changes.map { (component, state) ->
          PackageManager.ComponentEnabledSetting(component, state, PackageManager.DONT_KILL_APP)
        })
      } else {
        changes.forEach { (component, state) ->
          manager.setComponentEnabledSetting(component, state, PackageManager.DONT_KILL_APP)
        }
      }
      selected
    }
  }
}
