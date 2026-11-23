const {
  AndroidConfig,
  IOSConfig,
  withAndroidManifest,
  withDangerousMod,
  withXcodeProject,
} = require("expo/config-plugins");
const fs = require("node:fs/promises");
const path = require("node:path");

const icons = { AppIcon: "letter", NightIcon: "night", PhotoIcon: "photos" };
const alternates = Object.keys(icons).filter((name) => name !== "AppIcon");
const image = (root, key) =>
  path.join(root, "assets", "icons", icons[key] + ".png");

module.exports = function withHomeIcons(config) {
  config = withXcodeProject(config, (mod) => {
    for (const row of Object.values(
      mod.modResults.pbxXCBuildConfigurationSection(),
    )) {
      const settings = row.buildSettings;
      if (settings?.ASSETCATALOG_COMPILER_APPICON_NAME) {
        settings.ASSETCATALOG_COMPILER_ALTERNATE_APPICON_NAMES =
          '"' + alternates.join(" ") + '"';
      }
    }
    return mod;
  });
  config = withDangerousMod(config, [
    "ios",
    async (mod) => {
      const root = mod.modRequest.projectRoot;
      const project = IOSConfig.XcodeUtils.getProjectName(root);
      for (const name of alternates) {
        const dir = path.join(
          mod.modRequest.platformProjectRoot,
          project,
          "Images.xcassets",
          name + ".appiconset",
        );
        await fs.mkdir(dir, { recursive: true });
        await fs.copyFile(image(root, name), path.join(dir, "icon.png"));
        await fs.writeFile(
          path.join(dir, "Contents.json"),
          JSON.stringify(
            {
              images: [
                {
                  idiom: "universal",
                  platform: "ios",
                  size: "1024x1024",
                  filename: "icon.png",
                },
              ],
              info: { author: "xcode", version: 1 },
            },
            null,
            2,
          ),
        );
      }
      return mod;
    },
  ]);
  config = withAndroidManifest(config, (mod) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(
      mod.modResults,
    );
    const activity = AndroidConfig.Manifest.getMainActivityOrThrow(
      mod.modResults,
    );
    const filters = activity["intent-filter"] ?? [];
    const hasLauncher = (filter) =>
      filter.category?.some(
        (c) => c.$["android:name"] === "android.intent.category.LAUNCHER",
      );
    const launcher = filters.filter(hasLauncher);
    const existing = app["activity-alias"] ?? [];
    if (
      !launcher.length &&
      existing.some((a) => a.$["android:name"] === ".launcher.AppIcon")
    )
      return mod;
    if (!launcher.length) throw Error("Missing launcher intent filter");
    activity["intent-filter"] = filters.filter((f) => !hasLauncher(f));
    app["activity-alias"] = [
      ...existing.filter(
        (a) =>
          !Object.keys(icons).some(
            (n) => a.$["android:name"] === ".launcher." + n,
          ),
      ),
      ...Object.entries(icons).map(([name, asset]) => ({
        $: {
          "android:name": ".launcher." + name,
          "android:targetActivity": activity.$["android:name"],
          "android:enabled": String(name === "AppIcon"),
          "android:exported": "true",
          "android:icon": "@mipmap/behappy_" + asset,
        },
        "intent-filter": launcher,
      })),
    ];
    return mod;
  });
  return withDangerousMod(config, [
    "android",
    async (mod) => {
      const dest = path.join(
        mod.modRequest.platformProjectRoot,
        "app/src/main/res/mipmap-nodpi",
      );
      await fs.mkdir(dest, { recursive: true });
      for (const [name, asset] of Object.entries(icons))
        await fs.copyFile(
          image(mod.modRequest.projectRoot, name),
          path.join(dest, "behappy_" + asset + ".png"),
        );
      return mod;
    },
  ]);
};
