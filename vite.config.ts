import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './', // 하위 경로에 올려도 동작하도록 상대 경로로 빌드
  plugins: [react()],
  test: { include: ['src/**/*.test.ts'] },
});
