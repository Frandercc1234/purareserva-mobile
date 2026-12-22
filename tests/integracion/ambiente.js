// Ambiente de React Native que conserva el `fetch` de Node: el de Expo que instala jest-expo
// es un módulo nativo simulado y no llega a la red.
const AmbienteReactNative = require(
  require('jest-expo/jest-preset').testEnvironment,
);

module.exports = class AmbienteConRed extends AmbienteReactNative {
  constructor(...args) {
    super(...args);
    const { fetch, Headers, Request, Response } = this.global;
    this.global.redDeNode = { fetch, Headers, Request, Response };
  }
};
