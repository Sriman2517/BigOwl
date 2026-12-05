import { defineConfig } from 'wxt';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  vite: () => ({ plugins: [tailwindcss()] }),
  manifest: {
    name: 'BigOwl',
    description: 'Independent, local-first practice code review',
    version: '0.1.0',
    action: { default_title: 'Open BigOwl' },
    permissions: ['activeTab', 'sidePanel', 'storage'],
    host_permissions: ['http://127.0.0.1:48183/*'],
    content_security_policy: { extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self';" },
    web_accessible_resources: [{ resources: ['embedded.html', 'chunks/*', 'assets/*'], matches: ['https://leetcode.com/*'] }],
  },
});
