import React, { useState, useMemo } from 'react';
import { View, Text, StyleSheet, TextInput, Pressable, KeyboardAvoidingView, Platform, ScrollView, ActivityIndicator } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/navigation/RootNavigator';
import { useAuth } from '@/auth/AuthContext';
import { colors, fonts } from '@/theme/tokens';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';

type Props = NativeStackScreenProps<RootStackParamList, 'Signup'>;

export function SignupScreen({ navigation }: Props) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { signUp } = useAuth();
  const [form, setForm] = useState({ handle: '', fullName: '', email: '', countryCode: 'NG', password: '', confirmPassword: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof form) => (v: string) => setForm(f => ({ ...f, [k]: v }));

  async function onSubmit() {
    setError(null);
    if (!form.handle.trim() || !form.fullName.trim() || !form.email.trim() || !form.password) {
      setError('Fill in all fields to continue.'); return;
    }
    if (form.password !== form.confirmPassword) { setError('Passwords do not match.'); return; }
    setBusy(true);
    try {
      await signUp({
        handle: form.handle.trim(),
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        countryCode: form.countryCode.trim().toUpperCase() || 'NG',
        password: form.password,
        confirmPassword: form.confirmPassword,
      });
      navigation.reset({ index: 0, routes: [{ name: 'Main' }] });
    } catch (e: any) {
      setError(e?.message || 'Could not create account.');
    } finally {
      setBusy(false);
    }
  }

  const fields: Array<{ key: keyof typeof form; label: string; placeholder: string; secure?: boolean; cap?: 'none' | 'words' | 'characters' }> = [
    { key: 'handle', label: 'HANDLE', placeholder: 'yourhandle', cap: 'none' },
    { key: 'fullName', label: 'FULL NAME', placeholder: 'Your name', cap: 'words' },
    { key: 'email', label: 'EMAIL', placeholder: 'you@example.com', cap: 'none' },
    { key: 'countryCode', label: 'COUNTRY CODE', placeholder: 'NG', cap: 'characters' },
    { key: 'password', label: 'PASSWORD', placeholder: 'At least 8 characters', secure: true, cap: 'none' },
    { key: 'confirmPassword', label: 'CONFIRM PASSWORD', placeholder: 'Repeat password', secure: true, cap: 'none' },
  ];

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Pressable onPress={() => navigation.goBack()} style={{ marginBottom: 10 }}><Text style={styles.back}>← Back</Text></Pressable>
        <Text style={styles.title}>Create your Koala</Text>
        <Text style={styles.sub}>One account for your games, stats, and streaks.</Text>

        {error ? <View style={styles.errorBox}><Text style={styles.errorText}>{error}</Text></View> : null}

        {fields.map(f => (
          <View key={f.key}>
            <Text style={styles.label}>{f.label}</Text>
            <TextInput
              style={styles.input}
              value={form[f.key]}
              onChangeText={set(f.key)}
              placeholder={f.placeholder}
              placeholderTextColor={colors.faint}
              autoCapitalize={f.cap ?? 'none'}
              autoCorrect={false}
              secureTextEntry={f.secure}
            />
          </View>
        ))}

        <Pressable style={[styles.cta, busy && { opacity: 0.7 }]} onPress={onSubmit} disabled={busy}>
          {busy ? <ActivityIndicator color="#1a2a16" /> : <Text style={styles.ctaText}>CREATE ACCOUNT</Text>}
        </Pressable>

        <Pressable onPress={() => navigation.navigate('Login')} style={{ marginTop: 18 }}>
          <Text style={styles.link}>Already have an account? <Text style={styles.linkGold}>Sign in</Text></Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
  container: { flexGrow: 1, paddingHorizontal: 28, paddingTop: 64, paddingBottom: 40 },
  back: { color: colors.muted, fontSize: 15, fontFamily: fonts.medium },
  title: { fontSize: 32, fontFamily: fonts.extraBold, color: colors.ink, letterSpacing: -0.5, marginBottom: 8, marginTop: 8 },
  sub: { fontSize: 16, lineHeight: 24, color: colors.ink2, marginBottom: 18 },
  label: { color: colors.muted, fontSize: 12, fontFamily: fonts.extraBold, letterSpacing: 1.1, marginBottom: 8, marginTop: 10 },
  input: {
    backgroundColor: colors.rail, color: colors.ink, borderRadius: 10, paddingHorizontal: 16, paddingVertical: 14,
    fontSize: 16, borderWidth: 1, borderColor: colors.lineStrong,
  },
  cta: { marginTop: 26, backgroundColor: colors.gold, borderRadius: 12, paddingVertical: 13, borderBottomWidth: 4, borderBottomColor: colors.goldEdge, alignItems: 'center' },
  ctaText: { color: '#1a2a16', fontSize: 16, fontFamily: fonts.extraBold, letterSpacing: 0.5 },
  link: { color: colors.ink2, fontSize: 15, textAlign: 'center' },
  linkGold: { color: colors.goldInk, fontFamily: fonts.bold },
  errorBox: { backgroundColor: 'rgba(224,62,82,0.12)', borderRadius: 12, padding: 12, marginBottom: 10, borderWidth: 1, borderColor: 'rgba(224,62,82,0.25)' },
  errorText: { color: '#ff8a98', fontSize: 14, lineHeight: 20 },
  });
}
