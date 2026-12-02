import React, {createContext, useCallback, useContext, useMemo, useRef, useState} from 'react';
import {Animated, StyleSheet, Text, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {CheckCircle2, Info, XCircle} from 'lucide-react-native';
import {useTheme} from '../theme';

type ToastTone = 'success' | 'error' | 'info';

interface ToastState {
  message: string;
  tone: ToastTone;
}

interface ToastContextValue {
  showToast: (message: string, tone?: ToastTone) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({children}: {children: React.ReactNode}) {
  const {colors} = useTheme();
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<ToastState | null>(null);
  const opacity = useRef(new Animated.Value(0)).current;
  const translate = useRef(new Animated.Value(-12)).current;
  const timeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hide = useCallback(() => {
    Animated.parallel([
      Animated.timing(opacity, {toValue: 0, duration: 180, useNativeDriver: true}),
      Animated.timing(translate, {toValue: -12, duration: 180, useNativeDriver: true}),
    ]).start(() => setToast(null));
  }, [opacity, translate]);

  const showToast = useCallback(
    (message: string, tone: ToastTone = 'success') => {
      if (timeout.current) {
        clearTimeout(timeout.current);
      }
      setToast({message, tone});
      opacity.setValue(0);
      translate.setValue(-12);
      Animated.parallel([
        Animated.timing(opacity, {toValue: 1, duration: 220, useNativeDriver: true}),
        Animated.spring(translate, {toValue: 0, useNativeDriver: true, damping: 18}),
      ]).start();
      timeout.current = setTimeout(hide, 2800);
    },
    [hide, opacity, translate],
  );

  const value = useMemo(() => ({showToast}), [showToast]);

  const Icon = toast?.tone === 'error' ? XCircle : toast?.tone === 'info' ? Info : CheckCircle2;
  const tint =
    toast?.tone === 'error' ? colors.danger : toast?.tone === 'info' ? colors.primary : colors.success;

  return (
    <ToastContext.Provider value={value}>
      {children}
      {toast ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.wrap,
            {
              top: insets.top + 8,
              backgroundColor: colors.elevated,
              borderColor: colors.border,
              opacity,
              transform: [{translateY: translate}],
            },
          ]}>
          <View style={[styles.iconWrap, {backgroundColor: `${tint}22`}]}>
            <Icon size={18} color={tint} />
          </View>
          <Text style={[styles.message, {color: colors.text}]} numberOfLines={3}>
            {toast.message}
          </Text>
        </Animated.View>
      ) : null}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used inside ToastProvider');
  }
  return context;
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 1000,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: {width: 0, height: 8},
    elevation: 8,
  },
  iconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  message: {
    flex: 1,
    fontSize: 14,
    lineHeight: 19,
    fontFamily: 'sans-serif-medium',
  },
});
