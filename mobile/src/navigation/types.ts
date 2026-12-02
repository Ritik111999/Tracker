import type {NavigatorScreenParams} from '@react-navigation/native';

export type AuthStackParamList = {
  Login: undefined;
  Register: undefined;
  ForgotPassword: undefined;
  ResetPassword: {token?: string; email?: string} | undefined;
  JoinTrip: {token?: string} | undefined;
};

export type TripStackParamList = {
  TripList: undefined;
  CreateTrip: {tripId?: number} | undefined;
  JoinTrip: {token?: string} | undefined;
};

export type MainTabParamList = {
  Home: undefined;
  Expenses: undefined;
  Add: undefined;
  Balances: undefined;
  Profile: undefined;
};

export type AppStackParamList = {
  MainTabs: NavigatorScreenParams<MainTabParamList> | undefined;
  ExpenseDetail: {expenseId: number};
  ExpenseForm: {
    expenseId?: number;
    duplicateId?: number;
    personal?: boolean;
    scanId?: number;
    date?: string;
  } | undefined;
  ReceiptScanner: {expenseId?: number} | undefined;
  ReceiptReview: {scanId?: number; imageUri?: string; expenseId?: number} | undefined;
  ReceiptGallery: {expenseId?: number} | undefined;
  Members: undefined;
  MemberDetail: {memberId: number};
  InviteMembers: undefined;
  JoinTrip: {token?: string} | undefined;
  PersonalExpenses: undefined;
  Categories: undefined;
  Analytics: undefined;
  Reports: undefined;
  Notifications: undefined;
  Activity: undefined;
  Budget: undefined;
  BudgetSettings: {budgetId?: number; categoryId?: number} | undefined;
  Fund: undefined;
  Deposits: undefined;
  TripSummary: undefined;
  TripSettings: undefined;
  Settings: undefined;
  ChangePassword: undefined;
  SettlementHistory: undefined;
  SettleUp: {toMemberId?: number; fromMemberId?: number} | undefined;
  SavedSplitGroups: undefined;
  ExpenseTemplates: undefined;
};
