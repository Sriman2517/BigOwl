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
    host_permissions: ['https://generativelanguage.googleapis.com/*'],
    sandbox: { pages: ['review.html'] },
    content_security_policy: { sandbox: "sandbox allow-scripts allow-forms; default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'none'; form-action 'none'; base-uri 'none'" },
    web_accessible_resources: [{ resources: ['embedded.html', 'review.html', 'chunks/*', 'assets/*'], matches: ['https://leetcode.com/*'] }],
  },
});
