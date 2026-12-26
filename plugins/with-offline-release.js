const { withDangerousMod } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

/**
 * Release builds have no internet access (see `blockedPermissions` in app.json), so messages cannot
 * leave the phone. Debug builds still need it to load JavaScript from the development server.
 */
module.exports = (config) =>
  withDangerousMod(config, [
    'android',
    (mod) => {
      for (const variant of ['debug', 'debugOptimized']) {
        const file = path.join(mod.modRequest.platformProjectRoot, 'app/src', variant, 'AndroidManifest.xml');
        if (!fs.existsSync(file)) continue;
        const manifest = fs.readFileSync(file, 'utf8');
        if (manifest.includes('android.permission.INTERNET')) continue;
        fs.writeFileSync(
          file,
          manifest.replace(/(<manifest[^>]*>)/, '$1\n    <uses-permission android:name="android.permission.INTERNET"/>'),
        );
      }
      return mod;
    },
  ]);
