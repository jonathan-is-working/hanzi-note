/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  test: {
    // @material/material-color-utilities 0.4.0 ships an extensionless import:
    // let Vite transform it instead of Node's ESM loader.
    server: { deps: { inline: ['@material/material-color-utilities'] } },
  },
})
