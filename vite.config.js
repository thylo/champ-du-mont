import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig, loadEnv } from 'vite'

// A wrong value would silently put the reference in the structured field of the QR code
const REFERENCE_FIELDS = ['structured', 'free']

export default defineConfig(({ mode }) => {
  const { VITE_REFERENCE_FIELD = 'structured' } = loadEnv(mode, process.cwd())
  if (!REFERENCE_FIELDS.includes(VITE_REFERENCE_FIELD)) {
    throw new Error(`VITE_REFERENCE_FIELD must be ${REFERENCE_FIELDS.join(' or ')}, not "${VITE_REFERENCE_FIELD}"`)
  }

  return {
    plugins: [svelte()],
    // Vite targets Chrome 111 by default. If the oldest phone is older
    // (see chrome://version), lower it here, e.g. build: { target: 'chrome87' }.
    server: {
      // Same path as in production (nginx): /db → CouchDB
      proxy: {
        '/db': {
          target: 'http://localhost:5984',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/db/, ''),
        },
      },
    },
  }
})
