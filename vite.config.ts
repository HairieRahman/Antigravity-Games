import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Relative base path ('./') ensures static deployments (Netlify, subpaths, GH Pages) resolve all assets cleanly.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 750,
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three'],
          r3f: ['@react-three/fiber', '@react-three/drei'],
          postfx: ['@react-three/postprocessing', 'postprocessing'],
          supabase: ['@supabase/supabase-js'],
        },
      },
    },
  },
});
