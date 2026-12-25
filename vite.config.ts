import { copyFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

// O GitHub Pages não conhece as rotas do app: servindo o mesmo index como
// 404.html, um link /tour/... aberto direto carrega o app normalmente.
const paginas404 = (): Plugin => ({
  name: 'github-pages-404',
  apply: 'build',
  writeBundle: () => copyFileSync('dist/index.html', 'dist/404.html'),
});

export default defineConfig({
  // Em github.io/<repositorio>/ o site fica numa subpasta. O workflow define BASE_PATH.
  base: process.env.BASE_PATH || '/',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false, // quem registra e atualiza é src/lib/update.ts
      includeAssets: ['favicon.png', 'logo.webp', 'apple-touch-icon.png'],
      manifest: {
        name: 'EntrAI: tour virtual 360°',
        short_name: 'EntrAI',
        description: 'Fotografe os cômodos, ligue as portas e passeie pelo imóvel.',
        lang: 'pt-BR',
        display: 'standalone',
        background_color: '#111c3a',
        theme_color: '#111c3a',
        categories: ['photo', 'lifestyle'],
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webp,woff2}'],
        globIgnores: ['404.html'],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        runtimeCaching: [
          {
            // Fotos dos buckets privados. O nome do arquivo nunca se repete, então
            // vale guardar para sempre.
            urlPattern: ({ url }) => /\/storage\/v1\/object\/sign\/(house-photos|marcas)\//.test(url.pathname),
            handler: 'CacheFirst',
            options: {
              cacheName: 'entraai-fotos',
              cacheableResponse: { statuses: [200] },
              expiration: { maxEntries: 150, maxAgeSeconds: 60 * 60 * 24 * 60, purgeOnQuotaError: true },
              plugins: [
                {
                  // A assinatura do link muda a cada visita: guarda pela foto, sem ela.
                  cacheKeyWillBeUsed: async ({ request }) => request.url.split('?')[0],
                },
              ],
            },
          },
        ],
      },
    }),
    paginas404(),
  ],
  // Mostrada em Ajustes, para saber se o aparelho já tem a versão nova.
  define: { __VERSION__: JSON.stringify(new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' })) },
  build: { chunkSizeWarningLimit: 900 },
});
