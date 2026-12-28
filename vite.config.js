import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';

// base relativa: funziona anche in una sottocartella, come su GitHub Pages
export default defineConfig({base: './', plugins: [react()]});
