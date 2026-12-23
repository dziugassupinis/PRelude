/// <reference types="vitest/config" />
import process from 'node:process';
import { defineConfig, type Plugin } from 'vite';

/**
 * Production pages may only load their own files and may not call anyone else.
 * This turns "PR details never leave the browser" into something enforced.
 * Left out in dev, where hot reload needs a web socket.
 */
const lockdown: Plugin = {
  name: 'lockdown',
  apply: 'build',
  transformIndexHtml: () => [{
    tag: 'meta',
    injectTo: 'head-prepend',
    attrs: {
      'http-equiv': 'Content-Security-Policy',
      content: "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; "
        + "font-src 'self' data:; img-src 'self' data: blob:; connect-src 'self' blob:; media-src 'self'; worker-src 'self' blob:; "
        + "base-uri 'none'; form-action 'none'",
    },
  }],
};

/** The picture Teams shows next to the link. It needs a full address, so SITE_URL has to say where the game lives. */
const linkPreview: Plugin = {
  name: 'link-preview',
  apply: 'build',
  transformIndexHtml() {
    const site = process.env.SITE_URL;
    if (!site) return [];
    const picture = new URL('og.png', site.endsWith('/') ? site : `${site}/`).href;
    return Object.entries({ 'og:url': site, 'og:image': picture, 'og:image:width': '1200', 'og:image:height': '630' })
      .map(([property, content]) => ({ tag: 'meta', injectTo: 'head' as const, attrs: { property, content } }));
  },
};

export default defineConfig({
  base: './',
  plugins: [lockdown, linkPreview],
  server: { port: Number(process.env.PORT) || 5210 },
  build: { target: 'es2023', chunkSizeWarningLimit: 1500 },
  test: { include: ['tests/unit/**/*.test.ts'] },
});
