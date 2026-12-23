import js from '@eslint/js';
import tseslint from 'typescript-eslint';

const browserGlobals = [
  'window', 'document', 'navigator', 'location', 'localStorage', 'performance',
  'requestAnimationFrame', 'setTimeout', 'setInterval', 'fetch',
].map((name) => ({ name, message: 'The inside of the hexagon does no I/O. Go through a port.' }));

/** Forbid importing from the given layers. */
const mayNotImport = (...layers) => ({
  'no-restricted-imports': ['error', {
    patterns: [{
      group: layers.map((layer) => `**/${layer}/**`),
      message: 'Dependencies point inwards: adapters -> app -> ports -> core.',
    }],
  }],
  'no-restricted-globals': ['error', ...browserGlobals],
});

export default tseslint.config(
  { ignores: ['dist/**', 'node_modules/**', 'test-results/**', 'playwright-report/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  { files: ['src/core/**/*.ts'], rules: mayNotImport('ports', 'app', 'adapters', 'content') },
  { files: ['src/content/**/*.ts'], rules: mayNotImport('ports', 'app', 'adapters') },
  { files: ['src/ports/**/*.ts'], rules: mayNotImport('app', 'adapters', 'content') },
  { files: ['src/app/**/*.ts'], rules: mayNotImport('adapters', 'content') },
  {
    files: ['src/**/*.ts'],
    ignores: ['src/adapters/time/**'],
    rules: {
      'no-restricted-properties': ['error',
        { object: 'Math', property: 'random', message: 'Rules use the seed, effects use chance() from adapters/time.' },
        { object: 'Date', property: 'now', message: 'Time arrives as an argument.' },
      ],
    },
  },
  // three.js' shader language has no usable types, so those files opt out, with a reason.
  { files: ['src/adapters/world/**/*.ts'], rules: { '@typescript-eslint/ban-ts-comment': ['error', { 'ts-nocheck': 'allow-with-description' }], '@typescript-eslint/no-unused-expressions': 'off' } },
);
