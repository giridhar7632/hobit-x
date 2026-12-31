const { withAppBuildGradle, withGradleProperties } = require('@expo/config-plugins');

/** Only 64-bit ARM: every phone sold in recent years, and a much smaller APK. */
const ABIS = ['arm64-v8a'];

module.exports = function withAndroidAbiFilters(config) {
  // Which ABIs React Native compiles native code for.
  config = withGradleProperties(config, (config) => {
    config.modResults = config.modResults.filter(
      (item) => !(item.type === 'property' && item.key === 'reactNativeArchitectures')
    );
    config.modResults.push({ type: 'property', key: 'reactNativeArchitectures', value: ABIS.join(',') });
    return config;
  });

  // Which ABIs get packaged (drops prebuilt .so files from dependencies for other ABIs).
  return withAppBuildGradle(config, (config) => {
    if (config.modResults.language === 'groovy' && !config.modResults.contents.includes('abiFilters')) {
      config.modResults.contents = config.modResults.contents.replace(
        /defaultConfig\s*\{/,
        `defaultConfig {
        ndk {
            abiFilters ${ABIS.map((a) => `"${a}"`).join(', ')}
        }`
      );
    }
    return config;
  });
};
