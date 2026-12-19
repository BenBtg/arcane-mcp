import eslint from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist/**', 'coverage/**', 'node_modules/**', 'src/arcane/generated.ts', 'src/arcane/manifest.ts'] },
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
);
