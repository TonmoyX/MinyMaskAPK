/** The browser asks for the microphone, camera and notifications itself, when they're first used (see setup.ts). */
export type SetupStep = 'notifications' | 'microphone' | 'camera' | 'battery' | 'lockscreen' | 'notice';
export const setupFinished = Promise.resolve();
export const finishSetup = () => {};
export const missingSteps = async (): Promise<SetupStep[]> => [];
export async function runSetup(_steps: SetupStep[], _onStep: (s: SetupStep | null) => void) {}
export async function setupLater() {}
