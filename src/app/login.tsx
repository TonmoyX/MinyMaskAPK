import { useRouter } from 'expo-router';
import { ArrowRight, ShieldCheck } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { AuthStage, useStage } from '@/components/auth-stage';
import { Button, Input } from '@/components/ui';
import { errorMessage, post, SITE_URL } from '@/lib/api';
import { useTheme } from '@/lib/theme';
import type { SelfUser } from '@/lib/types';
import { useAuth } from '@/providers/auth';
import { useSettings } from '@/providers/settings';

type LoginRes = { mfaRequired: true; challenge: string } | { mfaRequired: false; user: SelfUser | null; suspended?: boolean };

export default function Login() {
  const { features } = useSettings();
  const router = useRouter();
  return (
    <AuthStage action={features.registrationEnabled ? { label: 'Create account', onPress: () => router.push('/signup') } : undefined}>
      <Form />
    </AuthStage>
  );
}

function Form() {
  const { c } = useTheme();
  const { site, features } = useSettings();
  const router = useRouter();
  const stage = useStage();
  const { setUser, setSuspended } = useAuth();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [challenge, setChallenge] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const done = (u: SelfUser | null) => (u ? setUser(u) : setSuspended(true));
  const submit = async () => {
    setError(null);
    setBusy(true);
    try {
      if (challenge) {
        const r = await post<{ user: SelfUser | null }>('/auth/login/mfa', { challenge, code });
        done(r.user);
      } else {
        const r = await post<LoginRes>('/auth/login', { identifier: identifier.trim(), password });
        if (r.mfaRequired) setChallenge(r.challenge);
        else done(r.user);
      }
    } catch (e) {
      stage.oops();
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const title = (t: string) => <Text style={{ color: c.foreground, fontSize: 25, fontWeight: '800', letterSpacing: -0.6 }}>{t}</Text>;
  if (challenge) {
    return (
      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><ShieldCheck size={26} color={c.primary} />{title('Two-factor code')}</View>
        <Text style={{ color: c.mutedFg }}>Enter the 6-digit code from your authenticator app.</Text>
        <Input
          value={code}
          onChangeText={(t) => { const v = t.replace(/\D/g, '').slice(0, 6); setCode(v); stage.reading(v); }}
          keyboardType="number-pad"
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
          placeholder="000000"
          autoFocus
          style={{ textAlign: 'center', fontSize: 26, letterSpacing: 10, height: 60 }}
        />
        {!!error && <Text style={{ color: c.destructive }}>{error}</Text>}
        <Button title="Verify" size="lg" onPress={submit} loading={busy} disabled={code.length !== 6} />
        <Button title="Back" variant="ghost" onPress={() => { setChallenge(null); setCode(''); setError(null); }} />
      </View>
    );
  }
  return (
    <View style={{ gap: 12 }}>
      {title(`Log in to ${site.name}`)}
      <Input
        value={identifier} onChangeText={(t) => { setIdentifier(t); stage.reading(t); }} onFocus={() => stage.reading(identifier)}
        placeholder="Email or username" autoCapitalize="none" autoCorrect={false} autoComplete="username" textContentType="username" returnKeyType="next"
      />
      <Input
        value={password} onChangeText={setPassword} onFocus={() => stage.secret(false)} onBlur={() => stage.secret(null)} onReveal={stage.secret}
        placeholder="Password" secureTextEntry autoComplete="current-password" textContentType="password" returnKeyType="go" onSubmitEditing={submit}
      />
      {!!error && <Text style={{ color: c.destructive }}>{error}</Text>}
      <Text onPress={() => void Linking.openURL(`${SITE_URL}/forgot-password`)} style={{ color: c.mutedFg, alignSelf: 'flex-end', fontWeight: '600', paddingVertical: 4 }}>Forgot your password?</Text>
      <Button title="Log in" size="lg" onPress={submit} loading={busy} disabled={!identifier.trim() || !password} />
      {features.registrationEnabled && (
        <Pressable onPress={() => router.push('/signup')} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 12 }}>
          <Text style={{ color: c.mutedFg, fontSize: 15 }}>New here?</Text>
          <Text style={{ color: c.primary, fontSize: 15, fontWeight: '700' }}>Create an account</Text>
          <ArrowRight size={16} color={c.primary} />
        </Pressable>
      )}
      <Text style={{ color: c.mutedFg, textAlign: 'center', fontSize: 12.5 }}>
        By continuing you agree to our <Text onPress={() => void Linking.openURL(`${SITE_URL}/terms`)} style={{ color: c.primary }}>Terms</Text> and{' '}
        <Text onPress={() => void Linking.openURL(`${SITE_URL}/privacy`)} style={{ color: c.primary }}>Privacy Policy</Text>.
      </Text>
    </View>
  );
}
