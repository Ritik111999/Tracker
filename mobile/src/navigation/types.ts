import type {
  BottomTabNavigationProp,
  BottomTabScreenProps,
} from '@react-navigation/bottom-tabs';
import type {
  CompositeNavigationProp,
  NavigatorScreenParams,
} from '@react-navigation/native';
import type {
  NativeStackNavigationProp,
  NativeStackScreenProps,
} from '@react-navigation/native-stack';

export type MainTabParamList = {
  Home: undefined;
  Expenses: undefined;
  QuickAdd: undefined;
  Balances: undefined;
  Profile: undefined;
};

export type AppStackParamList = {
  MainTabs: NavigatorScreenParams<MainTabParamList> | undefined;
  TripPicker: undefined;
  CreateTrip:
    | {
        template?: {
          name?: string;
          destination?: string;
          description?: string | null;
          currency?: string;
          timezone?: string;
          planned_budget_minor?: number | null;
          per_person_budget_minor?: number | null;
        };
      }
    | undefined;
  EditTrip: { tripId: number };
  ViewShare: { tripId: number };
  OfflineMap: {
    tripId: number;
    focusExpenseId?: number;
    pickKey?: string;
    initialLocationName?: string;
    initialLatitude?: number | null;
    initialLongitude?: number | null;
  };
  TripMembers: { tripId: number };
  MemberDetails: { tripId: number; memberId: number };
  TripSettings: { tripId: number };
  Categories: { tripId: number };
  JoinTrip: { token?: string } | undefined;
  ExpenseDetails: { tripId: number; expenseId: number };
  ExpenseForm:
    | {
        tripId?: number;
        expenseId?: number;
        ocrScanId?: number;
        receiptId?: number;
        duplicateFromId?: number;
        initialLocationName?: string;
        initialLatitude?: number;
        initialLongitude?: number;
        initialTitle?: string;
      }
    | undefined;
  ReceiptGallery: { tripId: number };
  PersonalExpenses: { tripId: number };
  PersonalExpenseForm: {
    tripId: number;
    personalExpenseId?: number;
  };
  SettleUp: {
    tripId: number;
    fromMemberId?: number;
    toMemberId?: number;
    amountMinor?: number;
  };
  SettlementHistory: { tripId: number };
  Fund: { tripId: number };
  Budgets: { tripId: number };
  Deposits: { tripId: number };
  Reports: { tripId: number; endTrip?: boolean };
  Activity: { tripId: number };
  Notifications: undefined;
  PendingSync: undefined;
  ProfileEdit: undefined;
  ChangePassword: undefined;
  Templates: { tripId: number };
  RecurringExpenses: { tripId: number };
  SavedSplitGroups: { tripId: number };
};

export type AuthStackParamList = {
  Login: undefined;
  Register: undefined;
  ForgotPassword: undefined;
  ResetPassword: { token?: string; email?: string } | undefined;
};

export type RootStackParamList = {
  Auth: NavigatorScreenParams<AuthStackParamList> | undefined;
  App: NavigatorScreenParams<AppStackParamList> | undefined;
};

export type TabScreenNavigationProp<
  T extends keyof MainTabParamList,
> = CompositeNavigationProp<
  BottomTabNavigationProp<MainTabParamList, T>,
  NativeStackNavigationProp<AppStackParamList>
>;

export type TabScreenProps<T extends keyof MainTabParamList> =
  BottomTabScreenProps<MainTabParamList, T>;

export type AppScreenProps<T extends keyof AppStackParamList> =
  NativeStackScreenProps<AppStackParamList, T>;

export type AuthScreenProps<T extends keyof AuthStackParamList> =
  NativeStackScreenProps<AuthStackParamList, T>;

export type AppNavigation = NativeStackNavigationProp<AppStackParamList>;
