import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 5000,
    headers: {
      'Cache-Control': 'no-store',
    },
  },
  define: {
    'import.meta.env.VITE_ANTHROPIC_KEY': JSON.stringify(process.env.ANTHROPIC_API_KEY),
  },
})
