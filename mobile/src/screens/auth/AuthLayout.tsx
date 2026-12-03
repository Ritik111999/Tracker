import React from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import appIcon from '../../assets/app-icon.png';
import { APP_NAME } from '../../config';
import { AppText } from '../../components/ui';
import { useTheme } from '../../theme/ThemeProvider';

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
}: AuthLayoutProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={{ backgroundColor: theme.colors.background, flex: 1 }}
    >
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          paddingBottom: Math.max(insets.bottom, theme.spacing.xl),
          paddingHorizontal: theme.spacing.xl,
          paddingTop: insets.top + theme.spacing.xl,
        }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View
          style={{
            alignItems: 'center',
            flexDirection: 'row',
            gap: theme.spacing.sm,
            marginBottom: theme.spacing.huge,
          }}
        >
          <Image
            source={appIcon}
            style={{
              borderRadius: theme.radii.sm,
              height: 40,
              width: 40,
            }}
          />
          <AppText variant="heading">{APP_NAME}</AppText>
        </View>

        <AppText variant="display" style={{ marginBottom: theme.spacing.xs }}>
          {title}
        </AppText>
        <AppText
          variant="body"
          color={theme.colors.textMuted}
          style={{ marginBottom: theme.spacing.xxl }}
        >
          {subtitle}
        </AppText>

        <View
          style={{
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.border,
            borderRadius: theme.radii.xl,
            borderWidth: 1,
            padding: theme.spacing.xl,
          }}
        >
          {children}
        </View>

        {footer ? (
          <View style={{ marginTop: theme.spacing.xl }}>{footer}</View>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
