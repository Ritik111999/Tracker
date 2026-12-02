import type { LucideIcon } from 'lucide-react-native';
import React from 'react';
import { View } from 'react-native';

import { useTheme } from '../../theme/ThemeProvider';
import { AppText } from './AppText';
import { Button } from './Button';

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
  compact?: boolean;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
  secondaryLabel,
  onSecondary,
  compact = false,
}: EmptyStateProps) {
  const theme = useTheme();

  return (
    <View
      style={{
        alignItems: 'center',
        gap: theme.spacing.sm,
        paddingHorizontal: theme.spacing.lg,
        paddingVertical: compact ? theme.spacing.xl : theme.spacing.giant,
      }}
    >
      {Icon ? (
        <View
          style={{
            alignItems: 'center',
            backgroundColor: theme.colors.primarySoft,
            borderRadius: theme.radii.xl,
            height: 64,
            justifyContent: 'center',
            marginBottom: theme.spacing.xs,
            width: 64,
          }}
        >
          <Icon color={theme.colors.primary} size={28} strokeWidth={1.8} />
        </View>
      ) : null}
      <AppText variant="subheading" align="center">
        {title}
      </AppText>
      {description ? (
        <AppText
          variant="small"
          color={theme.colors.textMuted}
          align="center"
          style={{ maxWidth: 320 }}
        >
          {description}
        </AppText>
      ) : null}
      {actionLabel && onAction ? (
        <Button
          label={actionLabel}
          onPress={onAction}
          style={{ marginTop: theme.spacing.sm, minWidth: 180 }}
        />
      ) : null}
      {secondaryLabel && onSecondary ? (
        <Button
          label={secondaryLabel}
          onPress={onSecondary}
          variant="ghost"
          size="sm"
        />
      ) : null}
    </View>
  );
}
