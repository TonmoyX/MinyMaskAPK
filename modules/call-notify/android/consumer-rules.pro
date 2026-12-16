# Release builds run R8, which renames and removes classes it can't see being used. CallNotifyModule.enableScreenShare
# finds this one by name (reflection); without the rule screen sharing fails in every release build.
-keep class com.oney.WebRTCModule.WebRTCModuleOptions { *; }
