import react from '@vitejs/plugin-react';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  // http 모드: 관리 API와 같은 출처처럼 보이도록 /api를 넘긴다. Origin 헤더는 브라우저 값을 그대로 둔다
  // (관리 API가 허용 출처와 비교한다).
  const proxyTarget = env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:8081';
  return {
    plugins: [react()],
    server: { port: 5173, proxy: { '/api': { target: proxyTarget } } },
    preview: { proxy: { '/api': { target: proxyTarget } } },
    test: { environment: 'node', include: ['src/**/*.test.ts'] },
  };
});
