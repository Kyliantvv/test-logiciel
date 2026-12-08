'use strict';

module.exports = {
  testEnvironment: 'node',
  testMatch: ['<rootDir>/tests/{unit,integration,security,performance}/**/*.test.js'],
  collectCoverageFrom: ['src/**/*.js', '!src/server.js'],
  coverageDirectory: 'reports/coverage',
  coverageReporters: ['text', 'text-summary', 'html', 'json-summary'],
  reporters: [
    'default',
    ['jest-html-reporters', { publicPath: './reports/jest', filename: 'rapport-tests.html', pageTitle: 'EasyBooking – Rapport des tests', expand: true }],
  ],
};
