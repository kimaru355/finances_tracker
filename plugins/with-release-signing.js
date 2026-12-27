const { withAppBuildGradle } = require('expo/config-plugins');

const SIGNING = `
        release {
            // The key is kept outside the project. See "Release a version" in README.md.
            def folder = System.getenv('FINANCE_TRACKER_KEYS') ?: "\${System.getProperty('user.home')}/keystores/finance-tracker"
            def details = new File(folder, 'keystore.properties')
            if (details.exists()) {
                def key = new Properties()
                details.withInputStream { key.load(it) }
                storeFile new File(folder, key.getProperty('storeFile'))
                storePassword key.getProperty('storePassword')
                keyAlias key.getProperty('keyAlias')
                keyPassword key.getProperty('keyPassword')
            }
        }`;

/**
 * Signs release builds with the app's own key. Without the key, for example on someone else's computer, they fall
 * back to the debug key, and scripts/build-site.mjs refuses to publish them.
 */
module.exports = (config) =>
  withAppBuildGradle(config, (mod) => {
    const before = mod.modResults.contents;
    if (before.includes('FINANCE_TRACKER_KEYS')) return mod;
    const after = before
      .replace(/(signingConfigs \{\s*debug \{[^}]*\})/, (debug) => debug + SIGNING)
      .replace(/(buildTypes \{[\s\S]*?release \{[\s\S]*?signingConfig )signingConfigs\.debug/, '$1signingConfigs.release.storeFile ? signingConfigs.release : signingConfigs.debug');
    if (!after.includes('FINANCE_TRACKER_KEYS') || !after.includes('? signingConfigs.release'))
      throw new Error('with-release-signing: android/app/build.gradle no longer has the expected signing blocks');
    mod.modResults.contents = after;
    return mod;
  });
