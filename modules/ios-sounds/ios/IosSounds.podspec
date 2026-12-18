# Puts two sounds in the iPhone app itself, where iOS and react-native-incall-manager look for them by name:
#  - call_ring.caf: what an incoming-call notification plays (iOS allows 30 seconds at most)
#  - incallmanager_ringback.mp3: the tone you hear while the other phone rings ("_BUNDLE_" in src/lib/rtc.ts)
# A separate iOS-only module on purpose: listing them in app.json would change the Android build too, and installed
# APKs would then stop getting over-the-air updates.
Pod::Spec.new do |s|
  s.name           = 'IosSounds'
  s.version        = '1.0.0'
  s.summary        = 'Call sounds for the iPhone app'
  s.description    = 'Call sounds for the iPhone app'
  s.license        = 'UNLICENSED'
  s.author         = 'MinyMask'
  s.homepage       = 'https://minymask.onrender.com'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files = '*.swift'
  s.resources = 'Sounds/*'
end
