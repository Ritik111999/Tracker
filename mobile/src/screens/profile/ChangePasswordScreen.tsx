import { useMutation } from '@tanstack/react-query';
import { ArrowLeft, KeyRound } from 'lucide-react-native';
import React, { useState } from 'react';
import { View } from 'react-native';

import {
  AppText,
  Button,
  Card,
  IconButton,
  Input,
  Screen,
} from '../../components/ui';
import { errorMessage } from '../../lib/format';
import { useAuth } from '../../providers/AuthProvider';
import { useToast } from '../../providers/ToastProvider';
import { useTheme } from '../../theme/ThemeProvider';
import type { AppScreenProps } from '../../navigation/types';

export function ChangePasswordScreen({
  navigation,
}: AppScreenProps<'ChangePassword'>) {
  const theme = useTheme();
  const toast = useToast();
  const { changePassword } = useAuth();

  const [currentPassword, setCurrentPassword] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');

  const mutation = useMutation({
    mutationFn: async () => {
      if (!currentPassword) {
        throw new Error('Enter your current password.');
      }
      if (password.length < 8) {
        throw new Error('New password must be at least 8 characters.');
      }
      if (password !== confirmation) {
        throw new Error('Passwords do not match.');
      }
      await changePassword({
        current_password: currentPassword,
        password,
        password_confirmation: confirmation,
      });
    },
    onSuccess: () => {
      toast.show('Password updated', 'success');
      navigation.goBack();
    },
    onError: error => toast.show(errorMessage(error), 'error'),
  });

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
        <View style={{ flex: 1 }}>
          <AppText variant="title">Change password</AppText>
          <AppText variant="small" color={theme.colors.textMuted}>
            Other devices will be signed out
          </AppText>
        </View>
      </View>

      <Card style={{ gap: theme.spacing.md, marginBottom: theme.spacing.xl }}>
        <Input
          label="Current password"
          value={currentPassword}
          onChangeText={setCurrentPassword}
          secureTextEntry
          required
          leftAccessory={<KeyRound color={theme.colors.textSubtle} size={18} />}
        />
        <Input
          label="New password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          required
          helper="At least 8 characters"
        />
        <Input
          label="Confirm new password"
          value={confirmation}
          onChangeText={setConfirmation}
          secureTextEntry
          required
        />
      </Card>

      <Button
        label="Update password"
        loading={mutation.isPending}
        onPress={() => mutation.mutate()}
        size="lg"
        fullWidth
      />
    </Screen>
  );
}
