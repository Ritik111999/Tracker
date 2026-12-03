import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React from 'react';

import { ActivityScreen } from '../screens/activity/ActivityScreen';
import { TemplatesAndRecurringScreen } from '../screens/automation/TemplatesAndRecurringScreen';
import { BudgetsScreen } from '../screens/budgets/BudgetsScreen';
import { DepositsScreen } from '../screens/deposits/DepositsScreen';
import { ExpenseDetailsScreen } from '../screens/expenses/ExpenseDetailsScreen';
import { ExpenseFormScreen } from '../screens/expenses/ExpenseFormScreen';
import { FundScreen } from '../screens/fund/FundScreen';
import { NotificationsScreen } from '../screens/notifications/NotificationsScreen';
import { PendingSyncScreen } from '../screens/offline/PendingSyncScreen';
import { PersonalExpenseFormScreen } from '../screens/personal/PersonalExpenseFormScreen';
import { PersonalExpensesScreen } from '../screens/personal/PersonalExpensesScreen';
import { ChangePasswordScreen } from '../screens/profile/ChangePasswordScreen';
import { ProfileEditScreen } from '../screens/profile/ProfileEditScreen';
import { ReceiptGalleryScreen } from '../screens/receipts/ReceiptGalleryScreen';
import { ReportsScreen } from '../screens/reports/ReportsScreen';
import { SettlementHistoryScreen } from '../screens/settlements/SettlementHistoryScreen';
import { SettleUpScreen } from '../screens/settlements/SettleUpScreen';
import { CategoriesScreen } from '../screens/trips/CategoriesScreen';
import { CreateTripScreen } from '../screens/trips/CreateTripScreen';
import { EditTripScreen } from '../screens/trips/EditTripScreen';
import { JoinTripScreen } from '../screens/trips/JoinTripScreen';
import { MemberDetailsScreen } from '../screens/trips/MemberDetailsScreen';
import { OfflineMapScreen } from '../screens/trips/OfflineMapScreen';
import { TripMembersScreen } from '../screens/trips/TripMembersScreen';
import { TripPickerScreen } from '../screens/trips/TripPickerScreen';
import { TripSettingsScreen } from '../screens/trips/TripSettingsScreen';
import { ViewShareScreen } from '../screens/trips/ViewShareScreen';
import { MainTabs } from './MainTabs';
import type { AppStackParamList } from './types';

const Stack = createNativeStackNavigator<AppStackParamList>();

export function AppNavigator() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
      }}
    >
      <Stack.Screen name="MainTabs" component={MainTabs} />
      <Stack.Screen
        name="TripPicker"
        component={TripPickerScreen}
        options={{ presentation: 'modal' }}
      />
      <Stack.Screen
        name="CreateTrip"
        component={CreateTripScreen}
        options={{ presentation: 'modal' }}
      />
      <Stack.Screen name="EditTrip" component={EditTripScreen} />
      <Stack.Screen name="ViewShare" component={ViewShareScreen} />
      <Stack.Screen name="OfflineMap" component={OfflineMapScreen} />
      <Stack.Screen name="TripSettings" component={TripSettingsScreen} />
      <Stack.Screen name="Categories" component={CategoriesScreen} />
      <Stack.Screen
        name="JoinTrip"
        component={JoinTripScreen}
        options={{ presentation: 'modal' }}
      />
      <Stack.Screen
        name="ExpenseForm"
        component={ExpenseFormScreen}
        options={{ presentation: 'modal' }}
      />
      <Stack.Screen name="ExpenseDetails" component={ExpenseDetailsScreen} />
      <Stack.Screen name="ReceiptGallery" component={ReceiptGalleryScreen} />
      <Stack.Screen name="TripMembers" component={TripMembersScreen} />
      <Stack.Screen name="MemberDetails" component={MemberDetailsScreen} />
      <Stack.Screen
        name="SettleUp"
        component={SettleUpScreen}
        options={{ presentation: 'modal' }}
      />
      <Stack.Screen
        name="SettlementHistory"
        component={SettlementHistoryScreen}
      />
      <Stack.Screen name="Budgets" component={BudgetsScreen} />
      <Stack.Screen
        name="PersonalExpenses"
        component={PersonalExpensesScreen}
      />
      <Stack.Screen
        name="PersonalExpenseForm"
        component={PersonalExpenseFormScreen}
        options={{ presentation: 'modal' }}
      />
      <Stack.Screen name="Fund" component={FundScreen} />
      <Stack.Screen name="Deposits" component={DepositsScreen} />
      <Stack.Screen name="Reports" component={ReportsScreen} />
      <Stack.Screen name="Activity" component={ActivityScreen} />
      <Stack.Screen name="Notifications" component={NotificationsScreen} />
      <Stack.Screen name="ProfileEdit" component={ProfileEditScreen} />
      <Stack.Screen name="ChangePassword" component={ChangePasswordScreen} />
      <Stack.Screen
        name="Templates"
        component={TemplatesAndRecurringScreen}
      />
      <Stack.Screen
        name="RecurringExpenses"
        component={TemplatesAndRecurringScreen}
      />
      <Stack.Screen
        name="SavedSplitGroups"
        component={TemplatesAndRecurringScreen}
      />
      <Stack.Screen
        name="PendingSync"
        component={PendingSyncScreen}
        options={{ presentation: 'modal' }}
      />
    </Stack.Navigator>
  );
}
