// Corre después de la preparación de jest-expo (ver ambiente.js).
for (const [nombre, value] of Object.entries(globalThis.redDeNode)) {
  Object.defineProperty(globalThis, nombre, {
    value,
    configurable: true,
    writable: true,
  });
}
