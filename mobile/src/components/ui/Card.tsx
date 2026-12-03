import React from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { useTheme } from '../../theme/ThemeProvider';

type CardTone =
  | 'default'
  | 'muted'
  | 'primary'
  | 'secondary'
  | 'success'
  | 'warning'
  | 'danger';

interface CardProps {
  children: React.ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  padded?: boolean;
  tone?: CardTone;
}

export function Card({
  children,
  onPress,
  style,
  padded = true,
  tone = 'default',
}: CardProps) {
  const theme = useTheme();
  const backgroundColor =
    tone === 'muted'
      ? theme.colors.surfaceMuted
      : tone === 'primary'
        ? theme.colors.primarySoft
        : tone === 'secondary'
          ? theme.colors.secondarySoft
          : tone === 'success'
            ? theme.colors.successSoft
            : tone === 'warning'
              ? theme.colors.warningSoft
              : tone === 'danger'
                ? theme.colors.dangerSoft
                : theme.colors.surface;
  const baseStyle: ViewStyle = {
    backgroundColor,
    borderColor: theme.colors.border,
    borderRadius: theme.radii.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: padded ? theme.spacing.lg : 0,
  };

  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        onPress={onPress}
        style={({ pressed }) => [
          baseStyle,
          theme.shadows.card,
          style,
          pressed ? { opacity: 0.88 } : null,
        ]}
      >
        {children}
      </Pressable>
    );
  }

  return (
    <View style={[baseStyle, theme.shadows.card, style]}>{children}</View>
  );
}
