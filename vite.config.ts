/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  test: {
    // @material/material-color-utilities 0.4.0 publie un import sans extension :
    // on le fait transformer par Vite au lieu de le laisser au chargeur ESM de Node.
    server: { deps: { inline: ['@material/material-color-utilities'] } },
  },
})
