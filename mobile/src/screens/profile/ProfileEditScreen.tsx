import { useMutation } from '@tanstack/react-query';
import { ArrowLeft, Camera, Image as ImageIcon } from 'lucide-react-native';
import React, { useState } from 'react';
import { Alert, View } from 'react-native';

import type { NotificationPreferences } from '../../api/types';
import {
  AppText,
  Avatar,
  Button,
  Card,
  Divider,
  IconButton,
  Input,
  Screen,
  SectionHeader,
  SelectField,
  SwitchRow,
  type SelectOption,
} from '../../components/ui';
import { errorMessage } from '../../lib/format';
import { capturePhoto, pickImageFromGallery } from '../../lib/media';
import { SUPPORTED_CURRENCIES } from '../../lib/money';
import { isValidUpiId } from '../../lib/upi';
import { useAuth } from '../../providers/AuthProvider';
import { useToast } from '../../providers/ToastProvider';
import { useTheme } from '../../theme/ThemeProvider';
import type { AppScreenProps } from '../../navigation/types';

const CURRENCY_OPTIONS: SelectOption<string>[] = SUPPORTED_CURRENCIES.map(
  code => ({ value: code, label: code }),
);

export function ProfileEditScreen({
  navigation,
}: AppScreenProps<'ProfileEdit'>) {
  const theme = useTheme();
  const toast = useToast();
  const { user, updateProfile, uploadAvatar } = useAuth();

  const [name, setName] = useState(user?.name ?? '');
  const [mobile, setMobile] = useState(user?.mobile ?? '');
  const [upiId, setUpiId] = useState(user?.upi_id ?? '');
  const [currency, setCurrency] = useState(user?.preferred_currency ?? 'INR');
  const [timezone, setTimezone] = useState(user?.timezone ?? 'Asia/Kolkata');
  const [prefs, setPrefs] = useState<NotificationPreferences>(
    user?.notification_preferences ?? {
      expense_activity: true,
      settlements: true,
      budgets: true,
      reminders: true,
      invitations: true,
      comments: true,
    },
  );
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (name.trim().length < 2) {
        throw new Error('Display name must be at least 2 characters.');
      }
      const cleanUpi = upiId.trim();
      if (cleanUpi && !isValidUpiId(cleanUpi)) {
        throw new Error('Enter a valid UPI ID like name@okhdfcbank.');
      }

      return updateProfile({
        name: name.trim(),
        mobile: mobile.trim() || null,
        upi_id: cleanUpi || null,
        preferred_currency: currency,
        timezone: timezone.trim() || 'Asia/Kolkata',
        notification_preferences: prefs,
      });
    },
    onSuccess: () => {
      toast.show('Profile saved', 'success');
      navigation.goBack();
    },
    onError: error => toast.show(errorMessage(error), 'error'),
  });

  const handleAvatar = async (source: 'camera' | 'gallery') => {
    try {
      const file =
        source === 'camera'
          ? await capturePhoto({ crop: true })
          : await pickImageFromGallery({ crop: true });
      if (!file) {
        return;
      }
      setUploadingAvatar(true);
      await uploadAvatar(file);
      toast.show('Profile photo updated', 'success');
    } catch (error) {
      toast.show(errorMessage(error), 'error');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const togglePref = (key: keyof NotificationPreferences, value: boolean) => {
    setPrefs(current => ({ ...current, [key]: value }));
  };

  return (
    <Screen scroll>
      <View
        style={{
          alignItems: 'center',
          flexDirection: 'row',
          gap: theme.spacing.md,
          marginBottom: theme.spacing.lg,
        }}
      >
        <IconButton
          accessibilityLabel="Go back"
          icon={ArrowLeft}
          onPress={() => navigation.goBack()}
          variant="surface"
        />
        <AppText variant="title">Edit profile</AppText>
      </View>

      <Card
        style={{
          alignItems: 'center',
          gap: theme.spacing.md,
          marginBottom: theme.spacing.lg,
        }}
      >
        <Avatar name={name || user?.name} size={76} uri={user?.avatar_url} />
        <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
          <Button
            icon={Camera}
            label="Camera"
            size="sm"
            variant="outline"
            loading={uploadingAvatar}
            onPress={() => handleAvatar('camera')}
          />
          <Button
            icon={ImageIcon}
            label="Gallery"
            size="sm"
            variant="outline"
            loading={uploadingAvatar}
            onPress={() => handleAvatar('gallery')}
          />
        </View>
      </Card>

      <SectionHeader title="Account details" />
      <Card style={{ gap: theme.spacing.md, marginBottom: theme.spacing.lg }}>
        <Input
          label="Display name"
          value={name}
          onChangeText={setName}
          required
        />
        <Input
          label="Mobile number (optional)"
          placeholder="+91 98765 43210"
          value={mobile}
          onChangeText={setMobile}
          keyboardType="phone-pad"
        />
        <Input
          label="UPI ID (optional)"
          placeholder="yourname@okaxis"
          value={upiId}
          onChangeText={setUpiId}
          autoCapitalize="none"
          autoCorrect={false}
          helper="Visible only to members of your trips for settling up"
        />
        <SelectField
          label="Preferred currency"
          options={CURRENCY_OPTIONS}
          value={currency}
          onChange={setCurrency}
          sheetTitle="Preferred currency"
        />
        <Input
          label="Timezone"
          value={timezone}
          onChangeText={setTimezone}
          autoCapitalize="none"
        />
      </Card>

      <SectionHeader title="Notifications" />
      <Card style={{ marginBottom: theme.spacing.xl }}>
        <SwitchRow
          title="Expense activity"
          subtitle="New, edited or deleted expenses involving you"
          value={prefs.expense_activity}
          onValueChange={val => togglePref('expense_activity', val)}
        />
        <Divider />
        <SwitchRow
          title="Settlements & payments"
          subtitle="Payment requests and confirmations"
          value={prefs.settlements}
          onValueChange={val => togglePref('settlements', val)}
        />
        <Divider />
        <SwitchRow
          title="Budget alerts"
          subtitle="Threshold warnings at 50%, 75%, 90% and 100%"
          value={prefs.budgets}
          onValueChange={val => togglePref('budgets', val)}
        />
        <Divider />
        <SwitchRow
          title="Comments"
          subtitle="Replies on shared expenses"
          value={prefs.comments}
          onValueChange={val => togglePref('comments', val)}
        />
        <Divider />
        <SwitchRow
          title="Invitations"
          subtitle="Member joins and invites"
          value={prefs.invitations}
          onValueChange={val => togglePref('invitations', val)}
        />
        <Divider />
        <SwitchRow
          title="Reminders"
          subtitle="Trip and settlement reminders"
          value={prefs.reminders}
          onValueChange={val => togglePref('reminders', val)}
        />
      </Card>

      <Button
        label="Save profile"
        loading={saveMutation.isPending}
        onPress={() => saveMutation.mutate()}
        size="lg"
        fullWidth
      />

      <Button
        label="Change password"
        variant="ghost"
        onPress={() => navigation.navigate('ChangePassword')}
        style={{ marginTop: theme.spacing.md }}
        fullWidth
      />
      <Button
        label="About account deletion"
        variant="ghost"
        onPress={() =>
          Alert.alert(
            'Account & ledger preservation',
            'Historical trip entries remain anonymized for group balance integrity. Contact support or trip owners to settle and deactivate memberships before closing.',
          )
        }
        fullWidth
      />
    </Screen>
  );
}
