import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import globals from 'globals';
import ts from 'typescript-eslint';

// Dependencies only point inwards: adapters → application → domain.
const forbid = (files, patterns, message) => ({
  files,
  ignores: ['**/*.test.ts'],
  rules: { 'no-restricted-imports': ['error', { patterns: [{ group: patterns, message }] }] },
});

export default ts.config(
  { ignores: ['dist', 'node_modules', 'tiles', 'photos', 'public'] },
  js.configs.recommended,
  ...ts.configs.recommended,
  prettier,
  { languageOptions: { globals: { ...globals.browser, ...globals.node } } },
  {
    files: ['tools/service-worker.js'],
    languageOptions: { globals: { ...globals.serviceworker, __FILES__: 'readonly', __MAP__: 'readonly' } },
  },
  {
    // Passing a method around on its own loses its object, which only fails once someone clicks it.
    files: ['src/**/*.ts', 'tools/**/*.ts'],
    ignores: ['**/*.test.ts'],
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    rules: {
      '@typescript-eslint/unbound-method': 'error',
      '@typescript-eslint/no-floating-promises': 'error',
    },
  },
  forbid(
    ['src/domain/**'],
    ['**/application/**', '**/adapters/**', '**/data/**', 'three', 'three/*'],
    'The domain must not depend on outer layers or libraries.',
  ),
  forbid(
    ['src/application/**'],
    ['**/adapters/**', 'three', 'three/*'],
    'Use cases talk to the outside through ports.',
  ),
  forbid(
    ['src/adapters/ui/**'],
    ['**/adapters/three/**', '**/adapters/storage/**', 'three', 'three/*'],
    'The interface only knows the ports.',
  ),
);
