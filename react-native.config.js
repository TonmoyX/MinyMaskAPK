// Not in the iPhone app: it's only the Android service behind "Call in progress", and its Package.swift breaks the Xcode
// build. On iOS src/lib/background-service.ios.ts stands in for it.
module.exports = { dependencies: { 'react-native-background-actions': { platforms: { ios: null } } } };
