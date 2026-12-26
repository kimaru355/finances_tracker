const { withProjectBuildGradle } = require('expo/config-plugins');

const MARK = '// Long paths on Windows';
const BLOCK = `${MARK}
if (System.getProperty('os.name').toLowerCase().contains('windows')) {
  subprojects { module ->
    ['com.android.application', 'com.android.library'].each { id ->
      module.plugins.withId(id) { module.android.externalNativeBuild.cmake.version = '3.31.6' }
    }
  }
}
`;

/**
 * The default CMake ships a ninja that fails on paths over 260 characters, which React Native's C++
 * build easily reaches. Version 3.31.6 handles them. Other systems keep the default.
 */
module.exports = (config) =>
  withProjectBuildGradle(config, (mod) => {
    if (mod.modResults.contents.includes(MARK)) return mod;
    // Expo's root plugin evaluates the modules, so this has to be in place before it.
    const at = mod.modResults.contents.search(/^apply plugin:/m);
    if (at < 0) throw new Error('with-windows-long-paths: no "apply plugin" line in android/build.gradle');
    mod.modResults.contents = `${mod.modResults.contents.slice(0, at)}${BLOCK}\n${mod.modResults.contents.slice(at)}`;
    return mod;
  });
