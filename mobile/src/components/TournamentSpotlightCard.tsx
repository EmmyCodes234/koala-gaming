// Chess.com-style featured tournament card: section heading sits outside the
// card; dark elevated surface with soft gradient, status pill, 3D emblem tile,
// bold title, muted supporting line and a full-width bevelled gold CTA.
import React, { useMemo } from 'react';
import { View, Text, StyleSheet, Pressable, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { fonts } from '@/theme/tokens';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';
import { TrophyTileIcon, ArrowRightIcon } from '@/components/TileIcons';

export type TournamentSpotlightItem = {
  tournamentId?: string;
  slug?: string;
  tournamentName?: string;
  eyebrow?: string;
  line: string;
  href: string;
  ctaLabel: string;
  urgency: number;
  moreCount: number;
};

function eyebrowFor(item: TournamentSpotlightItem): string {
  return item.eyebrow ?? (
    item.urgency >= 95 ? 'Live now'
      : item.urgency >= 90 ? 'Your move'
        : item.urgency >= 70 ? 'Result filed'
          : item.urgency >= 60 ? 'Round in progress'
            : item.urgency >= 40 ? "You're entered"
              : 'Update'
  );
}

export function TournamentSpotlightCard({
  item,
  onPress,
  sectionTitle,
  sectionRightLabel = 'All events',
  onSectionRight,
  style,
}: {
  item: TournamentSpotlightItem;
  onPress: () => void;
  sectionTitle?: string;
  sectionRightLabel?: string;
  onSectionRight?: () => void;
  style?: ViewStyle;
}) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const eyebrow = eyebrowFor(item);
  const title = item.tournamentName || item.line.split(' · ')[0];
  const detail = item.line.startsWith(title)
    ? item.line.slice(title.length).replace(/^\s*·\s*/, '').trim()
    : item.line;
  const live = item.urgency >= 90;
  const warm = item.urgency >= 40;

  return (
    <View style={[styles.section, style]}>
      {sectionTitle ? (
        <View style={styles.sectionHead}>
          <Text style={styles.sectionTitle}>{sectionTitle}</Text>
          {onSectionRight ? (
            <Pressable onPress={onSectionRight} hitSlop={8} style={styles.allLink}>
              <Text style={styles.allText}>{sectionRightLabel}</Text>
              <ArrowRightIcon size={13} color={colors.muted} />
            </Pressable>
          ) : null}
        </View>
      ) : null}

      <Pressable
        onPress={onPress}
        style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
        accessibilityRole="button"
        accessibilityLabel={`${eyebrow}: ${title}. ${item.ctaLabel}`}
      >
        <LinearGradient
          colors={[colors.surface2, colors.surface] as unknown as [string, string]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.gradient}
        >
          <View style={styles.topRow}>
            <View style={[styles.pill, live ? styles.pillLive : warm ? styles.pillWarm : styles.pillMuted]}>
              <View style={[styles.pillDot, { backgroundColor: live ? colors.emeraldInk : warm ? colors.goldInk : colors.muted }]} />
              <Text style={[styles.pillText, { color: live ? colors.emeraldInk : warm ? colors.goldInk : colors.ink2 }]}>
                {eyebrow}
              </Text>
            </View>
            {item.moreCount > 0 ? (
              <Text style={styles.moreTag}>+{item.moreCount} more</Text>
            ) : null}
          </View>

          <View style={styles.mainRow}>
            <View style={styles.emblem}>
              <LinearGradient
                colors={['#2f604d', '#18392d'] as const}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.emblemFill}
              >
                <View style={styles.emblemHighlight} />
                <TrophyTileIcon size={28} color="#f5c642" />
              </LinearGradient>
            </View>
            <View style={styles.textCol}>
              <Text numberOfLines={2} style={styles.title}>{title}</Text>
              {detail ? <Text numberOfLines={2} style={styles.detail}>{detail}</Text> : null}
            </View>
          </View>

          <View style={styles.ctaOuter}>
            <LinearGradient
              colors={['#3A372F', '#2E2B26'] as const}
              start={{ x: 0, y: 0 }}
              end={{ x: 0, y: 1 }}
              style={styles.ctaFace}
            >
              <Text style={styles.ctaText}>{item.ctaLabel}</Text>
              <ArrowRightIcon size={15} color={colors.goldInk} />
            </LinearGradient>
          </View>
        </LinearGradient>
      </Pressable>
    </View>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
    section: { marginBottom: 18 },
    sectionHead: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
      marginBottom: 10, paddingHorizontal: 2,
    },
    sectionTitle: { color: colors.ink, fontSize: 18, fontFamily: fonts.bold, letterSpacing: -0.3 },
    allLink: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    allText: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.medium },
    card: {
      borderRadius: 18, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.surface,
      overflow: 'hidden',
      shadowColor: '#000000', shadowOpacity: 0.3, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 5,
    },
    cardPressed: { transform: [{ translateY: 1 }], opacity: 0.96 },
    gradient: { padding: 16, gap: 14 },
    topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    pill: {
      flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, borderWidth: 1,
      paddingHorizontal: 9, paddingVertical: 4,
    },
    pillLive: { backgroundColor: 'rgba(34,153,104,0.14)', borderColor: 'rgba(34,153,104,0.38)' },
    pillWarm: { backgroundColor: 'rgba(245,184,0,0.11)', borderColor: 'rgba(245,184,0,0.34)' },
    pillMuted: { backgroundColor: colors.wash, borderColor: colors.line },
    pillDot: { width: 6, height: 6, borderRadius: 3 },
    pillText: { fontSize: 11, fontFamily: fonts.extraBold, letterSpacing: 0.2 },
    moreTag: { color: colors.muted2, fontSize: 11.5, fontFamily: fonts.medium, fontVariant: ['tabular-nums'] },
    mainRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    emblem: {
      width: 56, height: 56, borderRadius: 16, overflow: 'hidden', flexShrink: 0,
      borderWidth: 1, borderColor: 'rgba(245,198,66,0.22)', backgroundColor: '#12352b',
      shadowColor: '#000000', shadowOpacity: 0.25, shadowRadius: 6, shadowOffset: { width: 0, height: 3 }, elevation: 3,
    },
    emblemFill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    emblemHighlight: {
      position: 'absolute', left: 0, right: 0, top: 0, height: 1,
      backgroundColor: 'rgba(255,255,255,0.18)',
    },
    textCol: { flex: 1, minWidth: 0 },
    title: { color: colors.ink, fontSize: 17, fontFamily: fonts.extraBold, letterSpacing: -0.2, lineHeight: 22 },
    detail: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.medium, lineHeight: 18, marginTop: 4 },
    ctaOuter: { borderRadius: 12, backgroundColor: '#1B1915', paddingBottom: 4 },
    ctaFace: {
      minHeight: 46, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
      paddingHorizontal: 18,
    },
    ctaText: { color: colors.ink, fontSize: 14, fontFamily: fonts.extraBold, letterSpacing: 0.2 },
  });
}
