import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'workers/**/*']
  },
  firebaseRulesPlugin.configs['flat/recommended']
];
