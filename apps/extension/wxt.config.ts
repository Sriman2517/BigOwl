import { defineConfig } from 'wxt';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  vite: () => ({ plugins: [tailwindcss()] }),
  manifest: {
    name: 'BigOwl',
    description: 'Independent, local-first practice code review (mock demo)',
    version: '0.1.0',
    action: { default_title: 'Open BigOwl' },
    permissions: ['activeTab', 'sidePanel'],
    web_accessible_resources: [{ resources: ['embedded.html', 'chunks/*', 'assets/*'], matches: ['https://leetcode.com/*'] }],
  },
});
