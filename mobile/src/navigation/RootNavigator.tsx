import React, { useMemo } from 'react';
import { View, Text, StyleSheet, Pressable, Linking } from 'react-native';
import { NavigationContainer, DefaultTheme, createNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, fonts } from '@/theme/tokens';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';
import { SplashScreen } from '@/screens/SplashScreen';
import { OnboardingScreen } from '@/screens/OnboardingScreen';
import { LoginScreen } from '@/screens/LoginScreen';
import { SignupScreen } from '@/screens/SignupScreen';
import { ForgotPasswordScreen, ResetPasswordScreen } from '@/screens/PasswordResetScreens';
import { PlayScreen } from '@/screens/PlayScreen';
import { WatchScreen } from '@/screens/WatchScreen';
import { WatchGameScreen } from '@/screens/WatchGameScreen';
import { BotSelectScreen } from '@/screens/BotSelectScreen';
import { ClubsScreen, CreateClubScreen } from '@/screens/ClubsScreen';
import { ClubDetailScreen } from '@/screens/ClubDetailScreen';
import { TournamentsScreen } from '@/screens/TournamentsScreen';
import { TournamentDetailScreen } from '@/screens/TournamentDetailScreen';
import { TournamentTableScreen } from '@/screens/TournamentTableScreen';
import { TournamentSettingsScreen } from '@/screens/TournamentSettingsScreen';
import { TournamentReportScreen } from '@/screens/TournamentReportScreen';
import { TournamentScorecardsScreen } from '@/screens/TournamentScorecardsScreen';
import { DirectorProfileScreen } from '@/screens/DirectorProfileScreen';
import { TournamentQrScreen } from '@/screens/TournamentQrScreen';
import { ProfileScreen } from '@/screens/ProfileScreen';
import { PublicProfileScreen } from '@/screens/PublicProfileScreen';
import { SettingsScreen } from '@/screens/SettingsScreen';
import { RanksScreen } from '@/screens/RanksScreen';
import { GameSetupScreen } from '@/screens/GameSetupScreen';
import { GameScreen } from '@/screens/GameScreen';
import { ResultScreen } from '@/screens/ResultScreen';
import { AnalyzerScreen } from '@/screens/AnalyzerScreen';
import { ImportAnalyzeScreen } from '@/screens/ImportAnalyzeScreen';
import { NavPlayIcon, NavWatchIcon, NavBotsIcon, NavClubsIcon } from '@/components/NavIcons';

// Route names used across screens (each stack registers a subset).
export type RootStackParamList = {
  Splash: undefined;
  Onboarding: undefined;
  Login: undefined;
  Signup: undefined;
  ForgotPassword: undefined;
  ResetPassword: { code?: string } | undefined;
  Main: undefined;
  PlayHub: {
    challenge?: string;
    clubDefaults?: { dictionary?: string; minutesPerSide?: number; challengeRule?: string; rated?: boolean; vegasScoring?: boolean };
  } | undefined;
  WatchList: undefined;
  WatchGame: { gameId: string };
  BotSelect: undefined;
  GameSetup: { botId: string };
  Game: { gameId: string };
  Result: { gameId: string };
  Analyzer: { gameId: string; ply?: number; watch?: boolean };
  ClubsList: undefined;
  CreateClub: undefined;
  ClubDetail: { slug: string };
  Tournaments: {
    clubSlug?: string;
    clubName?: string;
    defaults?: { dictionary?: string; minutesPerSide?: number; overtimeMinutes?: number; challengeRule?: string; rated?: boolean; vegasScoring?: boolean };
  } | undefined;
  TournamentDetail: { slug: string };
  TournamentTable: { slug: string; tableNumber: number };
  TournamentSettings: { slug: string };
  TournamentReport: { slug: string };
  TournamentScorecards: { slug: string };
  DirectorProfile: { handle: string };
  TournamentQr: { slug?: string; token?: string } | undefined;
  Profile: undefined;
  PublicProfile: { handle: string };
  Settings: undefined;
  Ranks: undefined;
  ImportAnalyze: undefined;
};

type MainTabParamList = {
  Play: undefined;
  Watch: undefined;
  Bots: undefined;
  Clubs: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<MainTabParamList>();

export const navigationRef = createNavigationContainerRef<any>();
let pendingNotificationTarget: { url?: string; data?: Record<string, any> } | null = null;

function goToTab(tab: 'Play' | 'Watch' | 'Bots' | 'Clubs', screen: string, params?: Record<string, unknown>) {
  (navigationRef as any).navigate('Main', {
    screen: tab,
    params: params ? { screen, params } : { screen },
  });
}

function navigateNotificationNow(url: string, data: Record<string, any>) {
  const clean = (url || '')
    .replace(/^koala:\/\//, '')
    .replace(/^https?:\/\/[^/]+\//, '')
    .replace(/^\//, '')
    .replace(/^#\//, '');
  const [path, queryString] = clean.split('?');
  const query = new URLSearchParams(queryString || '');
  let match: RegExpMatchArray | null = null;
  if ((match = path.match(/^game\/([^/?#]+)/))) {
    goToTab('Play', 'Game', { gameId: decodeURIComponent(match[1]) });
    return;
  }
  if (path === 'play' || path === '') {
    const rawChallenge = data.challengeHandle || query.get('challenge');
    const challenge = typeof rawChallenge === 'string' && rawChallenge.replace(/^@/, '');
    goToTab('Play', 'PlayHub', challenge ? { challenge } : undefined);
    return;
  }
  if ((match = path.match(/^tournaments\/([^/?#]+)\/table\/(\d+)/))) {
    goToTab('Play', 'TournamentTable', { slug: decodeURIComponent(match[1]), tableNumber: Number(match[2]) });
    return;
  }
  if ((match = path.match(/^tournaments\/([^/?#]+)\/report/))) {
    goToTab('Play', 'TournamentReport', { slug: decodeURIComponent(match[1]) });
    return;
  }
  if ((match = path.match(/^tournaments\/([^/?#]+)/))) {
    goToTab('Play', 'TournamentDetail', { slug: decodeURIComponent(match[1]) });
    return;
  }
  if ((match = path.match(/^clubs\/([^/?#]+)/))) {
    goToTab('Clubs', 'ClubDetail', { slug: decodeURIComponent(match[1]) });
    return;
  }
  if ((match = path.match(/^watch\/([^/?#]+)/))) {
    goToTab('Watch', 'WatchGame', { gameId: decodeURIComponent(match[1]) });
    return;
  }
  if ((match = path.match(/^u\/([^/?#]+)/))) {
    goToTab('Play', 'PublicProfile', { handle: decodeURIComponent(match[1]) });
    return;
  }
  if (clean) {
    const target = /^https?:\/\//.test(url) ? url : `https://koalas.lol/${clean}`;
    void Linking.openURL(target).catch(() => {});
  }
}

export function navigateFromNotification(url?: string, data?: Record<string, any>) {
  if (!navigationRef.isReady()) {
    pendingNotificationTarget = { url, data };
    return;
  }
  navigateNotificationNow(url || '', data || {});
}


function useScreenOptions() {
  const colors = useKoalaColors();
  return useMemo(
    () => ({
      headerShown: false,
      contentStyle: { backgroundColor: colors.bg },
      animation: 'fade' as const,
    }),
    [colors],
  );
}

// Shared screens registered inside each tab stack (web parity: the same
// game/analyzer/account flows are reachable from every tab).
function gameScreens(StackNav: any) {
  return (
    <>
      <StackNav.Screen name="Game" component={GameScreen} options={{ animation: 'fade', gestureEnabled: false }} />
      <StackNav.Screen name="Result" component={ResultScreen} options={{ animation: 'slide_from_bottom' }} />
      <StackNav.Screen name="Analyzer" component={AnalyzerScreen} options={{ animation: 'slide_from_right' }} />
    </>
  );
}

function tournamentScreens(StackNav: any) {
  return (
    <>
      <StackNav.Screen name="TournamentTable" component={TournamentTableScreen} options={{ animation: 'slide_from_right' }} />
      <StackNav.Screen name="TournamentSettings" component={TournamentSettingsScreen} options={{ animation: 'slide_from_right' }} />
      <StackNav.Screen name="TournamentReport" component={TournamentReportScreen} options={{ animation: 'slide_from_right' }} />
      <StackNav.Screen name="TournamentScorecards" component={TournamentScorecardsScreen} options={{ animation: 'slide_from_right' }} />
      <StackNav.Screen name="DirectorProfile" component={DirectorProfileScreen} options={{ animation: 'slide_from_right' }} />
      <StackNav.Screen name="TournamentQr" component={TournamentQrScreen} options={{ animation: 'slide_from_right' }} />
    </>
  );
}

function exploreScreens(StackNav: any) {
  return (
    <>
      <StackNav.Screen name="ImportAnalyze" component={ImportAnalyzeScreen} options={{ animation: 'slide_from_right' }} />
    </>
  );
}

function accountScreens(StackNav: any) {
  return (
    <>
      <StackNav.Screen name="Profile" component={ProfileScreen} options={{ animation: 'slide_from_right' }} />
      <StackNav.Screen name="PublicProfile" component={PublicProfileScreen} options={{ animation: 'slide_from_right' }} />
      <StackNav.Screen name="Settings" component={SettingsScreen} options={{ animation: 'slide_from_right' }} />
      <StackNav.Screen name="Ranks" component={RanksScreen} options={{ animation: 'slide_from_right' }} />
    </>
  );
}

function PlayStackNav() {
  const S = createNativeStackNavigator<RootStackParamList>();
  const screenOptions = useScreenOptions();
  return (
    <S.Navigator screenOptions={screenOptions}>
      <S.Screen name="PlayHub" component={PlayScreen} />
      <S.Screen name="GameSetup" component={GameSetupScreen} options={{ animation: 'slide_from_right' }} />
      <S.Screen name="WatchGame" component={WatchGameScreen} />
      <S.Screen name="Tournaments" component={TournamentsScreen} options={{ animation: 'slide_from_right' }} />
      <S.Screen name="TournamentDetail" component={TournamentDetailScreen} options={{ animation: 'slide_from_right' }} />
      <S.Screen name="ClubDetail" component={ClubDetailScreen} options={{ animation: 'slide_from_right' }} />
      {tournamentScreens(S)}
      {gameScreens(S)}
      {accountScreens(S)}
      {exploreScreens(S)}
    </S.Navigator>
  );
}

function WatchStackNav() {
  const S = createNativeStackNavigator<RootStackParamList>();
  const screenOptions = useScreenOptions();
  return (
    <S.Navigator screenOptions={screenOptions}>
      <S.Screen name="WatchList" component={WatchScreen} />
      <S.Screen name="WatchGame" component={WatchGameScreen} />
      <S.Screen name="TournamentDetail" component={TournamentDetailScreen} options={{ animation: 'slide_from_right' }} />
      {tournamentScreens(S)}
      {gameScreens(S)}
      {accountScreens(S)}
      {exploreScreens(S)}
    </S.Navigator>
  );
}

function BotsStackNav() {
  const S = createNativeStackNavigator<RootStackParamList>();
  const screenOptions = useScreenOptions();
  return (
    <S.Navigator screenOptions={screenOptions}>
      <S.Screen name="BotSelect" component={BotSelectScreen} />
      <S.Screen name="GameSetup" component={GameSetupScreen} options={{ animation: 'slide_from_right' }} />
      <S.Screen name="WatchGame" component={WatchGameScreen} />
      {gameScreens(S)}
      {accountScreens(S)}
      {exploreScreens(S)}
    </S.Navigator>
  );
}

function ClubsStackNav() {
  const S = createNativeStackNavigator<RootStackParamList>();
  const screenOptions = useScreenOptions();
  return (
    <S.Navigator screenOptions={screenOptions}>
      <S.Screen name="ClubsList" component={ClubsScreen} />
      <S.Screen name="CreateClub" component={CreateClubScreen} options={{ animation: 'slide_from_right' }} />
      <S.Screen name="ClubDetail" component={ClubDetailScreen} options={{ animation: 'slide_from_right' }} />
      <S.Screen name="Tournaments" component={TournamentsScreen} options={{ animation: 'slide_from_right' }} />
      <S.Screen name="TournamentDetail" component={TournamentDetailScreen} options={{ animation: 'slide_from_right' }} />
      <S.Screen name="WatchGame" component={WatchGameScreen} />
      {tournamentScreens(S)}
      {gameScreens(S)}
      {accountScreens(S)}
      {exploreScreens(S)}
    </S.Navigator>
  );
}

const TAB_META: Array<{ name: keyof MainTabParamList; label: string }> = [
  { name: 'Play', label: 'Play' },
  { name: 'Watch', label: 'Watch' },
  { name: 'Bots', label: 'Bots' },
  { name: 'Clubs', label: 'Clubs' },
];

function TabIcon({ name, focused }: { name: string; focused: boolean }) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const opacity = focused ? 1 : 0.75;
  if (name === 'Play') return <View style={{ opacity }}><NavPlayIcon size={23} /></View>;
  if (name === 'Watch') return <View style={{ opacity }}><NavWatchIcon size={23} /></View>;
  if (name === 'Bots') return <View style={{ opacity }}><NavBotsIcon size={23} /></View>;
  return <NavClubsIcon size={23} color={focused ? colors.ink : colors.muted} />;
}

/** Web mobile bottom dock clone (AppShell): rail bar, 4 tabs, safe-area pad.
 *  Hidden on immersive board screens (web `focus` mode). */
function TabBar({ state, navigation }: any) {
  const insets = useSafeAreaInsets();
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const focusedRoute = state.routes[state.index];
  const stackState = focusedRoute?.state as any;
  const activeScreen: string | undefined = stackState?.routes?.[stackState.index]?.name;
  if (activeScreen === 'Game' || activeScreen === 'Analyzer') return null;

  return (
    <View style={[styles.tabBar, { paddingBottom: Math.max(insets.bottom, 8) + 8 }]}>
      {state.routes.map((route: any, index: number) => {
        const meta = TAB_META.find((t) => t.name === route.name);
        const label = meta?.label ?? route.name;
        const focused = state.index === index;
        const onPress = () => {
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) {
            navigation.navigate(route.name);
          }
        };
        return (
          <Pressable
            key={route.key}
            onPress={onPress}
            accessibilityLabel={label}
            accessibilityRole="tab"
            accessibilityState={focused ? { selected: true } : {}}
            style={[styles.tabItem, focused && styles.tabItemActive]}
          >
            <TabIcon name={route.name} focused={focused} />
            <Text style={[styles.tabLabel, focused && styles.tabLabelActive]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function MainTabs() {
  return (
    <Tab.Navigator
      tabBar={(props: any) => <TabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tab.Screen name="Play" component={PlayStackNav} />
      <Tab.Screen name="Watch" component={WatchStackNav} />
      <Tab.Screen name="Bots" component={BotsStackNav} />
      <Tab.Screen name="Clubs" component={ClubsStackNav} />
    </Tab.Navigator>
  );
}

// Web parity deep links: koala://… and https://koalas.lol/… URLs (game and
// watch invites, tournament rooms + QR score entry, public profiles, ranks,
// password-reset emails) open the matching in-app screen.
const linking: any = {
  prefixes: ['koala://', 'https://koalas.lol', 'https://www.koalas.lol'],
  config: {
    screens: {
      Login: 'login',
      Signup: 'signup',
      ForgotPassword: 'forgot-password',
      ResetPassword: 'reset-password',
      Main: {
        screens: {
          Play: {
            screens: {
              PlayHub: 'play',
              Game: 'game/:gameId',
              Tournaments: 'tournaments',
              TournamentDetail: 'tournaments/:slug',
              TournamentTable: {
                path: 'tournaments/:slug/table/:tableNumber',
                parse: { tableNumber: (s: string) => parseInt(s, 10) },
              },
              TournamentSettings: 'tournaments/:slug/settings',
              TournamentReport: 'tournaments/:slug/report',
              TournamentScorecards: 'tournaments/:slug/scorecards',
              TournamentQr: 'tournaments/:slug/qr',
              PublicProfile: 'u/:handle',
              DirectorProfile: 'directors/:handle',
              Ranks: 'ranks',
              ImportAnalyze: 'analyze',
              Profile: 'profile',
              Settings: 'settings',
            },
          },
          Watch: {
            screens: {
              WatchList: 'watch',
              WatchGame: 'watch/:gameId',
            },
          },
          Bots: {
            screens: {
              BotSelect: 'bots',
            },
          },
          Clubs: {
            screens: {
              ClubsList: 'clubs',
              CreateClub: 'clubs/new',
              ClubDetail: 'clubs/:slug',
            },
          },
        },
      },
    },
  },
};

export function RootNavigator() {
  const colors = useKoalaColors();
  const screenOptions = useScreenOptions();
  const theme = useMemo(() => ({
    ...DefaultTheme,
    colors: {
      ...DefaultTheme.colors,
      background: colors.bg,
      card: colors.bg,
      text: colors.ink,
      border: colors.line,
      primary: colors.gold,
    },
  }), [colors]);
  return (
    <NavigationContainer
      ref={navigationRef}
      theme={theme}
      linking={linking}
      onReady={() => {
        if (pendingNotificationTarget) {
          const target = pendingNotificationTarget;
          pendingNotificationTarget = null;
          navigateNotificationNow(target.url || '', target.data || {});
        }
      }}
    >
      <Stack.Navigator initialRouteName="Splash" screenOptions={screenOptions}>
        <Stack.Screen name="Splash" component={SplashScreen} />
        <Stack.Screen name="Onboarding" component={OnboardingScreen} />
        <Stack.Screen name="Login" component={LoginScreen} options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="Signup" component={SignupScreen} options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="ResetPassword" component={ResetPasswordScreen} options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="Main" component={MainTabs} options={{ animation: 'fade', gestureEnabled: false }} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
  tabBar: {
    flexDirection: 'row',
    backgroundColor: colors.rail,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingHorizontal: 8,
    paddingTop: 8,
  },
  tabItem: {
    flex: 1,
    minHeight: 52,
    borderRadius: 11,
    paddingHorizontal: 6,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  tabItemActive: { backgroundColor: colors.surface },
  tabLabel: { color: colors.muted, fontSize: 11, fontFamily: fonts.bold },
  tabLabelActive: { color: colors.ink },
  });
}
