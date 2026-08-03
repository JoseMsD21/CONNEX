import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// UX-APP-11: Vite has no built-in "--report" flag, so bundle analysis is
// gated behind an env var instead. This keeps the visualizer plugin out of
// every normal `vite build` / `vitest run` invocation — it only loads when
// explicitly requested via `npm run build:analyze` (ANALYZE=true).
const isBundleAnalysisEnabled = process.env.ANALYZE === 'true';

// Groups third-party dependencies known to be large or independently
// versioned into their own chunks, so a change in app code does not
// invalidate the cache for these rarely-changing vendor bundles, and so
// they can be lazy-loaded independently from the views that use them.
// Matches on 'node_modules/<package>' (the standard Vite/Rollup pattern)
// rather than an exact path, so package subpaths (e.g. recharts/es6/*)
// are still captured correctly.
function resolveManualChunk(moduleId) {
  if (moduleId.includes('node_modules/recharts')) return 'recharts';
  if (moduleId.includes('node_modules/framer-motion')) return 'framer-motion';
  if (moduleId.includes('node_modules/socket.io-client')) return 'socket-io-client';
  return undefined;
}

// rollup-plugin-visualizer is ESM-only, and this project's package.json has
// no "type": "module" — a static top-level `import` of it would make Vite's
// CJS config loader try to `require()` an ESM-only package and crash on
// EVERY command (dev, build, test), not just analyze builds. A dynamic
// `import()` inside an async config factory sidesteps that: the module is
// only ever resolved when isBundleAnalysisEnabled is true.
export default defineConfig(async () => {
  const plugins = [react()];

  if (isBundleAnalysisEnabled) {
    // Specifier built from a variable (not a string literal) so Vite's config
    // bundler cannot statically resolve/externalize it at config-load time —
    // a literal `import('rollup-plugin-visualizer')` here makes the bundler
    // try to pre-resolve the ESM-only package even though this branch never
    // runs outside `npm run build:analyze`, crashing every `vite`/`vitest` command.
    const visualizerModuleName = 'rollup-plugin-visualizer';
    const { visualizer } = await import(/* @vite-ignore */ visualizerModuleName);
    // Emits dist/bundle-report.html with a treemap of chunk sizes.
    plugins.push(
      visualizer({
        filename: 'dist/bundle-report.html',
        gzipSize: true,
        brotliSize: true,
        open: false,
      })
    );
  }

  return {
    // 'spa' tells Vite to serve index.html for any unknown route (replaces historyApiFallback)
    appType: 'spa',
    plugins,
    server: {
      port: 5173,
      open: true,
    },
    build: {
      outDir: 'dist',
      sourcemap: false,
      rollupOptions: {
        output: {
          manualChunks: resolveManualChunk,
        },
      },
    },
    test: {
      globals: true,
      environment: 'jsdom',
      setupFiles: './src/test/setup.js',
    },
  };
})
