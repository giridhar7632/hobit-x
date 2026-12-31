// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'supabase/functions/*'],
  },
  {
    files: ['app/**', 'components/**', 'context/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'react-native',
              importNames: ['useColorScheme'],
              message:
                "Use useColorScheme from '@/hooks/use-color-scheme' so the theme chosen in Profile applies.",
            },
          ],
        },
      ],
    },
  },
]);
