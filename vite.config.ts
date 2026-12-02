import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));

// After build, stamp the service worker with the version and the full list of built files
// so the whole app is cached for offline use and updates swap atomically.
function swManifest() {
  return {
    name: 'sw-manifest',
    apply: 'build' as const,
    closeBundle() {
      const out = 'dist';
      const files: string[] = [];
      const walk = (d: string) => {
        for (const f of readdirSync(d)) {
          const p = join(d, f);
          if (statSync(p).isDirectory()) walk(p);
          else files.push(p.slice(out.length + 1).split(String.fromCharCode(92)).join('/'));
        }
      };
      walk(out);
      const list = files.filter((f) => f !== 'sw.js' && !f.endsWith('.map') && !f.endsWith('.woff') && !f.startsWith('icons/logo-1024') && f !== 'logo.svg');
      const sw = readFileSync(join(out, 'sw.js'), 'utf8')
        .replace('__VERSION__', pkg.version + '-' + Date.now())
        .replace('"__FILES__"', JSON.stringify(list));
      writeFileSync(join(out, 'sw.js'), sw);
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), swManifest()],
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  build: { chunkSizeWarningLimit: 1200 },
  test: { environment: 'node' },
} as any);
