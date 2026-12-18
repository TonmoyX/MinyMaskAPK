import { useRouter } from 'expo-router';
import { Check, Dices } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { AuthStage, useStage } from '@/components/auth-stage';
import { Button, Input } from '@/components/ui';
import { ApiError, errorMessage, post, SITE_URL } from '@/lib/api';
import { useTheme } from '@/lib/theme';
import type { SelfUser } from '@/lib/types';
import { useAuth } from '@/providers/auth';
import { useSettings } from '@/providers/settings';

const MOODS = ['quiet', 'lucky', 'sleepy', 'brave', 'hidden', 'cosmic', 'velvet', 'gentle', 'wild', 'silver', 'curious', 'midnight'];
const CREATURES = ['fox', 'owl', 'comet', 'tiger', 'river', 'panda', 'falcon', 'lotus', 'otter', 'raven', 'koala', 'cloud'];
const pick = (list: string[]) => list[Math.floor(Math.random() * list.length)]!;
/** e.g. "quiet_fox_482": says nothing about who they are (same as the website). */
const randomUsername = () => `${pick(MOODS)}_${pick(CREATURES)}_${100 + Math.floor(Math.random() * 900)}`;

const PASSWORD_RULES: [string, (p: string) => boolean][] = [
  ['8 characters', (p) => p.length >= 8],
  ['A letter', (p) => /[a-zA-Z]/.test(p)],
  ['A number', (p) => /[0-9]/.test(p)],
];

/** Name, username, email, password. Birthday and gender are added on the profile later, if they want to. */
export default function Signup() {
  const router = useRouter();
  const toLogin = () => (router.canGoBack() ? router.back() : router.replace('/login'));
  return (
    <AuthStage action={{ label: 'Log in', onPress: toLogin }}>
      <Form toLogin={toLogin} />
    </AuthStage>
  );
}

function Form({ toLogin }: { toLogin: () => void }) {
  const { site, features, limits } = useSettings();
  const { c } = useTheme();
  const { setUser } = useAuth();
  const stage = useStage();
  const [f, setF] = useState({ name: '', username: '', email: '', password: '' });
  const [ownUsername, setOwnUsername] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const type = (k: 'name' | 'username' | 'email') => (v: string) => {
    const next = { ...f, [k]: v };
    // The first letter of a name also brings a username, picked at random so it doesn't give the name away
    if (k === 'name' && v && !next.username && !ownUsername) next.username = randomUsername();
    if (k === 'username') setOwnUsername(true);
    setF(next);
    stage.reading(v);
  };

  const submit = async () => {
    setErrors({});
    setError(null);
    setBusy(true);
    try {
      const r = await post<{ user: SelfUser }>('/auth/signup', {
        displayName: f.name.trim(), email: f.email.trim(), username: f.username.trim(), password: f.password, website: '',
      });
      setUser(r.user);
    } catch (e) {
      stage.oops();
      let fields: Record<string, string> = {};
      if (e instanceof ApiError && Array.isArray(e.details)) fields = Object.fromEntries((e.details as { path: string; message: string }[]).map((x) => [x.path, x.message]));
      if (e instanceof ApiError && e.code === 'USERNAME_TAKEN') fields = { username: e.message };
      setErrors(fields);
      if (!['displayName', 'username', 'email', 'password'].some((k) => fields[k])) setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const title = (t: string) => <Text style={{ color: c.foreground, fontSize: 25, fontWeight: '800', letterSpacing: -0.6 }}>{t}</Text>;
  const hint = (t: string) => <Text style={{ color: c.mutedFg, fontSize: 13, marginLeft: 6, marginTop: -6 }}>{t}</Text>;
  const login = (
    <Text style={{ color: c.mutedFg, textAlign: 'center', fontSize: 15, paddingVertical: 8 }}>
      Already have an account? <Text onPress={toLogin} style={{ color: c.primary, fontWeight: '700' }}>Log in</Text>
    </Text>
  );
  if (!features.registrationEnabled) {
    return (
      <View style={{ gap: 10 }}>
        {title('Registration is closed')}
        <Text style={{ color: c.mutedFg }}>New sign-ups are paused right now. Please check back later.</Text>
        {login}
      </View>
    );
  }
  const hours = limits.anonAccountAgeHours;
  return (
    <View style={{ gap: 12 }}>
      <View>
        {title(`Join ${site.name}`)}
        <Text style={{ color: c.mutedFg, marginTop: 4 }}>One account. Post as yourself, or put the mask on.</Text>
      </View>
      <Input placeholder="Your name" autoComplete="name" value={f.name} onChangeText={type('name')} onFocus={() => stage.reading(f.name)} error={errors.displayName} maxLength={64} />
      {hint('A nickname is fine.')}
      <View>
        <Input placeholder="Username" autoCapitalize="none" autoCorrect={false} value={f.username} onChangeText={type('username')} onFocus={() => stage.reading(f.username)} error={errors.username} maxLength={32} style={{ paddingRight: 56 }} />
        <Pressable
          onPress={() => type('username')(randomUsername())}
          accessibilityRole="button"
          accessibilityLabel="Pick a random username"
          style={({ pressed }) => ({ position: 'absolute', right: 4, top: 4, width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: c.primary + (pressed ? '33' : '1a') })}
        >
          <Dices size={20} color={c.primary} />
        </Pressable>
      </View>
      {hint('Write your own, or roll the dice for a random one.')}
      <Input placeholder="Email address" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" value={f.email} onChangeText={type('email')} onFocus={() => stage.reading(f.email)} error={errors.email} />
      {hint(`Never shown to anyone.${features.requireEmailVerification ? " We'll send a link to verify it." : ''}`)}
      <Input
        placeholder="Password" secureTextEntry autoComplete="new-password" textContentType="newPassword" value={f.password} onChangeText={(v) => setF((s) => ({ ...s, password: v }))}
        onFocus={() => stage.secret(false)} onBlur={() => stage.secret(null)} onReveal={stage.secret} error={errors.password}
      />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: -2 }}>
        {PASSWORD_RULES.map(([label, met]) => {
          const done = met(f.password);
          return (
            <View key={label} accessible accessibilityLabel={`${label}: ${done ? 'done' : 'needed'}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, backgroundColor: done ? c.anon + '26' : c.muted }}>
              {done && <Check size={14} color={c.anon} strokeWidth={3} />}
              <Text style={{ color: done ? c.anon : c.mutedFg, fontSize: 13, fontWeight: '600' }}>{label}</Text>
            </View>
          );
        })}
      </View>
      {!!error && <Text style={{ color: c.destructive }}>{error}</Text>}
      <Button title="Create account" size="lg" onPress={submit} loading={busy} disabled={!f.name.trim() || !f.username.trim() || !f.email.trim() || !f.password} style={{ marginTop: 4 }} />
      <Text style={{ color: c.mutedFg, fontSize: 12.5, textAlign: 'center', lineHeight: 18 }}>
        By creating an account you confirm you&apos;re at least 13 and agree to our <Text onPress={() => void Linking.openURL(`${SITE_URL}/terms`)} style={{ color: c.primary }}>Terms</Text> and{' '}
        <Text onPress={() => void Linking.openURL(`${SITE_URL}/privacy`)} style={{ color: c.primary }}>Privacy Policy</Text>.
        {hours > 0 ? ` Anonymous posting unlocks ${hours} ${hours === 1 ? 'hour' : 'hours'} after you sign up.` : ''}
      </Text>
      {login}
    </View>
  );
}
