const { getDefaultConfig } = require('expo/metro-config');
const { withUniwindConfig } = require('uniwind/metro');

// Expo detects the npm workspace (Apps/) by itself, so @aftenza/shared resolves without extra settings.
const config = getDefaultConfig(__dirname);

// must stay the outermost wrapper
module.exports = withUniwindConfig(config, {
  cssEntryFile: './src/global.css',
  dtsFile: './src/uniwind-types.d.ts',
});
