// Transformer de Babel de Expo con un ajuste para `@ai-sdk/provider-utils`: trae
// `import(id)` con una variable, que solo corre en Node (descarga de archivos con undici,
// detrás de `isNodeRuntime()`). Metro lo rechaza al empaquetar y Hermes no entiende
// `import()`. Se cambia por una promesa rechazada: en el teléfono y en el navegador esa
// rama no se ejecuta nunca.
const upstream = require('@expo/metro-config/babel-transformer');

const ARCHIVO_DEL_SDK = /@ai-sdk[\\/]provider-utils[\\/]dist[\\/]/;

module.exports = {
  ...upstream,
  transform(props) {
    if (
      ARCHIVO_DEL_SDK.test(props.filename) &&
      props.src.includes('import(id)')
    ) {
      props = {
        ...props,
        src: props.src.replaceAll(
          'import(id)',
          "Promise.reject(new Error('import() dinámico: solo en Node'))",
        ),
      };
    }
    return upstream.transform(props);
  },
};
