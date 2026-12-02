import React from 'react';
import { ActivityIndicator, View } from 'react-native';

import { useTheme } from '../../theme/ThemeProvider';
import { AppText } from './AppText';

export function LoadingView({ message }: { message?: string }) {
  const theme = useTheme();

  return (
    <View
      style={{
        alignItems: 'center',
        flex: 1,
        gap: theme.spacing.md,
        justifyContent: 'center',
        padding: theme.spacing.xl,
      }}
    >
      <ActivityIndicator color={theme.colors.primary} size="large" />
      {message ? (
        <AppText variant="small" color={theme.colors.textMuted}>
          {message}
        </AppText>
      ) : null}
    </View>
  );
}
