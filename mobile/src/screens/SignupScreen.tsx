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
import { AtSignIcon, UserIcon, MailIcon, LockIcon } from '@/components/UiIcons';
import { CountryField, CountryPickerModal } from '@/components/CountryPickerModal';

type Props = NativeStackScreenProps<RootStackParamList, 'Signup'>;

export function SignupScreen({ navigation }: Props) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { signUp } = useAuth();
  const [form, setForm] = useState({ handle: '', fullName: '', email: '', countryCode: 'NG', password: '', confirmPassword: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [countryPickerOpen, setCountryPickerOpen] = useState(false);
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

  const fields: Array<{ key: keyof typeof form; label: string; icon: React.ReactNode; placeholder: string; secure?: boolean; cap?: 'none' | 'words' | 'characters'; keyboardType?: 'email-address' | 'default' }> = [
    { key: 'handle', label: 'HANDLE', icon: <AtSignIcon size={18} />, placeholder: 'yourhandle', cap: 'none' },
    { key: 'fullName', label: 'FULL NAME', icon: <UserIcon size={18} />, placeholder: 'Your name', cap: 'words' },
    { key: 'email', label: 'EMAIL', icon: <MailIcon size={18} />, placeholder: 'you@example.com', cap: 'none', keyboardType: 'email-address' },
    { key: 'password', label: 'PASSWORD', icon: <LockIcon size={18} />, placeholder: 'At least 8 characters', secure: true, cap: 'none' },
    { key: 'confirmPassword', label: 'CONFIRM PASSWORD', icon: <LockIcon size={18} />, placeholder: 'Repeat password', secure: true, cap: 'none' },
  ];

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Pressable onPress={() => navigation.goBack()} style={{ marginBottom: 6 }} hitSlop={8}><Text style={styles.back}>← Back</Text></Pressable>
        <View style={styles.hero}>
          <BadgeArt badgeId="first_win" size={92} />
        </View>
        <Text style={styles.title}>Create your Koala</Text>
        <Text style={styles.sub}>One account for your games, stats, and streaks.</Text>

        {error ? <View style={styles.errorBox}><Text style={styles.errorText}>{error}</Text></View> : null}

        {fields.map((f) => (
          <React.Fragment key={f.key}>
            <AuthField
              label={f.label}
              icon={f.icon}
              value={form[f.key]}
              onChangeText={set(f.key)}
              placeholder={f.placeholder}
              autoCapitalize={f.cap ?? 'none'}
              autoCorrect={false}
              secure={f.secure}
              keyboardType={f.keyboardType}
              returnKeyType={f.key === 'confirmPassword' ? 'done' : 'next'}
              onSubmitEditing={f.key === 'confirmPassword' ? onSubmit : undefined}
            />
            {f.key === 'email' ? (
              <CountryField value={form.countryCode} onPress={() => setCountryPickerOpen(true)} />
            ) : null}
          </React.Fragment>
        ))}

        <View style={{ marginTop: 24 }}>
          <KoalaButton label="CREATE ACCOUNT" onPress={onSubmit} loading={busy} />
        </View>

        <Pressable onPress={() => navigation.navigate('Login')} style={{ marginTop: 18 }}>
          <Text style={styles.link}>Already have an account? <Text style={styles.linkGold}>Sign in</Text></Text>
        </Pressable>
      </ScrollView>
      <CountryPickerModal
        visible={countryPickerOpen}
        value={form.countryCode}
        onSelect={(code) => setForm((f) => ({ ...f, countryCode: code }))}
        onClose={() => setCountryPickerOpen(false)}
      />
    </KeyboardAvoidingView>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
    container: { flexGrow: 1, paddingHorizontal: 28, paddingTop: 48, paddingBottom: 40 },
    back: { color: colors.muted, fontSize: 15, fontFamily: fonts.medium },
    hero: { alignItems: 'center', marginTop: 6, marginBottom: 14 },
    title: { fontSize: 32, fontFamily: fonts.extraBold, color: colors.ink, letterSpacing: -0.5, marginBottom: 8, textAlign: 'center' },
    sub: { fontSize: 16, lineHeight: 24, color: colors.ink2, marginBottom: 10, textAlign: 'center' },
    link: { color: colors.ink2, fontSize: 15, textAlign: 'center' },
    linkGold: { color: colors.goldInk, fontFamily: fonts.bold },
    errorBox: { backgroundColor: 'rgba(224,62,82,0.12)', borderRadius: 14, padding: 12, marginBottom: 6, borderWidth: 1, borderColor: 'rgba(224,62,82,0.25)' },
    errorText: { color: colors.crimsonInk, fontSize: 14, lineHeight: 20 },
  });
}
