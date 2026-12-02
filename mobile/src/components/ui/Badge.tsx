import type { LucideIcon } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '../../theme/ThemeProvider';
import { AppText } from './AppText';

export type BadgeTone =
  | 'neutral'
  | 'primary'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info';

interface BadgeProps {
  label: string;
  tone?: BadgeTone;
  icon?: LucideIcon;
  dot?: boolean;
}

export function Badge({
  label,
  tone = 'neutral',
  icon: Icon,
  dot = false,
}: BadgeProps) {
  const theme = useTheme();
  const palette =
    tone === 'primary'
      ? [theme.colors.primarySoft, theme.colors.primary]
      : tone === 'success'
        ? [theme.colors.successSoft, theme.colors.success]
        : tone === 'warning'
          ? [theme.colors.warningSoft, theme.colors.warning]
          : tone === 'danger'
            ? [theme.colors.dangerSoft, theme.colors.danger]
            : tone === 'info'
              ? [theme.colors.infoSoft, theme.colors.info]
              : [theme.colors.surfaceMuted, theme.colors.textMuted];
  const [background, foreground] = palette;

  return (
    <View
      style={[
        styles.badge,
        { backgroundColor: background, borderRadius: theme.radii.pill },
      ]}
    >
      {dot ? (
        <View
          style={[styles.dot, { backgroundColor: foreground }]}
        />
      ) : null}
      {Icon ? <Icon color={foreground} size={12} strokeWidth={2.4} /> : null}
      <AppText
        variant="smallStrong"
        color={foreground}
        style={styles.label}
        numberOfLines={1}
      >
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    flexDirection: 'row',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  dot: {
    borderRadius: 3,
    height: 6,
    width: 6,
  },
  label: {
    fontSize: 11,
    lineHeight: 15,
  },
});
