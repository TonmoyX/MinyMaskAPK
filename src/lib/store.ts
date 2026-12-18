import * as Updates from 'expo-updates';
import { Platform } from 'react-native';

/**
 * Installed from Google Play / the App Store: those builds come from the "production" profile (eas.json), and the
 * channel is baked into the build itself. The stores update the app, and don't allow buying digital things through
 * another payment page, so payments stay on the website there. APKs people installed by hand keep everything. On an iPhone every build follows
 * the App Store's rules: there is no other way to install it.
 */
export const inStore = Platform.OS === 'ios' || (Platform.OS !== 'web' && Updates.channel === 'production');
