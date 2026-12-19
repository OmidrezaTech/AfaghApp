const { withMainApplication } = require("expo/config-plugins");

module.exports = function withPersianRtl(config) {
  return withMainApplication(config, (result) => {
    const marker = "// Set the app layout direction before React Native starts.";
    const source = result.modResults.contents;
    if (source.includes(marker)) return result;

    const onCreate = /(^[ \t]*)super\.onCreate\(\)[ \t]*$/m;
    if (result.modResults.language !== "kt" || !onCreate.test(source)) {
      throw new Error("Could not configure Persian RTL in the Android application startup.");
    }

    result.modResults.contents = source.replace(onCreate, (line, indent) => [
      line,
      indent + marker,
      indent + "val afaghDirection = com.facebook.react.modules.i18nmanager.I18nUtil.instance",
      indent + "afaghDirection.allowRTL(this, true)",
      indent + "afaghDirection.forceRTL(this, true)",
    ].join("\n"));
    return result;
  });
};
