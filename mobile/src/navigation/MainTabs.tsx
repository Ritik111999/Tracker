import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import React from 'react';

import { useTrips } from '../providers/TripProvider';
import { BalancesScreen } from '../screens/balances/BalancesScreen';
import { ExpensesScreen } from '../screens/expenses/ExpensesScreen';
import { HomeScreen } from '../screens/home/HomeScreen';
import { ProfileScreen } from '../screens/profile/ProfileScreen';
import type { AppScreenProps, MainTabParamList } from './types';
import { AppTabBar } from './AppTabBar';

const Tab = createBottomTabNavigator<MainTabParamList>();

function QuickAddScreen() {
  return null;
}

export function MainTabs({
  navigation,
}: AppScreenProps<'MainTabs'>) {
  const { activeTripId } = useTrips();

  return (
    <Tab.Navigator
      initialRouteName="Home"
      screenOptions={{
        headerShown: false,
        lazy: false,
      }}
      tabBar={props => (
        <AppTabBar
          {...props}
          onAddPress={() => {
            if (activeTripId) {
              navigation.navigate('ExpenseForm', { tripId: activeTripId });
            } else {
              navigation.navigate('CreateTrip');
            }
          }}
        />
      )}
    >
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Expenses" component={ExpensesScreen} />
      <Tab.Screen name="QuickAdd" component={QuickAddScreen} />
      <Tab.Screen name="Balances" component={BalancesScreen} />
      <Tab.Screen name="Profile" component={ProfileScreen} />
    </Tab.Navigator>
  );
}
