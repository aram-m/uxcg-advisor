import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  optimizeDeps: {
    exclude: ['@browser-ai/transformers-js', '@huggingface/transformers', 'onnxruntime-web'],
  },
  worker: {
    format: 'es',
  },
});
