module.exports = {
  testEnvironment: 'node',
  testMatch: [
    '**/tests/**/*.test.js',
  ],
  collectCoverageFrom: [
    'backend/src/**/*.js',
    '!backend/src/config/index.js',
  ],
  coverageDirectory: 'coverage',
  verbose: true,
};
