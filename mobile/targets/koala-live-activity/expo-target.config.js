/** @type {import('@bacons/apple-targets/app.plugin').Config} */
module.exports = {
  type: "widget",
  name: "KoalaLiveGameWidget",
  displayName: "Koala Live",
  bundleIdentifier: ".liveactivity",
  frameworks: ["SwiftUI", "WidgetKit", "ActivityKit"],
  deploymentTarget: "16.2",
  colors: {
    $accent: "#F5B800",
    $widgetBackground: "#211F1C",
  },
};
