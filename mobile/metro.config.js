// Metro config: Expo defaults, plus .wasm as an asset so expo-sqlite also bundles for the web preview.
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.resolver.assetExts.push('wasm');

// Web build only: expo-secure-store has no browser version, so use a localStorage stand-in there.
// Phones (android/ios) still resolve the real encrypted expo-secure-store.
const path = require('path');
const upstream = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (platform === 'web' && moduleName === 'expo-secure-store') {
    return { type: 'sourceFile', filePath: path.join(__dirname, 'src', 'web', 'secure-store-web.ts') };
  }
  return upstream ? upstream(context, moduleName, platform) : context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
