import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

const litePlatformMeta = fileURLToPath(
  new URL('./src/utils/platformMeta-lite.tsx', import.meta.url),
);
const liteOverviewTabsHeader = fileURLToPath(
  new URL('./src/components/platform/PlatformOverviewTabsHeader-lite.tsx', import.meta.url),
);
const liteAntigravityRuntimeTarget = fileURLToPath(
  new URL('./src/utils/antigravityRuntimeTarget-lite.ts', import.meta.url),
);
const liteAntigravityRuntimeService = fileURLToPath(
  new URL('./src/services/antigravityRuntimeService-lite.ts', import.meta.url),
);
const liteOverviewTabs = fileURLToPath(
  new URL('./src/components/OverviewTabsHeader-lite.tsx', import.meta.url),
);
const liteSponsorStore = fileURLToPath(
  new URL('./src/stores/useSponsorStore-lite.ts', import.meta.url),
);

// Windows-only lightweight frontend: only Codex and Antigravity are reachable.
export default defineConfig({
  plugins: [
    react(),
    {
      name: 'cockpit-lite-index-name',
      enforce: 'post',
      generateBundle(_options, bundle) {
        const liteIndex = bundle['index-lite.html'];
        if (!liteIndex || liteIndex.type !== 'asset') return;
        delete bundle['index-lite.html'];
        liteIndex.fileName = 'index.html';
        bundle['index.html'] = liteIndex;
      },
    },
  ],
  resolve: {
    alias: [
      {
        find: /^(?:\.\.\/)+utils\/platformMeta$/,
        replacement: litePlatformMeta,
      },
      {
        find: /^(?:\.\.\/|\.\/)+platform\/PlatformOverviewTabsHeader$/,
        replacement: liteOverviewTabsHeader,
      },
      {
        find: /^(?:\.\.\/)+utils\/antigravityRuntimeTarget$/,
        replacement: liteAntigravityRuntimeTarget,
      },
      {
        find: /^(?:\.\.\/)+services\/antigravityRuntimeService$/,
        replacement: liteAntigravityRuntimeService,
      },
      {
        find: /^(?:\.\.\/)+components\/OverviewTabsHeader$/,
        replacement: liteOverviewTabs,
      },
      {
        find: /^(?:\.\.\/)+stores\/useSponsorStore$/,
        replacement: liteSponsorStore,
      },
    ],
  },
  base: './',
  build: {
    outDir: 'dist-lite',
    emptyOutDir: true,
    rollupOptions: {
      input: 'index-lite.html',
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('/react/') || id.includes('/react-dom/') || id.includes('/scheduler/')) {
              return 'react-vendor';
            }
            if (id.includes('/i18next/') || id.includes('/react-i18next/')) {
              return 'i18n-vendor';
            }
            if (id.includes('/@tauri-apps/')) return 'tauri-vendor';
            if (id.includes('/lucide-react/')) return 'ui-vendor';
            return 'vendor';
          }
          if (id.includes('/src/i18n/')) return 'i18n-core';
        },
      },
    },
  },
  clearScreen: false,
});
