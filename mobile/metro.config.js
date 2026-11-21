// Metro config: Expo defaults, plus .wasm as an asset so expo-sqlite also bundles for the web preview.
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.resolver.assetExts.push('wasm');

module.exports = config;
