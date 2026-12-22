const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');

const config = getDefaultConfig(__dirname);

// Ajuste para empaquetar `@ai-sdk/provider-utils` (ver metro.babel-transformer.js).
config.transformer.babelTransformerPath =
  require.resolve('./metro.babel-transformer.js');

module.exports = withNativeWind(config, { input: './global.css' });
