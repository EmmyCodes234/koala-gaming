import React, { useState, useMemo } from 'react';
import { View, Text, StyleSheet, Pressable, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/navigation/RootNavigator';
import { useAuth } from '@/auth/AuthContext';
import { fonts } from '@/theme/tokens';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';
import { BadgeArt } from '@/components/BadgeArt';
import { AuthField } from '@/components/AuthField';
import { KoalaButton } from '@/components/KoalaButton';
import { AtSignIcon, LockIcon } from '@/components/UiIcons';

type Props = NativeStackScreenProps<RootStackParamList, 'Login'>;

export function LoginScreen({ navigation }: Props) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { signIn, signInGuest } = useAuth();
  const [handle, setHandle] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [guestBusy, setGuestBusy] = useState(false);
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

  async function onGuest() {
    setError(null);
    setGuestBusy(true);
    try {
      await signInGuest();
      navigation.reset({ index: 0, routes: [{ name: 'Main' }] });
    } catch (e: any) {
      setError(e?.message || 'Could not start a guest session.');
    } finally {
      setGuestBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <BadgeArt badgeId="first_win" size={118} />
        </View>

        <Text style={styles.title}>Play Scrabble. Have fun!</Text>
        <Text style={styles.sub}>Sign in to play bots and track your stats.</Text>

        {error ? <View style={styles.errorBox}><Text style={styles.errorText}>{error}</Text></View> : null}

        <AuthField
          label="HANDLE"
          icon={<AtSignIcon size={18} />}
          value={handle}
          onChangeText={setHandle}
          placeholder="@yourhandle"
          autoCapitalize="none"
          autoCorrect={false}
        />
        <AuthField
          label="PASSWORD"
          icon={<LockIcon size={18} />}
          value={password}
          onChangeText={setPassword}
          placeholder="Your password"
          secure
          onSubmitEditing={onSubmit}
        />

        <View style={{ marginTop: 22 }}>
          <KoalaButton label="SIGN IN" onPress={onSubmit} loading={busy} disabled={guestBusy} />
        </View>

        <View style={styles.dividerRow}>
          <View style={styles.dividerLine} />
          <Text style={styles.dividerText}>OR</Text>
          <View style={styles.dividerLine} />
        </View>

        <KoalaButton label="Play as Guest" variant="secondary" onPress={onGuest} loading={guestBusy} disabled={busy} />

        <Pressable onPress={() => navigation.navigate('ForgotPassword')} style={{ marginTop: 18 }}>
          <Text style={styles.link}>Forgot your password? <Text style={styles.linkGold}>Reset it</Text></Text>
        </Pressable>

        <Pressable onPress={() => navigation.navigate('Signup')} style={{ marginTop: 14 }}>
          <Text style={styles.link}>New here? <Text style={styles.linkGold}>Create an account</Text></Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
    container: { flexGrow: 1, paddingHorizontal: 28, paddingTop: 56, paddingBottom: 40 },
    hero: { alignItems: 'center', marginBottom: 20 },
    title: { fontSize: 32, lineHeight: 38, fontFamily: fonts.extraBold, color: colors.ink, letterSpacing: -0.5, marginBottom: 8, textAlign: 'center' },
    sub: { fontSize: 16, lineHeight: 24, color: colors.ink2, marginBottom: 22, textAlign: 'center' },
    dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginVertical: 18 },
    dividerLine: { flex: 1, height: 1, backgroundColor: colors.lineStrong },
    dividerText: { color: colors.muted2, fontSize: 12, fontFamily: fonts.extraBold, letterSpacing: 1.5 },
    link: { color: colors.ink2, fontSize: 15, textAlign: 'center' },
    linkGold: { color: colors.goldInk, fontFamily: fonts.bold },
    errorBox: { backgroundColor: 'rgba(224,62,82,0.12)', borderRadius: 14, padding: 12, marginBottom: 6, borderWidth: 1, borderColor: 'rgba(224,62,82,0.25)' },
    errorText: { color: colors.crimsonInk, fontSize: 14, lineHeight: 20 },
  });
}
