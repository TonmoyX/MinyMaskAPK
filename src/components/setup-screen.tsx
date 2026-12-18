import { BatteryCharging, Bell, BellOff, Camera, Check, Mic, Smartphone, type LucideIcon } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { finishSetup, missingSteps, runSetup, setupLater, type SetupStep } from '@/lib/setup';
import { useTheme } from '@/lib/theme';
import { Button } from './ui';

const INFO: Record<SetupStep, { icon: LucideIcon; title: string; text: string }> = {
  notifications: { icon: Bell, title: 'Notifications', text: 'For new messages, calls and missed calls.' },
  microphone: { icon: Mic, title: 'Microphone', text: 'For calls and voice messages.' },
  camera: { icon: Camera, title: 'Camera', text: 'For video calls and photos.' },
  battery: { icon: BatteryCharging, title: 'Run in the background', text: 'So calls ring when the app is closed.' },
  lockscreen: { icon: Smartphone, title: 'Lock screen calls', text: 'Answer while the phone is locked.' },
  notice: { icon: BellOff, title: 'No “Ready for calls” notification', text: 'Switch it off, so only messages and calls show up.' },
};

/** `undefined` while checking; afterwards the steps still to ask for (empty: go on to the app). */
export function useSetup() {
  const [steps, setSteps] = useState<SetupStep[]>();
  useEffect(() => {
    void missingSteps().then((s) => { setSteps(s); if (!s.length) finishSetup(); });
  }, []);
  return { steps, close: () => { setSteps([]); finishSetup(); } };
}

/** First open: everything the app needs, asked for with one tap (lib/setup). */
export function SetupScreen({ steps, onClose }: { steps: SetupStep[]; onClose: () => void }) {
  const { c } = useTheme();
  const [now, setNow] = useState<SetupStep | null>(null);
  const at = now ? steps.indexOf(now) : -1;
  const allow = async () => { await runSetup(steps, setNow); onClose(); };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24, gap: 18 }}>
        <View style={{ gap: 6 }}>
          <Text accessibilityRole="header" style={{ color: c.foreground, fontSize: 28, fontWeight: '800', letterSpacing: -0.5 }}>Set up your phone</Text>
          <Text style={{ color: c.mutedFg, fontSize: 15, lineHeight: 22 }}>Tap once and say yes to each question, so calls and messages reach you.</Text>
        </View>
        <View style={{ backgroundColor: c.card, borderRadius: 20, borderWidth: 1, borderColor: c.border, paddingVertical: 6 }}>
          {steps.map((s, i) => {
            const { icon: Icon, title, text } = INFO[s];
            const past = at > i;
            return (
              <View key={s} accessible style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 11, opacity: past ? 0.55 : 1 }}>
                <View style={{ width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: at === i ? c.primary : c.primary + '1a' }}>
                  {past ? <Check size={21} color={c.primary} strokeWidth={3} /> : <Icon size={21} color={at === i ? '#fff' : c.primary} />}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: c.foreground, fontSize: 15.5, fontWeight: '700' }}>{title}</Text>
                  <Text style={{ color: c.mutedFg, fontSize: 13.5, lineHeight: 19 }}>{text}</Text>
                </View>
              </View>
            );
          })}
        </View>
        <View style={{ gap: 8 }}>
          <Button title="Allow all" size="lg" loading={!!now} onPress={() => void allow()} />
          <Button title="Not now" variant="ghost" disabled={!!now} onPress={() => { void setupLater(); onClose(); }} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
