import { Platform } from 'react-native';
import CallNotify from '../../modules/call-notify';

/**
 * True in Android builds made with Firebase: calls and messages arrive as pushes, also with the app closed, so there is
 * no permanent "Ready for calls" service. The same JavaScript also reaches older builds over the air; those have no
 * Firebase and keep the service (call-service).
 */
export const pushBuild = Platform.OS === 'android' && typeof CallNotify?.configure === 'function';
