import { defineConfig } from 'vite'
import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { interactiveCover } from './scripts/cover'

const localOutput=fileURLToPath(new URL('./tmp/',import.meta.url)).replaceAll('\\','/')+'**'

export default defineConfig(({mode})=>({
  base: './',
  // The opt-in local reader and the Pages worktree live under tmp/.
  // Vite should only discover the source entry and serve public project files.
  optimizeDeps: {entries:['index.html']},
  server: {
    fs: {deny:['.env','.env.*','*.{crt,pem,key,pfx,pdf}','**/.git/**',localOutput,'**/*.local.html']},
    watch: {ignored:[localOutput]}
  },
  plugins: [react(), tailwindcss(), interactiveCover()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: {
    outDir: mode==='offline'?'tmp/standalone':'dist',
    target: 'es2022',
    assetsInlineLimit: 110000,
    modulePreload: mode==='offline'?false:{polyfill:false},
    cssCodeSplit: false,
    // The standalone HTML must carry the PDF decoder. The web version loads it on demand.
    chunkSizeWarningLimit: mode==='offline'?4900:2450,
    rollupOptions: {
      output: mode==='offline'?{inlineDynamicImports:true}:{
        manualChunks(id:string){
          if(id.includes('pdfjs-dist')||id.includes('.css')||id.includes('.woff'))return
          if(id.includes('/node_modules/'))return 'dependencies'
          const note=id.match(/\/src\/course\/(?:notes|inquiries)\/([^/]+)\.json/)
          if(note)return /^(?:[1-6]|meta-front|meta-middle)$/.test(note[1])?'foundations':'advanced'
          if(/\/src\/(?:lab|course|machine)\//.test(id))return 'models'
          if(id.includes('/src/visuals/')&&!id.endsWith('/Stage.tsx'))return 'graphics'
        }
      }
    },
  },
}))
