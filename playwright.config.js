'use strict';

const { defineConfig } = require('@playwright/test');

const PORT = 3100;

module.exports = defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  workers: 1,
  reporter: [['list'], ['html', { outputFolder: 'reports/e2e', open: 'never' }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    channel: process.env.PW_CHANNEL || 'chrome', // utilise Google Chrome installé ; PW_CHANNEL= pour Chromium
    screenshot: 'on',
    trace: 'retain-on-failure',
    viewport: { width: 1280, height: 800 },
  },
  webServer: {
    // Base SQLite neuve à chaque exécution
    command: `mkdir -p reports && rm -f reports/e2e.db && node src/server.js`,
    env: { PORT: String(PORT), DB_FILE: 'reports/e2e.db', LOGIN_RATE_LIMIT: '100' },
    url: `http://localhost:${PORT}/api/health`,
    reuseExistingServer: false,
  },
});
