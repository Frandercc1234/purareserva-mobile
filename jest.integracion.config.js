// Pruebas de RLS contra Supabase local (`npm run test:integracion`). `preparar.ts` corre
// antes que cualquier prueba y corta todo si SUPABASE_TEST_URL no es de esta computadora.
module.exports = {
  ...require('./jest.config.js'),
  globalSetup: '<rootDir>/tests/integracion/preparar.ts',
  testEnvironment: '<rootDir>/tests/integracion/ambiente.js',
  setupFilesAfterEnv: [
    '<rootDir>/jest.setup.ts',
    '<rootDir>/tests/integracion/usar-red.js',
  ],
  testMatch: ['<rootDir>/tests/integracion/**/*.test.ts'],
  testPathIgnorePatterns: ['/node_modules/', '/.claude/'],
  testTimeout: 30_000,
};
