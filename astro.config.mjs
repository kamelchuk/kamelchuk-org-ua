import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://kamelchuk.org.ua',
  integrations: [sitemap({ i18n: { defaultLocale: 'uk', locales: { uk: 'uk-UA', en: 'en-GB' } } })],
  i18n: {
    defaultLocale: 'uk',
    locales: ['uk', 'en'],
    routing: { prefixDefaultLocale: false },
  },
  // Скрипти завжди окремими файлами (без inline), щоб CSP могла забороняти inline-скрипти.
  vite: { build: { assetsInlineLimit: 0 } },
});
