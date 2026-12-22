// Configuración global de Jest. Se amplía en los pasos siguientes.
export {};

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// Paso 11: expo-notifications en memoria (nada nativo). Ver tests/simulados.
jest.mock('expo-notifications', () =>
  require('./tests/simulados/expo-notifications'),
);
