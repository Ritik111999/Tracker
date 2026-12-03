import { ChevronRight } from 'lucide-react-native';
import React from 'react';
import { Pressable, View } from 'react-native';

import { useTheme } from '../../theme/ThemeProvider';
import { AppText } from './AppText';

interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
  right?: React.ReactNode;
}

export function SectionHeader({
  title,
  subtitle,
  actionLabel,
  onAction,
  right,
}: SectionHeaderProps) {
  const theme = useTheme();

  return (
    <View
      style={{
        alignItems: 'center',
        flexDirection: 'row',
        gap: theme.spacing.sm,
        marginBottom: theme.spacing.sm,
      }}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="subheading">{title}</AppText>
        {subtitle ? (
          <AppText variant="small" color={theme.colors.textMuted}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {right}
      {actionLabel && onAction ? (
        <Pressable
          accessibilityRole="button"
          hitSlop={8}
          onPress={onAction}
          style={{ alignItems: 'center', flexDirection: 'row', gap: 2 }}
        >
          <AppText variant="smallStrong" color={theme.colors.primary}>
            {actionLabel}
          </AppText>
          <ChevronRight color={theme.colors.primary} size={16} />
        </Pressable>
      ) : null}
    </View>
  );
}
