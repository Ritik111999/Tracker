import {
  DarkTheme,
  DefaultTheme,
  NavigationContainer,
  type LinkingOptions,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React from 'react';

import { APP_SCHEME } from '../config';
import { useAuth } from '../providers/AuthProvider';
import { SplashScreen } from '../screens/SplashScreen';
import { useTheme } from '../theme/ThemeProvider';
import { AppNavigator } from './AppNavigator';
import { AuthNavigator } from './AuthNavigator';
import type { RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();

const linking: LinkingOptions<RootStackParamList> = {
  prefixes: [`${APP_SCHEME}://`],
  config: {
    screens: {
      Auth: {
        screens: {
          Login: 'login',
          Register: 'register',
          ForgotPassword: 'forgot-password',
          ResetPassword: 'reset-password',
        },
      },
      App: {
        screens: {
          MainTabs: {
            screens: {
              Home: 'home',
              Expenses: 'expenses',
              Balances: 'balances',
              Profile: 'profile',
            },
          },
          TripPicker: 'trips',
          CreateTrip: 'trips/new',
          JoinTrip: 'join',
          TripMembers: 'trips/:tripId/members',
          ExpenseDetails: 'trips/:tripId/expenses/:expenseId',
        },
      },
    },
  },
};

export function RootNavigator() {
  const theme = useTheme();
  const { status } = useAuth();

  if (status === 'loading') {
    return <SplashScreen />;
  }

  const base = theme.isDark ? DarkTheme : DefaultTheme;
  const navigationTheme = {
    ...base,
    dark: theme.isDark,
    colors: {
      ...base.colors,
      background: theme.colors.background,
      card: theme.colors.surface,
      border: theme.colors.border,
      notification: theme.colors.secondary,
      primary: theme.colors.primary,
      text: theme.colors.text,
    },
  };

  return (
    <NavigationContainer linking={linking} theme={navigationTheme}>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {status === 'authenticated' ? (
          <Stack.Screen name="App" component={AppNavigator} />
        ) : (
          <Stack.Screen name="Auth" component={AuthNavigator} />
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}
