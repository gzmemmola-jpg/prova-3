import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  // Carica le variabili d'ambiente dal file .env locale
  const env = loadEnv(mode, (process as any).cwd(), '');
  
  return {
    plugins: [react()],
    // Base path relativo per assicurare che gli asset vengano trovati su Netlify
    base: './', 
    server: {
      host: true
    },
    build: {
      outDir: 'dist',
      sourcemap: false,
      emptyOutDir: true
    },
    define: {
      // Sostituzione sicura della chiave API nel codice compilato
      'process.env.API_KEY': JSON.stringify(env.API_KEY)
    }
  };
});