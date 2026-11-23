// Release builds shrink the Java/Kotlin code with R8. react-native-webrtc references an optional AV1 video decoder
// (org.webrtc.Dav1dDecoder$Natives) that is not shipped, which R8 reports as a missing class and fails the build.
// This plugin adds the keep rules on every `expo prebuild`, so internet calls keep working in shrunk release APKs.
const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('expo/config-plugins');

const MARK = '# steer: react-native-webrtc keep rules';
const RULES = `
${MARK}
-keep class org.webrtc.** { *; }
-dontwarn org.webrtc.Dav1dDecoder$Natives
`;

module.exports = function withWebrtcKeepRules(config) {
  return withDangerousMod(config, ['android', async (cfg) => {
    const file = path.join(cfg.modRequest.platformProjectRoot, 'app', 'proguard-rules.pro');
    const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    if (!current.includes(MARK)) fs.writeFileSync(file, current + RULES);
    return cfg;
  }]);
};
