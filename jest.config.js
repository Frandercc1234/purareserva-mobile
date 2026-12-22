module.exports = {
  preset: 'jest-expo',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  testMatch: ['<rootDir>/tests/**/*.test.{ts,tsx}'],
  // Las de integración corren aparte (jest.integracion.config.js): necesitan Supabase local.
  testPathIgnorePatterns: [
    '/node_modules/',
    '/.claude/',
    '/tests/integracion/',
  ],
};
