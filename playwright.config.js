import { defineConfig } from '@playwright/test';
const chrome = process.env.CHROME || (process.platform === 'linux' ? '/usr/bin/google-chrome' : undefined);
const base = { browserName: 'chromium', launchOptions: { executablePath: chrome, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }, hasTouch: true, isMobile: true, permissions: ['geolocation'], timezoneId: 'America/Chicago', locale: 'en-US' };
export default defineConfig({ testDir: 'tests/e2e', timeout: 180000, expect: { timeout: 15000 }, workers: 1, reporter: process.env.CI ? [['list'], ['github']] : 'list', use: { baseURL: 'http://localhost:4173', ...base, screenshot: 'only-on-failure' },
  projects: [{ name: 'iPhone size', use: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 } }, { name: 'small Android size', use: { viewport: { width: 360, height: 640 }, deviceScaleFactor: 2 } }],
  webServer: { command: 'npx vite preview --port 4173 --strictPort', url: 'http://localhost:4173', reuseExistingServer: true } });
