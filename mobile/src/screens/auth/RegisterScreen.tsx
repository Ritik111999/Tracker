import { zodResolver } from '@hookform/resolvers/zod';
import {
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  Phone,
  UserRound,
} from 'lucide-react-native';
import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Pressable, View } from 'react-native';
import { z } from 'zod';

import { FormTextField } from '../../components/form/FormTextField';
import { AppText, Button } from '../../components/ui';
import { errorMessage } from '../../lib/format';
import { useAuth } from '../../providers/AuthProvider';
import { useTheme } from '../../theme/ThemeProvider';
import type { AuthScreenProps } from '../../navigation/types';
import { AuthLayout } from './AuthLayout';

const schema = z
  .object({
    name: z.string().trim().min(2, 'Enter your name'),
    email: z
      .string()
      .trim()
      .min(1, 'Enter your email')
      .email('Enter a valid email address'),
    mobile: z
      .string()
      .trim()
      .regex(/^[0-9+\-\s()]*$/, 'Enter a valid phone number')
      .optional(),
    password: z.string().min(8, 'Use at least 8 characters'),
    password_confirmation: z.string().min(1, 'Confirm your password'),
  })
  .refine(values => values.password === values.password_confirmation, {
    path: ['password_confirmation'],
    message: 'Passwords do not match',
  });

type RegisterForm = z.infer<typeof schema>;

export function RegisterScreen({
  navigation,
}: AuthScreenProps<'Register'>) {
  const theme = useTheme();
  const { register } = useAuth();
  const [showPassword, setShowPassword] = useState(false);
  const [rootError, setRootError] = useState<string | null>(null);

  const { control, handleSubmit, formState } = useForm<RegisterForm>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: '',
      email: '',
      mobile: '',
      password: '',
      password_confirmation: '',
    },
  });

  const onSubmit = handleSubmit(async values => {
    setRootError(null);
    try {
      await register({
        name: values.name.trim(),
        email: values.email.trim(),
        mobile: values.mobile?.trim() || undefined,
        password: values.password,
        password_confirmation: values.password_confirmation,
      });
    } catch (error) {
      setRootError(errorMessage(error));
    }
  });

  return (
    <AuthLayout
      title="Create your account"
      subtitle="One place for every shared bill, settlement and memory."
      footer={
        <View
          style={{
            alignItems: 'center',
            flexDirection: 'row',
            gap: theme.spacing.xs,
            justifyContent: 'center',
          }}
        >
          <AppText variant="small" color={theme.colors.textMuted}>
            Already have an account?
          </AppText>
          <Pressable
            accessibilityRole="button"
            hitSlop={8}
            onPress={() => navigation.navigate('Login')}
          >
            <AppText variant="smallStrong" color={theme.colors.primary}>
              Sign in
            </AppText>
          </Pressable>
        </View>
      }
    >
      <View style={{ gap: theme.spacing.md }}>
        <FormTextField
          control={control}
          name="name"
          label="Full name"
          placeholder="Ritik Sharma"
          autoCapitalize="words"
          autoComplete="name"
          textContentType="name"
          required
          leftAccessory={
            <UserRound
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
          name="mobile"
          label="Mobile"
          placeholder="Optional"
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
          leftAccessory={
            <Phone
              color={theme.colors.textSubtle}
              size={18}
              strokeWidth={2}
            />
          }
        />
        <FormTextField
          control={control}
          name="password"
          label="Password"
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
          label="Confirm password"
          placeholder="Repeat your password"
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
          label="Create account"
          loading={formState.isSubmitting}
          onPress={onSubmit}
          size="lg"
          fullWidth
          style={{ marginTop: theme.spacing.xs }}
        />
      </View>
    </AuthLayout>
  );
}
