import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
  server: {
    port: 5173,
    proxy: {
      '/socket.io': {
        target: 'http://localhost:3000',
        ws: true,
      },
      '/peerjs': {
        target: 'http://localhost:3000',
        ws: true,
      },
      '/debug': {
        target: 'http://localhost:3000',
      },
    },
  },
});
