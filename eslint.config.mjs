import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: [
      'dist/**/*',
      'dev-dist/**/*',
      'node_modules/**/*',
      'src/**/*',
      'server/**/*',
      'server.ts',
      '*.ts',
      '*.tsx',
      '*.js',
      '*.mjs',
      '*.json',
    ],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
