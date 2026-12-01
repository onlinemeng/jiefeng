import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const local = (path) => fileURLToPath(new URL(path, import.meta.url))

export default defineConfig({
  resolve: { alias: { '@': path.resolve(local('..')) } },
  plugins: [tailwindcss()],
  publicDir: false,
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  build: {
    outDir: local('../public/staff-components'),
    emptyOutDir: true,
    lib: { entry: { navigation: local('./navigation.jsx'), 'order-filter': local('./order-filter.jsx'), tabs: local('./tabs.jsx'), redeem: local('./redeem.jsx'), marketing: local('./marketing.jsx'), team: local('./team.jsx'), ext: local('./ext.jsx'), content: local('./content.jsx'), catalog: local('./catalog.jsx'), 'stats-kpi': local('./stats-kpi.jsx'), 'order-queue': local('./order-queue.jsx'), 'order-toolbar': local('./order-toolbar.jsx'), 'offline-order-form': local('./offline-order-form.jsx'), 'member-queries': local('./member-queries.jsx'), 'member-rules': local('./member-rules.jsx'), 'member-directory': local('./member-directory.jsx'), 'member-profiles': local('./member-profiles.jsx'), 'member-balance': local('./member-balance.jsx'),'stats-report': local('./stats-report.jsx'), 'garment-queue': local('./garment-queue.jsx'), 'order-detail': local('./order-detail.jsx'), 'garment-list': local('./garment-list.jsx'), 'exception-panel': local('./exception-panel.jsx'), 'garment-form': local('./garment-form.jsx') }, formats: ['es'], fileName: (format, entryName) => `${entryName}.js`, cssFileName: 'components' },
  },
})
