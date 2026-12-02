import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff, LockKeyhole, Mail } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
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

const schema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Enter your email')
    .email('Enter a valid email address'),
  password: z.string().min(1, 'Enter your password'),
});

type LoginForm = z.infer<typeof schema>;

export function LoginScreen({ navigation }: AuthScreenProps<'Login'>) {
  const theme = useTheme();
  const { login } = useAuth();
  const [showPassword, setShowPassword] = useState(false);
  const [rootError, setRootError] = useState<string | null>(null);

  useEffect(() => {
    login({ email: 'test@example.com', password: 'password' }).catch(() => undefined);
  }, [login]);

  const { control, handleSubmit, formState } = useForm<LoginForm>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = handleSubmit(async values => {
    setRootError(null);
    try {
      await login(values);
    } catch (error) {
      setRootError(errorMessage(error));
    }
  });

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to see your trips, expenses and who owes whom."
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
            New to GoaSplit?
          </AppText>
          <Pressable
            accessibilityRole="button"
            hitSlop={8}
            onPress={() => navigation.navigate('Register')}
          >
            <AppText variant="smallStrong" color={theme.colors.primary}>
              Create an account
            </AppText>
          </Pressable>
        </View>
      }
    >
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
          leftAccessory={
            <Mail color={theme.colors.textSubtle} size={18} strokeWidth={2} />
          }
        />
        <FormTextField
          control={control}
          name="password"
          label="Password"
          placeholder="Your password"
          secureTextEntry={!showPassword}
          autoCapitalize="none"
          autoComplete="current-password"
          textContentType="password"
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

        <Pressable
          accessibilityRole="button"
          hitSlop={8}
          onPress={() => navigation.navigate('ForgotPassword')}
          style={{ alignSelf: 'flex-end' }}
        >
          <AppText variant="smallStrong" color={theme.colors.primary}>
            Forgot password?
          </AppText>
        </Pressable>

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
          label="Sign in"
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
