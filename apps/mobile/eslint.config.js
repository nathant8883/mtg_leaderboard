// https://docs.expo.dev/guides/using-eslint/
const path = require('path');
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*'],
  },
  {
    // In the npm workspace eslint-plugin-import is hoisted to the root but the
    // TypeScript resolver isn't, so reference the resolver by path.
    settings: {
      'import/resolver': {
        [require.resolve('eslint-import-resolver-typescript')]: {
          project: path.join(__dirname, 'tsconfig.json'),
        },
      },
    },
  },
]);
