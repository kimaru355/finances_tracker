// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'android/*', 'modules/*/android/*'],
  },
  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: {
      // Screens read the clock as they draw, so "today" is right after the app has been away. See useCatchUp in src/app/_layout.tsx.
      'react-hooks/purity': 'off',
      // TypeScript already checks this, and the rule misreads expo-notifications' exports.
      'import/namespace': 'off',
    },
  },
]);
