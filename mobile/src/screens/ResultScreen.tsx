import React, { useEffect } from 'react';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/navigation/RootNavigator';
import { colors } from '@/theme/tokens';

type Props = NativeStackScreenProps<RootStackParamList, 'Result'>;

/**
 * Legacy route: finished games now stay in the game room and show the web
 * PostGameCard below the rack (full parity), so any old navigation here simply
 * hands over to the live room view.
 */
export function ResultScreen({ navigation, route }: Props) {
  useEffect(() => {
    navigation.replace('Game', { gameId: route.params.gameId });
  }, [navigation, route.params.gameId]);
  return (
    <View style={styles.center}>
      <ActivityIndicator color={colors.gold} />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
});
