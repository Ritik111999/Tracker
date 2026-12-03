import { X } from 'lucide-react-native';
import React from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '../../theme/ThemeProvider';
import { AppText } from './AppText';
import { IconButton } from './IconButton';

interface BottomSheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  scrollable?: boolean;
}

export function BottomSheet({
  visible,
  onClose,
  title,
  subtitle,
  children,
  footer,
  scrollable = false,
}: BottomSheetProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <Modal
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
      transparent
      visible={visible}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.container}
      >
        <Pressable
          accessibilityLabel="Close"
          onPress={onClose}
          style={[
            styles.backdrop,
            { backgroundColor: theme.colors.overlay },
          ]}
        />
        <View
          accessibilityViewIsModal
          style={[
            styles.sheet,
            {
              backgroundColor: theme.colors.surface,
              borderTopLeftRadius: theme.radii.xl,
              borderTopRightRadius: theme.radii.xl,
              paddingBottom: Math.max(insets.bottom, theme.spacing.lg),
            },
          ]}
        >
          <View
            style={[
              styles.handle,
              {
                backgroundColor: theme.colors.borderStrong,
                marginTop: theme.spacing.sm,
              },
            ]}
          />
          {title || subtitle ? (
            <View
              style={[
                styles.header,
                {
                  borderBottomColor: theme.colors.border,
                  paddingHorizontal: theme.spacing.lg,
                },
              ]}
            >
              <View style={styles.headerText}>
                {title ? (
                  <AppText variant="heading" numberOfLines={2}>
                    {title}
                  </AppText>
                ) : null}
                {subtitle ? (
                  <AppText variant="small" color={theme.colors.textMuted}>
                    {subtitle}
                  </AppText>
                ) : null}
              </View>
              <IconButton
                accessibilityLabel="Close"
                icon={X}
                onPress={onClose}
                variant="soft"
              />
            </View>
          ) : null}
          {scrollable ? (
            <ScrollView
              contentContainerStyle={{
                padding: theme.spacing.lg,
                gap: theme.spacing.sm,
              }}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {children}
            </ScrollView>
          ) : (
            <View
              style={{
                padding: theme.spacing.lg,
                paddingTop: theme.spacing.md,
              }}
            >
              {children}
            </View>
          )}
          {footer ? (
            <View
              style={[
                styles.footer,
                {
                  borderTopColor: theme.colors.border,
                  paddingHorizontal: theme.spacing.lg,
                  paddingTop: theme.spacing.md,
                },
              ]}
            >
              {footer}
            </View>
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    bottom: 0,
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  container: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  handle: {
    alignSelf: 'center',
    borderRadius: 3,
    height: 4,
    opacity: 0.5,
    width: 36,
  },
  header: {
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    gap: 12,
    paddingBottom: 12,
    paddingTop: 8,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  sheet: {
    maxHeight: '92%',
    overflow: 'hidden',
  },
});
