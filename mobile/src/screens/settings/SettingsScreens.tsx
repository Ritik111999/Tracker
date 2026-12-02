import React, {useState} from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {NativeStackScreenProps} from '@react-navigation/native-stack';
import {useForm, Controller} from 'react-hook-form';
import {z} from 'zod';
import {zodResolver} from '@hookform/resolvers/zod';
import {
  ArrowLeft,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  Server,
  ShieldCheck,
  Smartphone,
  Trash2,
  UserRound,
} from 'lucide-react-native';
import {AuthApi} from '../../api';
import {errorFieldMap, errorMessage, getApiBaseUrl, setApiBaseUrl} from '../../api/client';
import {AppStackParamList} from '../../navigation/types';
import {useAuth} from '../../store/AuthContext';
import {useTheme, fonts, radius, ThemeMode} from '../../theme';
import {useToast} from '../../store/ToastContext';
import {
  Badge,
  Button,
  Card,
  Chip,
  IconButton,
  Input,
  SectionHeader,
  Txt,
} from '../../components/ui';
import {FormField, SelectField, SwitchRow} from '../../components/forms';

const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'THB', 'JPY', 'AUD', 'CAD'];
const NOTIFICATION_KEYS: Array<{key: string; label: string; description: string}> = [
  {key: 'expense_activity', label: 'Expense activity', description: 'New expenses, edits, refunds and comments'},
  {key: 'settlements', label: 'Settlements', description: 'Payment reminders and confirmations'},
  {key: 'budgets', label: 'Budget alerts', description: 'When a budget crosses a threshold'},
  {key: 'invitations', label: 'Invitations', description: 'Invites and join requests'},
  {key: 'comments', label: 'Comments', description: 'Replies on expenses you follow'},
];

export function SettingsScreen({navigation}: NativeStackScreenProps<AppStackParamList, 'Settings'>) {
  const {colors, mode, setMode} = useTheme();
  const {user, updateUser, logout} = useAuth();
  const {showToast} = useToast();
  const [name, setName] = useState(user?.name ?? '');
  const [mobile, setMobile] = useState(user?.mobile ?? '');
  const [upi, setUpi] = useState(user?.upi_id ?? '');
  const [currency, setCurrency] = useState(user?.preferred_currency ?? 'INR');
  const [timezone, setTimezone] = useState(user?.timezone ?? 'Asia/Kolkata');
  const [prefs, setPrefs] = useState<Record<string, boolean>>(user?.notification_preferences ?? {});
  const [apiBase, setApiBase] = useState(getApiBaseUrl());
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');

  const saveProfile = async () => {
    if (!name.trim()) {
      showToast('Enter your name', 'error');
      return;
    }
    if (upi && !/^[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}$/.test(upi)) {
      showToast('Enter a valid UPI ID', 'error');
      return;
    }
    setSaving(true);
    try {
      const updated = await AuthApi.updateProfile({
        name: name.trim(),
        mobile: mobile || null,
        upi_id: upi || null,
        preferred_currency: currency,
        timezone,
        theme: mode,
        notification_preferences: prefs,
      });
      updateUser(updated);
      showToast('Profile saved');
    } catch (error) {
      showToast(errorMessage(error), 'error');
    } finally {
      setSaving(false);
    }
  };

  const chooseTheme = (next: ThemeMode) => {
    setMode(next);
    AuthApi.updateProfile({theme: next}).then(updateUser).catch(() => undefined);
  };

  const applyApiBase = () => {
    if (!/^https?:\/\/.+/.test(apiBase.trim())) {
      showToast('Enter a full URL', 'error');
      return;
    }
    setApiBaseUrl(apiBase);
    setApiBase(getApiBaseUrl());
    showToast('Server updated. Sign in again if data does not load.');
  };

  const deleteAccount = async () => {
    if (!deletePassword) {
      showToast('Enter your password', 'error');
      return;
    }
    setDeleting(true);
    try {
      await AuthApi.deleteAccount(deletePassword);
      setDeletePassword('');
      await logout();
    } catch (error) {
      showToast(errorMessage(error), 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <SafeAreaView style={{flex: 1, backgroundColor: colors.bg}} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <IconButton onPress={() => navigation.goBack()}>
          <ArrowLeft size={20} color={colors.text} />
        </IconButton>
        <Txt variant="h2" style={{flex: 1, marginLeft: 8}}>Settings</Txt>
      </View>
      <KeyboardAvoidingView style={{flex: 1}} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{padding: 16, paddingBottom: 60}} keyboardShouldPersistTaps="handled">
          <Card>
            <SectionHeader title="Profile" />
            <Input label="Name" value={name} onChangeText={setName} placeholder="Your name" />
            <Input label="Email" value={user?.email ?? ''} editable={false} />
            <Input label="Mobile" value={mobile} onChangeText={setMobile} keyboardType="phone-pad" placeholder="+91 98765 43210" />
            <Input label="UPI ID" value={upi} onChangeText={setUpi} autoCapitalize="none" placeholder="you@upi" />
            <FormField label="Preferred currency">
              <SelectField options={CURRENCIES.map(code => ({value: code, label: code}))} value={currency} onChange={setCurrency} />
            </FormField>
            <Input label="Timezone" value={timezone} onChangeText={setTimezone} autoCapitalize="none" placeholder="Asia/Kolkata" />
            <Button title="Save profile" onPress={saveProfile} loading={saving} style={{marginTop: 6}} />
          </Card>

          <Card style={{marginTop: 12}}>
            <SectionHeader title="Appearance" subtitle="Choose how GoaSplit looks" />
            <View style={{flexDirection: 'row', gap: 8}}>
              {(['system', 'light', 'dark'] as ThemeMode[]).map(option => (
                <Chip
                  key={option}
                  label={option[0].toUpperCase() + option.slice(1)}
                  selected={mode === option}
                  onPress={() => chooseTheme(option)}
                />
              ))}
            </View>
          </Card>

          <Card style={{marginTop: 12}}>
            <SectionHeader title="Notifications" subtitle="Pick what is worth buzzing about" />
            {NOTIFICATION_KEYS.map(item => (
              <SwitchRow
                key={item.key}
                label={item.label}
                description={item.description}
                value={prefs[item.key] ?? true}
                onValueChange={value => setPrefs(current => ({...current, [item.key]: value}))}
              />
            ))}
            <Button title="Save notification settings" variant="soft" onPress={saveProfile} loading={saving} style={{marginTop: 12}} />
          </Card>

          <Card style={{marginTop: 12}}>
            <SectionHeader title="Security" />
            <Pressable onPress={() => navigation.navigate('ChangePassword')} style={styles.row}>
              <KeyRound size={18} color={colors.textSoft} />
              <Txt variant="small" style={{flex: 1, marginLeft: 10}}>Change password</Txt>
              <Badge label="Recommended" tone="warning" />
            </Pressable>
            <Pressable onPress={() => navigation.navigate('Settings')} style={styles.row}>
              <Smartphone size={18} color={colors.textSoft} />
              <Txt variant="small" style={{flex: 1, marginLeft: 10}}>Sessions</Txt>
              <Txt variant="caption" color={colors.muted}>This device</Txt>
            </Pressable>
          </Card>

          <Card style={{marginTop: 12}}>
            <SectionHeader title="Developer" subtitle="Point the app at your API" />
            <Input
              label="API base URL"
              value={apiBase}
              onChangeText={setApiBase}
              autoCapitalize="none"
              autoCorrect={false}
              icon={Server}
            />
            <Button title="Apply server URL" variant="soft" onPress={applyApiBase} />
          </Card>

          <Card style={{marginTop: 12}}>
            <SectionHeader title="Danger zone" />
            <Button title="Sign out" variant="outline" icon={LogOut} onPress={logout} />
            <Txt variant="label" color={colors.danger} style={{marginTop: 18, marginBottom: 6}}>Delete account</Txt>
            <Txt variant="caption" color={colors.muted} style={{lineHeight: 18, marginBottom: 10}}>
              Permanently removes your account. Trips where you are the only owner cannot be deleted until ownership is transferred.
            </Txt>
            <Input
              placeholder="Confirm with your password"
              value={deletePassword}
              onChangeText={setDeletePassword}
              secureTextEntry
            />
            <Button title="Delete my account" variant="danger" icon={Trash2} onPress={deleteAccount} loading={deleting} style={{marginTop: 10}} />
          </Card>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const passwordSchema = z
  .object({
    current_password: z.string().min(1, 'Enter your current password'),
    password: z.string().min(8, 'Use at least 8 characters'),
    password_confirmation: z.string(),
  })
  .refine(values => values.password === values.password_confirmation, {
    path: ['password_confirmation'],
    message: 'Passwords do not match',
  });

type PasswordValues = z.infer<typeof passwordSchema>;

export function ChangePasswordScreen({navigation}: NativeStackScreenProps<AppStackParamList, 'ChangePassword'>) {
  const {colors} = useTheme();
  const {showToast} = useToast();
  const [secure, setSecure] = useState(true);
  const {
    control,
    handleSubmit,
    setError,
    reset,
    formState: {errors, isSubmitting},
  } = useForm<PasswordValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: {current_password: '', password: '', password_confirmation: ''},
  });

  const submit = async (values: PasswordValues) => {
    try {
      await AuthApi.changePassword(values);
      reset();
      showToast('Password changed');
      navigation.goBack();
    } catch (error) {
      const fields = errorFieldMap(error);
      let matched = false;
      const keys: Array<keyof PasswordValues> = ['current_password', 'password', 'password_confirmation'];
      keys.forEach(key => {
        if (fields[key]) {
          setError(key, {message: fields[key]});
          matched = true;
        }
      });
      if (!matched) {
        showToast(errorMessage(error), 'error');
      }
    }
  };

  return (
    <SafeAreaView style={{flex: 1, backgroundColor: colors.bg}} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <IconButton onPress={() => navigation.goBack()}>
          <ArrowLeft size={20} color={colors.text} />
        </IconButton>
        <Txt variant="h2" style={{flex: 1, marginLeft: 8}}>Change password</Txt>
      </View>
      <KeyboardAvoidingView style={{flex: 1}} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{padding: 16}} keyboardShouldPersistTaps="handled">
          <Card>
            <View style={{flexDirection: 'row', alignItems: 'center', marginBottom: 16}}>
              <View style={[styles.icon, {backgroundColor: colors.primarySoft}]}>
                <ShieldCheck size={22} color={colors.primary} />
              </View>
              <Txt variant="caption" color={colors.muted} style={{flex: 1, marginLeft: 12, lineHeight: 18}}>
                Use at least 8 characters. All other devices will be signed out.
              </Txt>
            </View>
            <Controller
              control={control}
              name="current_password"
              render={({field: {onChange, value}}) => (
                <Input
                  label="Current password"
                  value={value}
                  onChangeText={onChange}
                  secureTextEntry={secure}
                  error={errors.current_password?.message}
                  icon={KeyRound}
                />
              )}
            />
            <Controller
              control={control}
              name="password"
              render={({field: {onChange, value}}) => (
                <Input
                  label="New password"
                  value={value}
                  onChangeText={onChange}
                  secureTextEntry={secure}
                  error={errors.password?.message}
                  right={
                    <Pressable onPress={() => setSecure(current => !current)} hitSlop={8}>
                      {secure ? <EyeOff size={18} color={colors.muted} /> : <Eye size={18} color={colors.muted} />}
                    </Pressable>
                  }
                />
              )}
            />
            <Controller
              control={control}
              name="password_confirmation"
              render={({field: {onChange, value}}) => (
                <Input
                  label="Confirm new password"
                  value={value}
                  onChangeText={onChange}
                  secureTextEntry={secure}
                  error={errors.password_confirmation?.message}
                />
              )}
            />
            <Button title="Update password" onPress={handleSubmit(submit)} loading={isSubmitting} style={{marginTop: 8}} />
          </Card>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: {flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 8},
  row: {flexDirection: 'row', alignItems: 'center', paddingVertical: 12},
  icon: {width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center'},
});
