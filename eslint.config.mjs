import js from '@eslint/js';
import tseslint from 'typescript-eslint';
export default [
  { ignores:['dist/**','node_modules/**','.venv/**','evidence/**','coverage/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files:['src/core/**/*.ts'],
    rules:{
      'no-restricted-imports':['error',{
        patterns:[{group:['react','react-dom','echarts','node:*','../**'],message:'Core has no UI, Node or later-domain dependencies.'}]
      }],
      'no-restricted-globals':['error','window','document','navigator','localStorage','fetch','Worker','XMLHttpRequest'],
      '@typescript-eslint/no-explicit-any':'error'
    }
  },
  {
    files:['**/*.mjs'],
    languageOptions:{globals:{process:'readonly',console:'readonly',Buffer:'readonly',URL:'readonly'}},
  },
  {files:['**/*.ts'],rules:{'no-undef':'off'}},
];
