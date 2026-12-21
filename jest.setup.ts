// Configuración global de Jest. Se amplía en los pasos siguientes.
export {};

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
