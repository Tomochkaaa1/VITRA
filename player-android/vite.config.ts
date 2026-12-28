import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  root:'player-android/ui',
  publicDir:'../../public',
  plugins:[react(),tailwindcss()],
  build:{target:'es2022', outDir:'../build/assets', emptyOutDir:true},
})
