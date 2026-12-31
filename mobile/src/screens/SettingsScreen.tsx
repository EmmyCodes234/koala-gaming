import React, { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, Pressable, ScrollView, TextInput, ActivityIndicator, Alert, KeyboardAvoidingView, Platform,
} from 'react-native';
import { useSafeAreaInsets as useInsetsTop } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/navigation/RootNavigator';
import { apiFetch } from '@/api/client';
import { useAuth } from '@/auth/AuthContext';
import { colors, fonts } from '@/theme/tokens';

type Props = NativeStackScreenProps<RootStackParamList, 'Settings'>;

export function SettingsScreen({ navigation }: Props) {
  const insets = useInsetsTop();
  const { user, refresh, signOut } = useAuth();
  const [form, setForm] = useState({ fullName: '', bio: '', countryCode: '', avatarUrl: '' });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setForm({
      fullName: user.fullName ?? '',
      bio: user.bio ?? '',
      countryCode: user.countryCode ?? '',
      avatarUrl: user.avatarUrl ?? '',
    });
  }, [user?.id]);

  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  async function save() {
    setError(null);
    setNotice(null);
    if (form.fullName.trim().length < 2) { setError('Full name must be between 2 and 60 characters.'); return; }
    setBusy(true);
    try {
      await apiFetch('/api/auth/me', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: form.fullName.trim(),
          bio: form.bio.trim(),
          countryCode: form.countryCode.trim().toUpperCase(),
          avatarUrl: form.avatarUrl.trim(),
        }),
      });
      await refresh();
      setNotice('Profile saved.');
    } catch (e: any) {
      setError(e?.message || 'Could not save profile.');
    } finally { setBusy(false); }
  }

  async function doSignOut() {
    Alert.alert('Sign out?', 'You will need to sign in again to play.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign out',
        style: 'destructive',
        onPress: async () => {
          await signOut();
          const root = (navigation as any).getParent?.()?.getParent?.();
          if (root?.reset) root.reset({ index: 0, routes: [{ name: 'Login' }] });
        },
      },
    ]);
  }

  const field = (label: string, key: keyof typeof form, placeholder: string, multiline = false, helper?: string) => (
    <View>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        value={form[key]}
        onChangeText={set(key)}
        placeholder={placeholder}
        placeholderTextColor={colors.faint}
        style={[styles.input, multiline && styles.inputMulti]}
        multiline={multiline}
        textAlignVertical={multiline ? 'top' : 'auto'}
        autoCapitalize={key === 'countryCode' ? 'characters' : 'none'}
        autoCorrect={false}
      />
      {helper ? <Text style={styles.helper}>{helper}</Text> : null}
    </View>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[styles.container, { paddingTop: insets.top + 6 }]}>
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.column}>
            <Pressable onPress={() => navigation.goBack()} style={{ marginBottom: 10 }}><Text style={styles.backLink}>← Profile</Text></Pressable>
            <Text style={styles.pageTitle}>Edit profile</Text>
            <Text style={styles.pageSub}>Signed in as @{user?.handle ?? ''}</Text>

            {error ? <View style={styles.errorBox}><Text style={styles.errorText}>{error}</Text></View> : null}
            {notice ? <View style={styles.noticeBox}><Text style={styles.noticeText}>{notice}</Text></View> : null}

            {field('FULL NAME', 'fullName', 'Your name')}
            {field('BIO', 'bio', 'A line about you', true)}
            {field('COUNTRY CODE', 'countryCode', 'NG', false, 'Two letters, e.g. NG, US, GB')}
            {field('AVATAR URL', 'avatarUrl', 'https://… or /avatars/…', false, 'Leave as-is for your Koala avatar')}

            <Pressable style={[styles.saveBtn, busy && styles.btnDisabled]} onPress={() => void save()} disabled={busy}>
              {busy ? <ActivityIndicator color="#181715" /> : <Text style={styles.saveBtnText}>SAVE CHANGES</Text>}
            </Pressable>

            <View style={styles.infoCard}>
              <Text style={styles.infoTitle}>Appearance</Text>
              <Text style={styles.infoBody}>Dark — matching the web app&rsquo;s default. Board themes and sounds live in web Settings for now.</Text>
            </View>

            <Pressable style={styles.signOutBtn} onPress={() => void doSignOut()}>
              <Text style={styles.signOutText}>Sign out</Text>
            </Pressable>
          </View>
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scrollContent: { paddingHorizontal: 12, paddingBottom: 32 },
  column: { width: '100%', maxWidth: 540, alignSelf: 'center' },
  pageTitle: { color: colors.ink, fontSize: 28, fontFamily: fonts.extraBold, letterSpacing: -0.5 },
  pageSub: { color: colors.muted, fontSize: 14, fontFamily: fonts.regular, marginTop: 4, marginBottom: 16 },
  backLink: { color: colors.muted, fontSize: 15, fontFamily: fonts.bold },
  label: { color: colors.muted, fontSize: 11, fontFamily: fonts.bold, letterSpacing: 0.8, marginBottom: 8, marginTop: 14 },
  helper: { color: colors.faint, fontSize: 11, fontFamily: fonts.regular, marginTop: 5 },
  input: {
    backgroundColor: colors.rail, color: colors.ink, borderRadius: 10, borderWidth: 1,
    borderColor: colors.lineStrong, paddingHorizontal: 12, paddingVertical: 12, fontSize: 15, fontFamily: fonts.regular,
  },
  inputMulti: { minHeight: 84 },
  saveBtn: {
    marginTop: 24, backgroundColor: colors.gold, borderRadius: 12, paddingVertical: 14,
    borderBottomWidth: 4, borderBottomColor: colors.goldEdge, alignItems: 'center',
  },
  saveBtnText: { color: '#181715', fontSize: 14, fontFamily: fonts.extraBold, letterSpacing: 0.5 },
  btnDisabled: { opacity: 0.45 },
  infoCard: {
    marginTop: 24, borderRadius: 12, borderWidth: 1, borderColor: colors.line,
    backgroundColor: colors.surface, padding: 14,
  },
  infoTitle: { color: colors.ink, fontSize: 13, fontFamily: fonts.bold },
  infoBody: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular, marginTop: 4, lineHeight: 18 },
  signOutBtn: {
    marginTop: 20, borderRadius: 11, backgroundColor: 'rgba(224,62,82,0.12)', borderWidth: 1,
    borderColor: 'rgba(224,62,82,0.35)', paddingVertical: 13, alignItems: 'center',
  },
  signOutText: { color: colors.crimsonInk, fontSize: 13, fontFamily: fonts.bold },
  errorBox: {
    backgroundColor: 'rgba(224,62,82,0.12)', borderRadius: 12, padding: 12, marginBottom: 12,
    borderWidth: 1, borderColor: 'rgba(224,62,82,0.25)',
  },
  errorText: { color: colors.crimsonInk, fontSize: 13, fontFamily: fonts.medium, lineHeight: 19 },
  noticeBox: {
    backgroundColor: 'rgba(34,153,104,0.12)', borderRadius: 12, padding: 12, marginBottom: 12,
    borderWidth: 1, borderColor: 'rgba(34,153,104,0.35)',
  },
  noticeText: { color: colors.emeraldInk, fontSize: 13, fontFamily: fonts.bold },
});
