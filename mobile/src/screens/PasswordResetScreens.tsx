import React, { useEffect, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, TextInput, Pressable, KeyboardAvoidingView, Platform, ScrollView, ActivityIndicator,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/navigation/RootNavigator';
import { apiFetch, setToken } from '@/api/client';
import { useAuth } from '@/auth/AuthContext';
import { fonts } from '@/theme/tokens';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';
import { KoalaMark } from '@/components/KoalaMark';

type ForgotProps = NativeStackScreenProps<RootStackParamList, 'ForgotPassword'>;
type ResetProps = NativeStackScreenProps<RootStackParamList, 'ResetPassword'>;

// Web parity: signed-out password recovery (/reset-password + forgot flow).
// The email link lands on the web reset page; with deep linking enabled the
// same code also opens ResetPassword here via koala://reset-password?code=…

export function ForgotPasswordScreen({ navigation }: ForgotProps) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [identifier, setIdentifier] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function onSubmit() {
    setError(null);
    if (!identifier.trim()) { setError('Enter your Koala handle or email address.'); return; }
    setBusy(true);
    try {
      await apiFetch('/api/auth/forgot-password', {
        method: 'POST',
        auth: false,
        body: JSON.stringify({ identifier: identifier.trim() }),
      });
      setDone(true);
    } catch (e: any) {
      setError(e?.message || 'Could not send the reset email right now.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.brand}>
          <View style={styles.badge}><KoalaMark size={40} color="#173d2f" inner="#f7eed6" /></View>
          <Text style={styles.wordmark}>Koala<Text style={styles.dot}>.</Text></Text>
        </View>

        <Text style={styles.title}>Forgot password?</Text>
        <Text style={styles.sub}>
          Enter the handle or email on your account and we&apos;ll email you a reset link.
        </Text>

        {error ? <View style={styles.errorBox}><Text style={styles.errorText}>{error}</Text></View> : null}

        {done ? (
          <View style={styles.infoBox}>
            <Text style={styles.infoText}>
              If an account matches that handle or email, a reset link is on the way. Open it on this device to set a new password here, or on the web to finish in your browser.
            </Text>
          </View>
        ) : (
          <>
            <Text style={styles.label}>HANDLE OR EMAIL</Text>
            <TextInput
              style={styles.input}
              value={identifier}
              onChangeText={setIdentifier}
              placeholder="@yourhandle or you@example.com"
              placeholderTextColor={colors.faint}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
            />
            <Pressable style={[styles.cta, busy && { opacity: 0.7 }]} onPress={onSubmit} disabled={busy}>
              {busy ? <ActivityIndicator color="#1a2a16" /> : <Text style={styles.ctaText}>SEND RESET LINK</Text>}
            </Pressable>
          </>
        )}

        <Pressable onPress={() => navigation.goBack()} style={{ marginTop: 18 }}>
          <Text style={styles.link}>Back to <Text style={styles.linkGold}>Sign in</Text></Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function ResetPasswordScreen({ navigation, route }: ResetProps) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { refresh } = useAuth();
  const routeCode = (route.params as { code?: string } | undefined)?.code ?? '';
  const [code, setCode] = useState(routeCode);
  const [checking, setChecking] = useState(Boolean(routeCode));
  const [valid, setValid] = useState(false);
  const [handle, setHandle] = useState('');
  const [invalidReason, setInvalidReason] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!routeCode) return;
    let active = true;
    void (async () => {
      try {
        const data = await apiFetch<{ valid?: boolean; handle?: string; reason?: string }>(
          `/api/auth/reset-password?code=${encodeURIComponent(routeCode)}`,
          { auth: false },
        );
        if (!active) return;
        if (data.valid) {
          setValid(true);
          setHandle(data.handle ?? '');
        } else {
          setValid(false);
          setInvalidReason(data.reason ?? 'This reset link has expired or has already been used.');
        }
      } catch {
        if (active) {
          setValid(false);
          setInvalidReason('Could not check your reset link right now.');
        }
      } finally {
        if (active) setChecking(false);
      }
    })();
    return () => { active = false; };
  }, [routeCode]);

  async function onSubmit() {
    setError(null);
    const useCode = (routeCode || code).trim();
    if (!useCode) { setError('Paste the reset code from your email to continue.'); return; }
    if (newPassword !== confirmPassword) { setError('Passwords do not match.'); return; }
    setBusy(true);
    try {
      const data = await apiFetch<{ ok?: boolean; token?: string }>(
        '/api/auth/reset-password',
        {
          method: 'POST',
          auth: false,
          body: JSON.stringify({ code: useCode, newPassword, confirmPassword }),
        },
      );
      if (data.token) await setToken(data.token);
      await refresh();
      navigation.reset({ index: 0, routes: [{ name: 'Main' }] });
    } catch (e: any) {
      setError(e?.message || 'Could not reset your password.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.brand}>
          <View style={styles.badge}><KoalaMark size={40} color="#173d2f" inner="#f7eed6" /></View>
          <Text style={styles.wordmark}>Koala<Text style={styles.dot}>.</Text></Text>
        </View>

        <Text style={styles.title}>Set a new password</Text>
        <Text style={styles.sub}>
          {handle ? `For @${handle}. Choose a new password to get back in.` : 'Choose a new password to get back in.'}
        </Text>

        {error ? <View style={styles.errorBox}><Text style={styles.errorText}>{error}</Text></View> : null}

        {checking ? (
          <View style={styles.checkingRow}>
            <ActivityIndicator color={colors.gold} />
            <Text style={styles.sub}>Checking your reset link…</Text>
          </View>
        ) : routeCode && !valid ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{invalidReason || 'This reset link has expired or has already been used.'}</Text>
          </View>
        ) : (
          <>
            {!routeCode ? (
              <>
                <Text style={styles.label}>RESET CODE</Text>
                <TextInput
                  style={styles.input}
                  value={code}
                  onChangeText={setCode}
                  placeholder="Paste the code from your reset email"
                  placeholderTextColor={colors.faint}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </>
            ) : null}

            <Text style={styles.label}>NEW PASSWORD</Text>
            <TextInput
              style={styles.input}
              value={newPassword}
              onChangeText={setNewPassword}
              placeholder="New password"
              placeholderTextColor={colors.faint}
              secureTextEntry
            />

            <Text style={styles.label}>CONFIRM PASSWORD</Text>
            <TextInput
              style={styles.input}
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              placeholder="Repeat new password"
              placeholderTextColor={colors.faint}
              secureTextEntry
            />

            <Pressable style={[styles.cta, busy && { opacity: 0.7 }]} onPress={onSubmit} disabled={busy}>
              {busy ? <ActivityIndicator color="#1a2a16" /> : <Text style={styles.ctaText}>RESET PASSWORD</Text>}
            </Pressable>
          </>
        )}

        <Pressable onPress={() => navigation.navigate('ForgotPassword')} style={{ marginTop: 18 }}>
          <Text style={styles.link}>Link expired? <Text style={styles.linkGold}>Request a new one</Text></Text>
        </Pressable>
        <Pressable onPress={() => navigation.navigate('Login')} style={{ marginTop: 10 }}>
          <Text style={styles.link}>Back to <Text style={styles.linkGold}>Sign in</Text></Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
    container: { flexGrow: 1, paddingHorizontal: 28, paddingTop: 90, paddingBottom: 40 },
    brand: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 32 },
    badge: { width: 54, height: 54, borderRadius: 16, backgroundColor: colors.gold, alignItems: 'center', justifyContent: 'center' },
    wordmark: { fontSize: 34, fontFamily: fonts.extraBold, color: colors.ink, letterSpacing: -0.5 },
    dot: { color: colors.gold },
    title: { fontSize: 34, fontFamily: fonts.extraBold, color: colors.ink, letterSpacing: -0.5, marginBottom: 8 },
    sub: { fontSize: 16, lineHeight: 24, color: colors.ink2, marginBottom: 22 },
    checkingRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    label: { color: colors.muted, fontSize: 12, fontFamily: fonts.extraBold, letterSpacing: 1.1, marginBottom: 8, marginTop: 10 },
    input: {
      backgroundColor: colors.rail, color: colors.ink, borderRadius: 10, paddingHorizontal: 16, paddingVertical: 15,
      fontSize: 16, borderWidth: 1, borderColor: colors.lineStrong,
    },
    cta: { marginTop: 26, backgroundColor: colors.gold, borderRadius: 12, paddingVertical: 13, borderBottomWidth: 4, borderBottomColor: colors.goldEdge, alignItems: 'center' },
    ctaText: { color: '#1a2a16', fontSize: 16, fontFamily: fonts.extraBold, letterSpacing: 0.5 },
    link: { color: colors.ink2, fontSize: 15, textAlign: 'center' },
    linkGold: { color: colors.goldInk, fontFamily: fonts.bold },
    errorBox: { backgroundColor: 'rgba(224,62,82,0.12)', borderRadius: 12, padding: 12, marginBottom: 10, borderWidth: 1, borderColor: 'rgba(224,62,82,0.25)' },
    errorText: { color: '#ff8a98', fontSize: 14, lineHeight: 20 },
    infoBox: { backgroundColor: 'rgba(34,153,104,0.12)', borderRadius: 12, padding: 14, borderWidth: 1, borderColor: 'rgba(34,153,104,0.3)' },
    infoText: { color: colors.ink2, fontSize: 14, lineHeight: 20 },
  });
}
