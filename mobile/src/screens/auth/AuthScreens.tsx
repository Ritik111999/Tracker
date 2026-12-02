import React, {useState} from 'react';
import {KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useForm, Controller} from 'react-hook-form';
import {z} from 'zod';
import {zodResolver} from '@hookform/resolvers/zod';
import {ArrowRight, Eye, EyeOff, Lock, Mail, Phone, User as UserIcon, Waves} from 'lucide-react-native';
import {NativeStackScreenProps} from '@react-navigation/native-stack';
import {AuthApi} from '../../api';
import {errorFieldMap, errorMessage} from '../../api/client';
import {AuthStackParamList} from '../../navigation/types';
import {useAuth} from '../../store/AuthContext';
import {fonts, radius, useTheme} from '../../theme';
import {Button, Input, Txt} from '../../components/ui';
import {Logo} from '../../components/Logo';
import {useToast} from '../../store/ToastContext';

const loginSchema = z.object({
  email: z.string().email('Enter a valid email'),
  password: z.string().min(1, 'Enter your password'),
});

const registerSchema = z
  .object({
    name: z.string().min(2, 'Enter your name'),
    email: z.string().email('Enter a valid email'),
    mobile: z.string().optional(),
    password: z.string().min(8, 'Use at least 8 characters'),
    confirm: z.string(),
  })
  .refine(values => values.password === values.confirm, {
    path: ['confirm'],
    message: 'Passwords do not match',
  });

const forgotSchema = z.object({email: z.string().email('Enter a valid email')});

const resetSchema = z
  .object({
    email: z.string().email('Enter a valid email'),
    token: z.string().min(1, 'Paste the reset token'),
    password: z.string().min(8, 'Use at least 8 characters'),
    confirm: z.string(),
  })
  .refine(values => values.password === values.confirm, {
    path: ['confirm'],
    message: 'Passwords do not match',
  });

function AuthHero({subtitle}: {subtitle: string}) {
  const {colors} = useTheme();
  return (
    <LinearGradient
      colors={['#0B3B38', '#0F766E', '#0EA5A4']}
      start={{x: 0, y: 0}}
      end={{x: 1, y: 1}}
      style={styles.hero}>
      <View style={styles.heroWaves}>
        <Waves size={180} color="#FFFFFF12" strokeWidth={1} />
      </View>
      <Logo showWordmark={false} size={52} />
      <Text style={styles.heroTitle}>GoaSplit</Text>
      <Text style={[styles.heroSubtitle, {color: '#D6F5EF'}]}>{subtitle}</Text>
    </LinearGradient>
  );
}

export function SplashScreen() {
  const {colors} = useTheme();
  return (
    <LinearGradient colors={['#0B3B38', '#0F766E', '#0EA5A4']} style={styles.splash}>
      <View style={styles.splashLogo}>
        <Waves size={56} color="#FFFFFF" strokeWidth={2} />
      </View>
      <Text style={styles.splashTitle}>GoaSplit</Text>
      <Text style={[styles.splashSubtitle, {color: '#CFF5EE'}]}>Split the sunset, not the friendship</Text>
      <View style={styles.splashLoader}>
        <View style={[styles.loaderDot, {backgroundColor: colors.secondary}]} />
        <View style={[styles.loaderDot, {backgroundColor: '#FBBF24'}]} />
        <View style={[styles.loaderDot, {backgroundColor: '#FFFFFF'}]} />
      </View>
    </LinearGradient>
  );
}

export function LoginScreen({navigation}: NativeStackScreenProps<AuthStackParamList, 'Login'>) {
  const {colors} = useTheme();
  const {login, signingIn} = useAuth();
  const {showToast} = useToast();
  const [serverError, setServerError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const {control, handleSubmit, formState} = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: {email: '', password: ''},
  });

  const onSubmit = handleSubmit(async values => {
    setServerError(null);
    try {
      await login(values.email, values.password, remember);
      showToast('Welcome back');
    } catch (error) {
      setServerError(errorMessage(error));
    }
  });

  return (
    <SafeAreaView style={{flex: 1, backgroundColor: colors.bg}} edges={['left', 'right']}>
      <KeyboardAvoidingView style={{flex: 1}} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <AuthHero subtitle="Every sunset, every receipt, split fairly." />
          <View style={styles.formCard}>
            <Txt variant="h2">Welcome back</Txt>
            <Txt variant="small" color={colors.muted} style={{marginTop: 4, marginBottom: 20}}>
              Sign in to keep the trip ledger in sync.
            </Txt>
            {serverError ? (
              <View style={[styles.errorBanner, {backgroundColor: colors.dangerSoft}]}>
                <Txt variant="small" color={colors.danger}>{serverError}</Txt>
              </View>
            ) : null}
            <Controller
              control={control}
              name="email"
              render={({field, fieldState}) => (
                <Input
                  label="Email"
                  placeholder="you@example.com"
                  value={field.value}
                  onChangeText={field.onChange}
                  onBlur={field.onBlur}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  icon={Mail}
                  error={fieldState.error?.message}
                  style={{marginBottom: 14}}
                />
              )}
            />
            <Controller
              control={control}
              name="password"
              render={({field, fieldState}) => (
                <Input
                  label="Password"
                  placeholder="Your password"
                  value={field.value}
                  onChangeText={field.onChange}
                  onBlur={field.onBlur}
                  secureTextEntry={!showPassword}
                  icon={Lock}
                  error={fieldState.error?.message}
                  right={
                    <Pressable onPress={() => setShowPassword(value => !value)} hitSlop={8}>
                      {showPassword ? <EyeOff size={18} color={colors.muted} /> : <Eye size={18} color={colors.muted} />}
                    </Pressable>
                  }
                />
              )}
            />
            <View style={styles.loginOptions}>
              <Pressable onPress={() => setRemember(value => !value)} style={styles.rememberRow}>
                <View
                  style={[
                    styles.checkbox,
                    {
                      borderColor: remember ? colors.primary : colors.border,
                      backgroundColor: remember ? colors.primary : 'transparent',
                    },
                  ]}>
                  {remember ? <Text style={styles.checkMark}>✓</Text> : null}
                </View>
                <Txt variant="small" color={colors.textSoft}>Remember me</Txt>
              </Pressable>
              <Pressable onPress={() => navigation.navigate('ForgotPassword')}>
                <Text style={[styles.link, {color: colors.primary}]}>Forgot password?</Text>
              </Pressable>
            </View>
            <Button title="Sign in" onPress={onSubmit} loading={signingIn || formState.isSubmitting} style={{marginTop: 18}} icon={ArrowRight} />
            <View style={styles.switchRow}>
              <Txt variant="small" color={colors.muted}>New to GoaSplit?</Txt>
              <Pressable onPress={() => navigation.navigate('Register')}>
                <Text style={[styles.link, {color: colors.primary}]}> Create an account</Text>
              </Pressable>
            </View>
            <Pressable onPress={() => navigation.navigate('JoinTrip', {})} style={{marginTop: 18, alignSelf: 'center'}}>
              <Txt variant="caption" color={colors.muted}>Have an invite code? Join a trip</Txt>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function RegisterScreen({navigation}: NativeStackScreenProps<AuthStackParamList, 'Register'>) {
  const {colors} = useTheme();
  const {register, signingIn} = useAuth();
  const {showToast} = useToast();
  const [serverError, setServerError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const {control, handleSubmit, formState, setError} = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: {name: '', email: '', mobile: '', password: '', confirm: ''},
  });

  const onSubmit = handleSubmit(async values => {
    setServerError(null);
    try {
      await register({
        name: values.name.trim(),
        email: values.email,
        password: values.password,
        password_confirmation: values.confirm,
        mobile: values.mobile?.trim() || undefined,
      });
      showToast('Account created. Plan the next escape.');
    } catch (error) {
      const fields = errorFieldMap(error);
      if (fields.email) {
        setError('email', {message: fields.email});
      }
      if (fields.password) {
        setError('password', {message: fields.password});
      }
      if (fields.name) {
        setError('name', {message: fields.name});
      }
      setServerError(errorMessage(error));
    }
  });

  return (
    <SafeAreaView style={{flex: 1, backgroundColor: colors.bg}} edges={['left', 'right']}>
      <KeyboardAvoidingView style={{flex: 1}} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={{paddingTop: 10}}>
            <AuthHero subtitle="Create your account and start splitting." />
          </View>
          <View style={styles.formCard}>
            <Txt variant="h2">Join the crew</Txt>
            <Txt variant="small" color={colors.muted} style={{marginTop: 4, marginBottom: 20}}>
              One account across every trip and every beach shack.
            </Txt>
            {serverError ? (
              <View style={[styles.errorBanner, {backgroundColor: colors.dangerSoft}]}>
                <Txt variant="small" color={colors.danger}>{serverError}</Txt>
              </View>
            ) : null}
            <Controller
              control={control}
              name="name"
              render={({field, fieldState}) => (
                <Input label="Display name" placeholder="Riya Sharma" value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} icon={UserIcon} error={fieldState.error?.message} style={{marginBottom: 14}} />
              )}
            />
            <Controller
              control={control}
              name="email"
              render={({field, fieldState}) => (
                <Input label="Email" placeholder="you@example.com" value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} autoCapitalize="none" keyboardType="email-address" icon={Mail} error={fieldState.error?.message} style={{marginBottom: 14}} />
              )}
            />
            <Controller
              control={control}
              name="mobile"
              render={({field}) => (
                <Input label="Mobile number (optional)" placeholder="+91 98765 43210" value={field.value} onChangeText={field.onChange} keyboardType="phone-pad" icon={Phone} style={{marginBottom: 14}} />
              )}
            />
            <Controller
              control={control}
              name="password"
              render={({field, fieldState}) => (
                <Input label="Password" placeholder="At least 8 characters" value={field.value} onChangeText={field.onChange} secureTextEntry={!showPassword} icon={Lock} error={fieldState.error?.message} style={{marginBottom: 14}} right={<Pressable onPress={() => setShowPassword(value => !value)} hitSlop={8}>{showPassword ? <EyeOff size={18} color={colors.muted} /> : <Eye size={18} color={colors.muted} />}</Pressable>} />
              )}
            />
            <Controller
              control={control}
              name="confirm"
              render={({field, fieldState}) => (
                <Input label="Confirm password" placeholder="Repeat your password" value={field.value} onChangeText={field.onChange} secureTextEntry={!showPassword} icon={Lock} error={fieldState.error?.message} />
              )}
            />
            <Button title="Create account" onPress={onSubmit} loading={signingIn || formState.isSubmitting} style={{marginTop: 20}} />
            <View style={styles.switchRow}>
              <Txt variant="small" color={colors.muted}>Already have an account?</Txt>
              <Pressable onPress={() => navigation.navigate('Login')}>
                <Text style={[styles.link, {color: colors.primary}]}> Sign in</Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function ForgotPasswordScreen({navigation}: NativeStackScreenProps<AuthStackParamList, 'ForgotPassword'>) {
  const {colors} = useTheme();
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const {control, handleSubmit, formState} = useForm({
    resolver: zodResolver(forgotSchema),
    defaultValues: {email: ''},
  });

  const onSubmit = handleSubmit(async values => {
    setLoading(true);
    setServerError(null);
    try {
      await AuthApi.forgotPassword(values.email);
      setSent(true);
    } catch (error) {
      setServerError(errorMessage(error));
    } finally {
      setLoading(false);
    }
  });

  return (
    <SafeAreaView style={{flex: 1, backgroundColor: colors.bg}} edges={['left', 'right']}>
      <ScrollView contentContainerStyle={{padding: 20}} keyboardShouldPersistTaps="handled">
        <Pressable onPress={() => navigation.goBack()} style={{marginTop: 6, marginBottom: 18}}>
          <Text style={[styles.link, {color: colors.muted}]}>← Back to sign in</Text>
        </Pressable>
        <Logo size={46} />
        <Txt variant="h2" style={{marginTop: 26}}>Reset your password</Txt>
        <Txt variant="small" color={colors.muted} style={{marginTop: 6, marginBottom: 22}}>
          We’ll email you a secure reset link. You can also paste the reset token on the next screen.
        </Txt>
        {sent ? (
          <View style={[styles.successBanner, {backgroundColor: colors.successSoft}]}>
            <Txt variant="body" color={colors.success}>Check your inbox. If the account exists, a reset link is on its way.</Txt>
            <Button title="I have a token" variant="soft" onPress={() => navigation.navigate('ResetPassword', {email: ''})} style={{marginTop: 14}} />
          </View>
        ) : (
          <>
            {serverError ? (
              <View style={[styles.errorBanner, {backgroundColor: colors.dangerSoft}]}>
                <Txt variant="small" color={colors.danger}>{serverError}</Txt>
              </View>
            ) : null}
            <Controller
              control={control}
              name="email"
              render={({field, fieldState}) => (
                <Input label="Email" placeholder="you@example.com" value={field.value} onChangeText={field.onChange} autoCapitalize="none" keyboardType="email-address" icon={Mail} error={fieldState.error?.message} />
              )}
            />
            <Button title="Send reset link" onPress={onSubmit} loading={loading || formState.isSubmitting} style={{marginTop: 18}} />
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

export function ResetPasswordScreen({navigation, route}: NativeStackScreenProps<AuthStackParamList, 'ResetPassword'>) {
  const {colors} = useTheme();
  const [serverError, setServerError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const {control, handleSubmit, formState} = useForm({
    resolver: zodResolver(resetSchema),
    defaultValues: {
      email: String(route.params?.email ?? ''),
      token: String(route.params?.token ?? ''),
      password: '',
      confirm: '',
    },
  });

  const onSubmit = handleSubmit(async values => {
    setServerError(null);
    try {
      await AuthApi.resetPassword({
        token: values.token,
        email: values.email,
        password: values.password,
        password_confirmation: values.confirm,
      });
      setDone(true);
    } catch (error) {
      setServerError(errorMessage(error));
    }
  });

  return (
    <SafeAreaView style={{flex: 1, backgroundColor: colors.bg}} edges={['left', 'right']}>
      <ScrollView contentContainerStyle={{padding: 20}} keyboardShouldPersistTaps="handled">
        <Txt variant="h2" style={{marginTop: 10}}>Choose a new password</Txt>
        <Txt variant="small" color={colors.muted} style={{marginTop: 6, marginBottom: 20}}>
          Paste the token from your reset email or open the reset link directly.
        </Txt>
        {done ? (
          <View style={[styles.successBanner, {backgroundColor: colors.successSoft}]}>
            <Txt variant="body" color={colors.success}>Password updated. Sign in with your new password.</Txt>
            <Button title="Go to sign in" onPress={() => navigation.navigate('Login')} style={{marginTop: 14}} />
          </View>
        ) : (
          <>
            {serverError ? (
              <View style={[styles.errorBanner, {backgroundColor: colors.dangerSoft}]}>
                <Txt variant="small" color={colors.danger}>{serverError}</Txt>
              </View>
            ) : null}
            <Controller control={control} name="email" render={({field, fieldState}) => <Input label="Email" value={field.value} onChangeText={field.onChange} autoCapitalize="none" keyboardType="email-address" icon={Mail} error={fieldState.error?.message} style={{marginBottom: 14}} />} />
            <Controller control={control} name="token" render={({field, fieldState}) => <Input label="Reset token" value={field.value} onChangeText={field.onChange} autoCapitalize="none" error={fieldState.error?.message} style={{marginBottom: 14}} />} />
            <Controller control={control} name="password" render={({field, fieldState}) => <Input label="New password" value={field.value} onChangeText={field.onChange} secureTextEntry icon={Lock} error={fieldState.error?.message} style={{marginBottom: 14}} />} />
            <Controller control={control} name="confirm" render={({field, fieldState}) => <Input label="Confirm new password" value={field.value} onChangeText={field.onChange} secureTextEntry icon={Lock} error={fieldState.error?.message} />} />
            <Button title="Update password" onPress={onSubmit} loading={formState.isSubmitting} style={{marginTop: 18}} />
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  hero: {
    paddingTop: 54,
    paddingBottom: 58,
    paddingHorizontal: 24,
    borderBottomLeftRadius: 34,
    borderBottomRightRadius: 34,
    overflow: 'hidden',
  },
  heroWaves: {position: 'absolute', right: -40, bottom: -30, opacity: 0.9},
  heroTitle: {fontSize: 34, color: '#FFFFFF', fontFamily: fonts.bold, fontWeight: '800', letterSpacing: -0.8, marginTop: 16},
  heroSubtitle: {fontSize: 14, marginTop: 4, fontFamily: fonts.regular},
  formCard: {
    marginTop: -26,
    marginHorizontal: 16,
    borderRadius: radius.xl,
    padding: 22,
    backgroundColor: '#FFFDF8',
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 20,
    shadowOffset: {width: 0, height: 10},
    elevation: 4,
  },
  errorBanner: {padding: 11, borderRadius: 12, marginBottom: 14},
  successBanner: {padding: 16, borderRadius: 16},
  loginOptions: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14},
  rememberRow: {flexDirection: 'row', alignItems: 'center', gap: 8},
  checkbox: {width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center'},
  checkMark: {color: '#FFFFFF', fontSize: 12, fontWeight: '800'},
  link: {fontSize: 13, fontFamily: fonts.medium, fontWeight: '600'},
  switchRow: {flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 18},
  splash: {flex: 1, alignItems: 'center', justifyContent: 'center'},
  splashLogo: {width: 96, height: 96, borderRadius: 32, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center'},
  splashTitle: {fontSize: 40, color: '#FFFFFF', fontFamily: fonts.bold, fontWeight: '800', letterSpacing: -1.2, marginTop: 20},
  splashSubtitle: {fontSize: 14, marginTop: 6},
  splashLoader: {flexDirection: 'row', gap: 8, marginTop: 30},
  loaderDot: {width: 8, height: 8, borderRadius: 4},
});
