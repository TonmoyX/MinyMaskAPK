import { createLucideIcon } from 'lucide-react-native';

/**
 * Paper plane for Messages and Share: lucide's "send" with wider wings (theirs looks thin and long at small sizes).
 * Used everywhere instead of lucide's 'Send', so both buttons match on the web and in the app.
 */
export const Send = createLucideIcon('send-wide', [
  ['path', { d: 'M11.6 14.74a3.93 2.83 45 0 0-2.36-2.36l-6.81-3.39a1.31.94 45 0 1-.22-2.01l17.85-4.76a1.31.94 45 0 1 1.7 1.7l-4.76 17.85a1.31.94 45 0 1-2.1-.39z', key: 'body' }],
  ['path', { d: 'M21.33 2.67 10.63 13.37', key: 'fold' }],
]);
