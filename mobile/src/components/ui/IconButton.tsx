import type { LucideIcon } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { useTheme } from '../../theme/ThemeProvider';

interface IconButtonProps {
  icon: LucideIcon;
  onPress?: () => void;
  accessibilityLabel: string;
  color?: string;
  size?: number;
  variant?: 'plain' | 'soft' | 'surface' | 'primary';
  disabled?: boolean;
}

export function IconButton({
  icon: Icon,
  onPress,
  accessibilityLabel,
  color,
  size = 20,
  variant = 'plain',
  disabled = false,
}: IconButtonProps) {
  const theme = useTheme();
  const backgroundColor =
    variant === 'primary'
      ? theme.colors.primary
      : variant === 'soft'
        ? theme.colors.primarySoft
        : variant === 'surface'
          ? theme.colors.surface
          : 'transparent';
  const iconColor =
    color ??
    (variant === 'primary'
      ? theme.colors.onPrimary
      : variant === 'soft'
        ? theme.colors.primary
        : theme.colors.textMuted);

  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        {
          backgroundColor,
          borderRadius: theme.radii.sm,
          opacity: disabled ? 0.4 : pressed ? 0.65 : 1,
        },
      ]}
    >
      <Icon color={iconColor} size={size} strokeWidth={2} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    height: 36,
    justifyContent: 'center',
    width: 36,
  },
});
