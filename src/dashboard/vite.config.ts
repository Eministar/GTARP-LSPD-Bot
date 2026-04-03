import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { parse } from 'yaml';

const currentDirectory = fileURLToPath(new URL('.', import.meta.url));
const rootDirectory = resolve(currentDirectory);
const rawConfig = parse(readFileSync(resolve(rootDirectory, '../../config/config.yml'), 'utf8')) as {
  dashboard?: {
    host?: string;
    port?: number;
    devPort?: number;
  };
};

const dashboardHost = rawConfig.dashboard?.host ?? '127.0.0.1';
const dashboardApiPort = rawConfig.dashboard?.port ?? 3210;
const dashboardDevPort = rawConfig.dashboard?.devPort ?? 5173;

export default defineConfig({
  root: rootDirectory,
  plugins: [react()],
  server: {
    host: dashboardHost,
    port: dashboardDevPort,
    strictPort: true,
    proxy: {
      '/api': `http://${dashboardHost}:${dashboardApiPort}`,
    },
  },
  build: {
    outDir: resolve(rootDirectory, 'dist'),
    emptyOutDir: true,
  },
});
