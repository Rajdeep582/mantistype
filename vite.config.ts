import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

/** Injects <link rel="preload" as="font"> for latin variable woff2 fonts so zero FOUT/CLS occurs. */
function preloadLatinFonts(): Plugin {
  return {
    name: 'keyflow-preload-latin-fonts',
    enforce: 'post',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        if (!ctx.bundle) return html;
        const tags: string[] = [];
        for (const fileName of Object.keys(ctx.bundle)) {
          if (
            fileName.endsWith('.woff2') &&
            (fileName.includes('jetbrains-mono-latin-wght') ||
              fileName.includes('inter-latin-wght')) &&
            !fileName.includes('latin-ext')
          ) {
            tags.push(
              `    <link rel="preload" as="font" type="font/woff2" href="/${fileName}" crossorigin />`,
            );
          }
        }
        return tags.length > 0 ? html.replace('</head>', `${tags.join('\n')}\n  </head>`) : html;
      },
    },
  };
}

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    preloadLatinFonts(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'pwa-192.png', 'pwa-512.png'],
      manifest: {
        name: 'Keyflow',
        short_name: 'Keyflow',
        description:
          'Ultra-minimalist, desktop-grade typing studio with zero-re-render engine, live mini-keyboard, abstract hand gesture guide, and procedural mechanical switch audio.',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        display_override: ['window-controls-overlay', 'standalone'],
        orientation: 'any',
        theme_color: '#0c0f12',
        background_color: '#0c0f12',
        categories: ['education', 'productivity', 'utilities'],
        icons: [
          {
            src: '/favicon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any',
          },
          {
            src: '/pwa-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/pwa-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,json}'],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: false,
        navigateFallback: '/index.html',
      },
    }),
  ],
  resolve: {
    alias: {
      '@': '/src',
    },
  },
  build: {
    target: 'es2022',
    cssCodeSplit: true,
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) {
            return 'react-vendor';
          }
          return undefined;
        },
      },
    },
  },
  worker: {
    format: 'es',
  },
});
