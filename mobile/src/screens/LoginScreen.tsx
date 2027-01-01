import React, { useState, useMemo } from 'react';
import { View, Text, StyleSheet, TextInput, Pressable, KeyboardAvoidingView, Platform, ScrollView, ActivityIndicator } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/navigation/RootNavigator';
import { useAuth } from '@/auth/AuthContext';
import { colors, fonts } from '@/theme/tokens';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';
import { KoalaMark } from '@/components/KoalaMark';

type Props = NativeStackScreenProps<RootStackParamList, 'Login'>;

export function LoginScreen({ navigation }: Props) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { signIn } = useAuth();
  const [handle, setHandle] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit() {
    setError(null);
    if (!handle.trim() || !password) { setError('Enter your handle and password.'); return; }
    setBusy(true);
    try {
      await signIn(handle.trim(), password);
      navigation.reset({ index: 0, routes: [{ name: 'Main' }] });
    } catch (e: any) {
      setError(e?.message || 'Could not sign in.');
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

        <Text style={styles.title}>Welcome back</Text>
        <Text style={styles.sub}>Sign in to play bots and track your stats.</Text>

        {error ? <View style={styles.errorBox}><Text style={styles.errorText}>{error}</Text></View> : null}

        <Text style={styles.label}>HANDLE</Text>
        <TextInput
          style={styles.input}
          value={handle}
          onChangeText={setHandle}
          placeholder="@yourhandle"
          placeholderTextColor={colors.faint}
          autoCapitalize="none"
          autoCorrect={false}
        />

        <Text style={styles.label}>PASSWORD</Text>
        <TextInput
          style={styles.input}
          value={password}
          onChangeText={setPassword}
          placeholder="Your password"
          placeholderTextColor={colors.faint}
          secureTextEntry
        />

        <Pressable style={[styles.cta, busy && { opacity: 0.7 }]} onPress={onSubmit} disabled={busy}>
          {busy ? <ActivityIndicator color="#1a2a16" /> : <Text style={styles.ctaText}>SIGN IN</Text>}
        </Pressable>

        <Pressable onPress={() => navigation.navigate('ForgotPassword')} style={{ marginTop: 14 }}>
          <Text style={styles.link}>Forgot your password? <Text style={styles.linkGold}>Reset it</Text></Text>
        </Pressable>

        <Pressable onPress={() => navigation.navigate('Signup')} style={{ marginTop: 18 }}>
          <Text style={styles.link}>New here? <Text style={styles.linkGold}>Create an account</Text></Text>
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
  });
}
