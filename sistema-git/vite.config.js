import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

   
                                                                            
                                                                       
                                                               
   
function supabasePreconnectPlugin() {
  const SUPABASE_URL = process.env.VITE_SUPABASE_URL || ''
  let supabaseOrigin = ''
  try {
    if (SUPABASE_URL) supabaseOrigin = new URL(SUPABASE_URL).origin
  } catch {
    supabaseOrigin = ''
  }

  const injectHtml = `
    ${supabaseOrigin ? `<link rel="preconnect" href="${supabaseOrigin}" crossorigin>` : ''}
    ${supabaseOrigin ? `<link rel="dns-prefetch" href="${supabaseOrigin}">` : ''}
  `

  return {
    name: 'supabase-preconnect',
    transformIndexHtml: {
      order: 'pre',
      handler() {
        return [
          {
            tag: 'supabase-preconnect-marker',
            injectTo: 'head',
            html: injectHtml,
          },
        ]
      },
    },
  }
}

export default defineConfig({
  plugins: [react(), supabasePreconnectPlugin()],
  server: {
    port: 5173,
    open: true,
  },
  build: {
                                                                            
    target: 'es2018',
    cssCodeSplit: true,
    minify: 'esbuild',
    sourcemap: false,
    chunkSizeWarningLimit: 800,
    cssMinify: true,
    assetsInlineLimit: 4096,
    reportCompressedSize: false,
    rollupOptions: {
      output: {
                                                                           
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('react-dom') || id.includes('scheduler') || id.includes('/react/')) {
              return 'react-vendor'
            }
            if (id.includes('lucide-react')) {
              return 'icons'
            }
            if (id.includes('@supabase')) {
              return 'supabase-vendor'
            }
            return 'vendor'
          }
        },
      },
    },
  },
  preview: {
    port: 4173,
    open: true,
  },
})
