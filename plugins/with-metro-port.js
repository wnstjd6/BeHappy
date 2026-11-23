const { withAppDelegate, withXcodeProject } = require("expo/config-plugins");

module.exports = function withMetroPort(config) {
  const port = config.ios.infoPlist.RCTMetroPort;
  config = withXcodeProject(config, (mod) => {
    for (const row of Object.values(
      mod.modResults.pbxXCBuildConfigurationSection(),
    )) {
      if (row.buildSettings?.INFOPLIST_FILE)
        row.buildSettings.RCT_METRO_PORT = port;
    }
    return mod;
  });
  return withAppDelegate(config, (mod) => {
    const anchor = "return RCTBundleURLProvider.sharedSettings().jsBundleURL(";
    const assignment = `RCTBundleURLProvider.sharedSettings().jsLocation = "\\(host):${port}"`;
    if (mod.modResults.contents.includes(assignment)) return mod;
    if (!mod.modResults.contents.includes(anchor))
      throw Error("Expo debug bundle provider not found");
    mod.modResults.contents = mod.modResults.contents.replace(
      anchor,
      [
        "#if targetEnvironment(simulator)",
        '    let host = "127.0.0.1"',
        "    #else",
        '    let host = Bundle.main.path(forResource: "ip", ofType: "txt").flatMap { try? String(contentsOfFile: $0, encoding: .utf8) }?.trimmingCharacters(in: .whitespacesAndNewlines) ?? "localhost"',
        "    #endif",
        "    " + assignment,
        "    " + anchor,
      ].join("\n"),
    );
    return mod;
  });
};
