import React from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '../../theme/ThemeProvider';

interface ScreenProps {
  children: React.ReactNode;
  scroll?: boolean;
  padded?: boolean;
  topInset?: boolean;
  bottomInset?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  contentContainerStyle?: StyleProp<ViewStyle>;
  style?: StyleProp<ViewStyle>;
  keyboardShouldPersistTaps?: 'always' | 'never' | 'handled';
}

export function Screen({
  children,
  scroll = false,
  padded = true,
  topInset = true,
  bottomInset = true,
  refreshing = false,
  onRefresh,
  contentContainerStyle,
  style,
  keyboardShouldPersistTaps = 'handled',
}: ScreenProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const insetPadding: ViewStyle = {
    paddingTop: (topInset ? insets.top : 0) + (padded ? theme.spacing.lg : 0),
    paddingBottom: bottomInset ? Math.max(insets.bottom, theme.spacing.lg) : 0,
  };
  const contentPadding: ViewStyle | undefined = padded
    ? { paddingHorizontal: theme.spacing.lg }
    : undefined;
  const background = { backgroundColor: theme.colors.background };

  if (scroll) {
    return (
      <ScrollView
        style={[styles.root, background, style]}
        contentContainerStyle={[
          insetPadding,
          contentPadding,
          contentContainerStyle,
        ]}
        keyboardShouldPersistTaps={keyboardShouldPersistTaps}
        showsVerticalScrollIndicator={false}
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={theme.colors.primary}
              colors={[theme.colors.primary]}
            />
          ) : undefined
        }
      >
        {children}
      </ScrollView>
    );
  }

  return (
    <View
      style={[
        styles.root,
        background,
        insetPadding,
        contentPadding,
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
