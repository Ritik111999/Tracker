import { AlertTriangle } from 'lucide-react-native';
import React from 'react';
import { View } from 'react-native';

import { errorMessage } from '../../lib/format';
import { useTheme } from '../../theme/ThemeProvider';
import { AppText } from './AppText';
import { Button } from './Button';

interface ErrorStateProps {
  error: unknown;
  title?: string;
  onRetry?: () => void;
  compact?: boolean;
}

export function ErrorState({
  error,
  title = 'Something went wrong',
  onRetry,
  compact = false,
}: ErrorStateProps) {
  const theme = useTheme();

  return (
    <View
      style={{
        alignItems: 'center',
        gap: theme.spacing.sm,
        padding: compact ? theme.spacing.lg : theme.spacing.giant,
      }}
    >
      <View
        style={{
          alignItems: 'center',
          backgroundColor: theme.colors.dangerSoft,
          borderRadius: theme.radii.xl,
          height: 56,
          justifyContent: 'center',
          width: 56,
        }}
      >
        <AlertTriangle color={theme.colors.danger} size={24} />
      </View>
      <AppText variant="subheading" align="center">
        {title}
      </AppText>
      <AppText
        variant="small"
        color={theme.colors.textMuted}
        align="center"
        style={{ maxWidth: 320 }}
      >
        {errorMessage(error)}
      </AppText>
      {onRetry ? (
        <Button
          label="Try again"
          onPress={onRetry}
          variant="outline"
          style={{ marginTop: theme.spacing.xs }}
        />
      ) : null}
    </View>
  );
}
