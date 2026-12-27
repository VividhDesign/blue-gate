import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// Amplify sets these two for every build of an app with a backend. Both are safe in a browser:
// the key only lets a visitor act as a signed-out user, and row level security does the rest.
// A static site on Amplify can't set response headers, so the page carries its own content rules:
// scripts only from this site, and data only to and from this app's own backend.
const contentRules = (backend: string): Plugin => ({
  name: 'content-rules', apply: 'build',
  transformIndexHtml: () => [{ tag: 'meta', injectTo: 'head-prepend', attrs: { 'http-equiv': 'Content-Security-Policy', content: [
    "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "font-src 'self' data:",
    `connect-src 'self' data: ${backend && new URL(backend).origin}`.trim(), "object-src 'none'", "base-uri 'none'", "form-action 'self'"].join('; ') } }],
});

export default defineConfig({
  plugins: [react(), contentRules(process.env.AMPLIFY_BACKEND_URL ?? '')],
  define: {
    'import.meta.env.AMPLIFY_BACKEND_URL': JSON.stringify(process.env.AMPLIFY_BACKEND_URL ?? ''),
    'import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY': JSON.stringify(process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY ?? ''),
  },
});
