import React from 'react';
import { ActivityIndicator, Image, View } from 'react-native';

import appIcon from '../assets/app-icon.png';
import { APP_NAME } from '../config';
import { useTheme } from '../theme/ThemeProvider';
import { AppText } from '../components/ui';

export function SplashScreen() {
  const theme = useTheme();

  return (
    <View
      style={{
        alignItems: 'center',
        backgroundColor: theme.colors.background,
        flex: 1,
        gap: theme.spacing.md,
        justifyContent: 'center',
      }}
    >
      <Image
        source={appIcon}
        style={{
          borderRadius: theme.radii.xl,
          height: 96,
          marginBottom: theme.spacing.sm,
          width: 96,
        }}
      />
      <AppText variant="display">{APP_NAME}</AppText>
      <AppText variant="small" color={theme.colors.textMuted}>
        Split the trip, keep the friendships.
      </AppText>
      <ActivityIndicator
        color={theme.colors.primary}
        size="small"
        style={{ marginTop: theme.spacing.lg }}
      />
    </View>
  );
}
