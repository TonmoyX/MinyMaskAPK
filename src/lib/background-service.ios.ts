/** iPhones have no such service: calls go on in the background by themselves, the rest comes by push (call-service). */
export default {
  isRunning: () => false,
  start: async () => {},
  stop: async () => {},
};
