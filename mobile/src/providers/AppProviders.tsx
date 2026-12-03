import React from 'react';
import { StatusBar, StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useTheme, ThemeProvider } from '../theme/ThemeProvider';
import { AuthProvider } from './AuthProvider';
import { OfflineQueueProvider } from './OfflineQueueProvider';
import { QueryProvider } from './QueryProvider';
import { ToastProvider } from './ToastProvider';
import { TrackingProvider } from './TrackingProvider';
import { TripProvider } from './TripProvider';

function ThemedStatusBar() {
  const theme = useTheme();

  return (
    <StatusBar barStyle={theme.isDark ? 'light-content' : 'dark-content'} />
  );
}

export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <ThemeProvider>
          <QueryProvider>
            <AuthProvider>
              <ToastProvider>
                <TripProvider>
                  <OfflineQueueProvider>
                    <TrackingProvider>
                      <ThemedStatusBar />
                      {children}
                    </TrackingProvider>
                  </OfflineQueueProvider>
                </TripProvider>
              </ToastProvider>
            </AuthProvider>
          </QueryProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
