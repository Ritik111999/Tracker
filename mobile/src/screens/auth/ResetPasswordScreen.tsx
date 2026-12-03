import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff, KeyRound, LockKeyhole, Mail } from 'lucide-react-native';
import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Pressable, View } from 'react-native';
import { z } from 'zod';

import { FormTextField } from '../../components/form/FormTextField';
import { AppText, Button } from '../../components/ui';
import { api } from '../../api/endpoints';
import { errorMessage } from '../../lib/format';
import { useToast } from '../../providers/ToastProvider';
import { useTheme } from '../../theme/ThemeProvider';
import type { AuthScreenProps } from '../../navigation/types';
import { AuthLayout } from './AuthLayout';

const schema = z
  .object({
    token: z.string().trim().min(1, 'Enter the reset token'),
    email: z
      .string()
      .trim()
      .min(1, 'Enter your email')
      .email('Enter a valid email address'),
    password: z.string().min(8, 'Use at least 8 characters'),
    password_confirmation: z.string().min(1, 'Confirm your password'),
  })
  .refine(values => values.password === values.password_confirmation, {
    path: ['password_confirmation'],
    message: 'Passwords do not match',
  });

type ResetForm = z.infer<typeof schema>;

export function ResetPasswordScreen({
  navigation,
  route,
}: AuthScreenProps<'ResetPassword'>) {
  const theme = useTheme();
  const toast = useToast();
  const [showPassword, setShowPassword] = useState(false);
  const [rootError, setRootError] = useState<string | null>(null);

  const { control, handleSubmit, formState } = useForm<ResetForm>({
    resolver: zodResolver(schema),
    defaultValues: {
      token: route.params?.token ?? '',
      email: route.params?.email ?? '',
      password: '',
      password_confirmation: '',
    },
  });

  const onSubmit = handleSubmit(async values => {
    setRootError(null);
    try {
      await api.auth.resetPassword({
        token: values.token.trim(),
        email: values.email.trim(),
        password: values.password,
        password_confirmation: values.password_confirmation,
      });
      toast.show('Password updated. Sign in with your new password.', 'success');
      navigation.navigate('Login');
    } catch (error) {
      setRootError(errorMessage(error));
    }
  });

  return (
    <AuthLayout
      title="Choose a new password"
      subtitle="Paste the token from your reset email and pick a strong password."
    >
      <View style={{ gap: theme.spacing.md }}>
        <FormTextField
          control={control}
          name="token"
          label="Reset token"
          placeholder="Paste the token from your email"
          autoCapitalize="none"
          required
          leftAccessory={
            <KeyRound
              color={theme.colors.textSubtle}
              size={18}
              strokeWidth={2}
            />
          }
        />
        <FormTextField
          control={control}
          name="email"
          label="Email"
          placeholder="you@example.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          textContentType="emailAddress"
          required
          leftAccessory={
            <Mail color={theme.colors.textSubtle} size={18} strokeWidth={2} />
          }
        />
        <FormTextField
          control={control}
          name="password"
          label="New password"
          placeholder="At least 8 characters"
          secureTextEntry={!showPassword}
          autoCapitalize="none"
          autoComplete="new-password"
          textContentType="newPassword"
          required
          leftAccessory={
            <LockKeyhole
              color={theme.colors.textSubtle}
              size={18}
              strokeWidth={2}
            />
          }
          rightAccessory={
            <Pressable
              accessibilityLabel={
                showPassword ? 'Hide password' : 'Show password'
              }
              accessibilityRole="button"
              hitSlop={8}
              onPress={() => setShowPassword(current => !current)}
            >
              {showPassword ? (
                <EyeOff color={theme.colors.textSubtle} size={18} />
              ) : (
                <Eye color={theme.colors.textSubtle} size={18} />
              )}
            </Pressable>
          }
        />
        <FormTextField
          control={control}
          name="password_confirmation"
          label="Confirm new password"
          placeholder="Repeat your new password"
          secureTextEntry={!showPassword}
          autoCapitalize="none"
          autoComplete="new-password"
          textContentType="newPassword"
          required
          leftAccessory={
            <LockKeyhole
              color={theme.colors.textSubtle}
              size={18}
              strokeWidth={2}
            />
          }
        />

        {rootError ? (
          <View
            style={{
              backgroundColor: theme.colors.dangerSoft,
              borderRadius: theme.radii.sm,
              padding: theme.spacing.md,
            }}
          >
            <AppText variant="small" color={theme.colors.danger}>
              {rootError}
            </AppText>
          </View>
        ) : null}

        <Button
          label="Update password"
          loading={formState.isSubmitting}
          onPress={onSubmit}
          size="lg"
          fullWidth
        />
        <Pressable
          accessibilityRole="button"
          hitSlop={8}
          onPress={() => navigation.navigate('Login')}
          style={{ alignSelf: 'center' }}
        >
          <AppText variant="smallStrong" color={theme.colors.textMuted}>
            Back to sign in
          </AppText>
        </Pressable>
      </View>
    </AuthLayout>
  );
}
