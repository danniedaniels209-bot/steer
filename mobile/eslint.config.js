const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  { ignores: ['dist/**', 'coverage/**', '.expo/**'] },
  { files: ['scripts/**/*.cjs'], languageOptions: { globals: { __dirname: 'readonly' } } },
  { files: ['**/__tests__/**'], languageOptions: { globals: {
    describe: 'readonly', it: 'readonly', test: 'readonly', expect: 'readonly',
    jest: 'readonly', beforeEach: 'readonly', afterEach: 'readonly',
  } }, rules: {
    // Tests clear the module registry and require a module again to get a fresh copy; an import cannot do that.
    '@typescript-eslint/no-require-imports': 'off',
  } },
]);
