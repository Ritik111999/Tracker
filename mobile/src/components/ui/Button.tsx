import type { LucideIcon } from 'lucide-react-native';
import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { useTheme } from '../../theme/ThemeProvider';
import { AppText } from './AppText';

type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'outline'
  | 'ghost'
  | 'soft'
  | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: LucideIcon;
  iconPosition?: 'left' | 'right';
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  icon: Icon,
  iconPosition = 'left',
  loading = false,
  disabled = false,
  fullWidth = false,
  style,
  accessibilityLabel,
}: ButtonProps) {
  const theme = useTheme();
  const isDisabled = disabled || loading;
  const height = size === 'sm' ? 40 : size === 'lg' ? 56 : 48;
  const horizontalPadding =
    size === 'sm' ? theme.spacing.md : theme.spacing.xl;
  const iconSize = size === 'sm' ? 16 : 18;

  const background =
    variant === 'primary'
      ? theme.colors.primary
      : variant === 'secondary'
        ? theme.colors.secondary
        : variant === 'soft'
          ? theme.colors.primarySoft
          : variant === 'danger'
            ? theme.colors.danger
            : 'transparent';
  const textColor =
    variant === 'primary' || variant === 'danger'
      ? '#FFFFFF'
      : variant === 'secondary'
        ? theme.colors.onSecondary
        : variant === 'soft'
          ? theme.colors.primary
          : variant === 'outline'
            ? theme.colors.text
            : theme.colors.primary;
  const borderColor =
    variant === 'outline' ? theme.colors.borderStrong : 'transparent';

  return (
    <Pressable
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        {
          backgroundColor: background,
          borderColor,
          borderRadius: theme.radii.md,
          borderWidth: variant === 'outline' ? 1 : 0,
          minHeight: height,
          paddingHorizontal: horizontalPadding,
          opacity: isDisabled ? 0.55 : pressed ? 0.86 : 1,
        },
        fullWidth ? styles.fullWidth : null,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={textColor} size="small" />
      ) : (
        <View style={styles.content}>
          {Icon && iconPosition === 'left' ? (
            <Icon color={textColor} size={iconSize} strokeWidth={2.2} />
          ) : null}
          <AppText
            variant="button"
            color={textColor}
            numberOfLines={1}
            style={styles.label}
          >
            {label}
          </AppText>
          {Icon && iconPosition === 'right' ? (
            <Icon color={textColor} size={iconSize} strokeWidth={2.2} />
          ) : null}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
  },
  label: {
    flexShrink: 1,
    textAlign: 'center',
  },
  fullWidth: {
    alignSelf: 'stretch',
  },
});
