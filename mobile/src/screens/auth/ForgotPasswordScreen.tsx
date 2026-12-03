import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, Mail, MailCheck } from 'lucide-react-native';
import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Pressable, View } from 'react-native';
import { z } from 'zod';

import { FormTextField } from '../../components/form/FormTextField';
import { AppText, Button } from '../../components/ui';
import { api } from '../../api/endpoints';
import { errorMessage } from '../../lib/format';
import { useTheme } from '../../theme/ThemeProvider';
import type { AuthScreenProps } from '../../navigation/types';
import { AuthLayout } from './AuthLayout';

const schema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Enter your email')
    .email('Enter a valid email address'),
});

type ForgotForm = z.infer<typeof schema>;

export function ForgotPasswordScreen({
  navigation,
}: AuthScreenProps<'ForgotPassword'>) {
  const theme = useTheme();
  const [sent, setSent] = useState(false);
  const [rootError, setRootError] = useState<string | null>(null);

  const { control, handleSubmit, formState } = useForm<ForgotForm>({
    resolver: zodResolver(schema),
    defaultValues: { email: '' },
  });

  const onSubmit = handleSubmit(async values => {
    setRootError(null);
    try {
      await api.auth.forgotPassword({ email: values.email.trim() });
      setSent(true);
    } catch (error) {
      setRootError(errorMessage(error));
    }
  });

  return (
    <AuthLayout
      title={sent ? 'Check your inbox' : 'Reset password'}
      subtitle={
        sent
          ? 'If an account exists for that email, a reset link is on its way.'
          : 'Enter your email and we will send you a secure reset link.'
      }
    >
      {sent ? (
        <View style={{ alignItems: 'center', gap: theme.spacing.md }}>
          <View
            style={{
              alignItems: 'center',
              backgroundColor: theme.colors.successSoft,
              borderRadius: theme.radii.xl,
              height: 64,
              justifyContent: 'center',
              width: 64,
            }}
          >
            <MailCheck color={theme.colors.success} size={28} />
          </View>
          <Button
            label="Back to sign in"
            onPress={() => navigation.navigate('Login')}
            variant="outline"
            fullWidth
          />
        </View>
      ) : (
        <View style={{ gap: theme.spacing.md }}>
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
              <Mail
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
            label="Send reset link"
            loading={formState.isSubmitting}
            onPress={onSubmit}
            size="lg"
            fullWidth
          />
          <Pressable
            accessibilityRole="button"
            hitSlop={8}
            onPress={() => navigation.navigate('Login')}
            style={{
              alignItems: 'center',
              flexDirection: 'row',
              gap: 6,
              justifyContent: 'center',
              paddingVertical: theme.spacing.xs,
            }}
          >
            <ArrowLeft size={16} color={theme.colors.textMuted} />
            <AppText variant="smallStrong" color={theme.colors.textMuted}>
              Back to sign in
            </AppText>
          </Pressable>
        </View>
      )}
    </AuthLayout>
  );
}
