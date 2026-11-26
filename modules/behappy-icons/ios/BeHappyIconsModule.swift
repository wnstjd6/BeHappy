import ExpoModulesCore
import UIKit

public final class BeHappyIconsModule: Module {
  public func definition() -> ModuleDefinition {
    Name("BeHappyIcons")

    AsyncFunction("current") { () -> String in
      UIApplication.shared.alternateIconName ?? "AppIcon"
    }.runOnQueue(.main)

    AsyncFunction("select") { (name: String, promise: Promise) in
      guard ["AppIcon", "NightIcon", "PhotoIcon"].contains(name),
            UIApplication.shared.supportsAlternateIcons else {
        promise.reject("ERR_ICON_UNAVAILABLE", "이 기기에서 아이콘을 변경할 수 없습니다.")
        return
      }
      let alternate: String? = name == "AppIcon" ? nil : name
      if alternate == UIApplication.shared.alternateIconName {
        promise.resolve(name)
        return
      }
      UIApplication.shared.setAlternateIconName(alternate) { error in
        if let error {
          promise.reject("ERR_ICON_CHANGE", error.localizedDescription)
        } else {
          promise.resolve(name)
        }
      }
    }.runOnQueue(.main)
  }
}
