import React, {ReactNode, useEffect, useRef} from 'react';
import {
  ActivityIndicator,
  Animated,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  PressableProps,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  TextProps,
  View,
  ViewStyle,
} from 'react-native';
import {SafeAreaView, useSafeAreaInsets} from 'react-native-safe-area-context';
import {ChevronRight, X} from 'lucide-react-native';
import {fonts, Palette, radius, useTheme} from '../theme';
import {initials, avatarColor} from '../utils/format';

export type IconComponent = React.ComponentType<{
  color?: string;
  size?: number;
  strokeWidth?: number;
  fill?: string;
}>;

export function Screen({
  children,
  scroll = false,
  padded = true,
  background,
  refreshControl,
  style,
  contentContainerStyle,
}: {
  children: ReactNode;
  scroll?: boolean;
  padded?: boolean;
  background?: string;
  refreshControl?: React.ReactElement;
  style?: StyleProp<ViewStyle>;
  contentContainerStyle?: StyleProp<ViewStyle>;
}) {
  const {colors} = useTheme();
  const insets = useSafeAreaInsets();
  const inner = (
    <View style={[padded && styles.padded, contentContainerStyle]}>{children}</View>
  );
  return (
    <SafeAreaView
      edges={['left', 'right', 'bottom']}
      style={[{flex: 1, backgroundColor: background ?? colors.bg}, style]}>
      <KeyboardAvoidingView
        style={{flex: 1}}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}>
        {scroll ? (
          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            refreshControl={refreshControl}
            contentContainerStyle={[
              {paddingBottom: Math.max(insets.bottom, 16) + 28},
              contentContainerStyle,
            ]}>
            {inner}
          </ScrollView>
        ) : (
          inner
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function Txt({
  children,
  variant = 'body',
  color,
  center,
  numberOfLines,
  style,
  ...props
}: TextProps & {
  variant?: 'hero' | 'h1' | 'h2' | 'h3' | 'body' | 'small' | 'caption' | 'label' | 'mono';
  color?: string;
  center?: boolean;
}) {
  const {colors} = useTheme();
  const variantStyle = textStyles[variant];
  return (
    <Text
      {...props}
      numberOfLines={numberOfLines}
      style={[variantStyle, {color: color ?? colors.text}, center && {textAlign: 'center'}, style]}>
      {children}
    </Text>
  );
}

const textStyles = StyleSheet.create({
  hero: {fontSize: 34, lineHeight: 40, fontFamily: fonts.bold, fontWeight: '800', letterSpacing: -0.8},
  h1: {fontSize: 26, lineHeight: 32, fontFamily: fonts.bold, fontWeight: '800', letterSpacing: -0.5},
  h2: {fontSize: 20, lineHeight: 26, fontFamily: fonts.medium, fontWeight: '700', letterSpacing: -0.2},
  h3: {fontSize: 17, lineHeight: 23, fontFamily: fonts.medium, fontWeight: '700'},
  body: {fontSize: 15, lineHeight: 22},
  small: {fontSize: 13, lineHeight: 19},
  caption: {fontSize: 11.5, lineHeight: 16, letterSpacing: 0.15},
  label: {fontSize: 12.5, lineHeight: 17, fontFamily: fonts.medium, fontWeight: '600', letterSpacing: 0.2},
  mono: {fontSize: 14, lineHeight: 20, fontVariant: ['tabular-nums']},
});

export function Card({
  children,
  style,
  onPress,
  padded = true,
  tone,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  padded?: boolean;
  tone?: string;
}) {
  const {colors} = useTheme();
  const base = [
    styles.card,
    {
      backgroundColor: tone ?? colors.surface,
      borderColor: colors.border,
      shadowColor: colors.shadow,
    },
    padded && styles.cardPadded,
    style,
  ];
  if (onPress) {
    return (
      <Pressable onPress={onPress} style={({pressed}) => [base, pressed && styles.pressed]}>
        {children}
      </Pressable>
    );
  }
  return <View style={base}>{children}</View>;
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  icon: Icon,
  style,
  fullWidth = true,
}: {
  title: string;
  onPress?: () => void;
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'soft';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  disabled?: boolean;
  icon?: IconComponent;
  style?: StyleProp<ViewStyle>;
  fullWidth?: boolean;
}) {
  const {colors} = useTheme();
  const palette = buttonPalettes(colors, variant);
  const height = size === 'sm' ? 38 : size === 'lg' ? 56 : 48;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({pressed}) => [
        styles.button,
        {
          backgroundColor: palette.bg,
          borderColor: palette.border,
          height,
          opacity: disabled ? 0.5 : pressed ? 0.85 : 1,
          alignSelf: fullWidth ? 'stretch' : 'flex-start',
          paddingHorizontal: size === 'sm' ? 14 : 20,
        },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={palette.text} />
      ) : (
        <>
          {Icon ? <Icon size={size === 'sm' ? 16 : 18} color={palette.text} /> : null}
          <Text
            style={[
              styles.buttonText,
              {color: palette.text, fontSize: size === 'sm' ? 13.5 : size === 'lg' ? 16 : 15},
            ]}>
            {title}
          </Text>
        </>
      )}
    </Pressable>
  );
}

function buttonPalettes(colors: Palette, variant: string) {
  switch (variant) {
    case 'secondary':
      return {bg: colors.secondary, border: colors.secondary, text: '#FFFFFF'};
    case 'outline':
      return {bg: 'transparent', border: colors.border, text: colors.text};
    case 'ghost':
      return {bg: 'transparent', border: 'transparent', text: colors.primary};
    case 'danger':
      return {bg: colors.danger, border: colors.danger, text: '#FFFFFF'};
    case 'soft':
      return {bg: colors.primarySoft, border: colors.primarySoft, text: colors.primary};
    default:
      return {bg: colors.primary, border: colors.primary, text: colors.primaryText};
  }
}

export function IconButton({
  icon: Icon,
  onPress,
  tone,
  size = 20,
  style,
  accessibilityLabel,
  children,
}: {
  icon?: IconComponent;
  onPress?: () => void;
  tone?: string;
  size?: number;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  children?: React.ReactNode;
}) {
  const {colors} = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      hitSlop={8}
      style={({pressed}) => [
        styles.iconButton,
        {backgroundColor: colors.surfaceAlt, borderColor: colors.border},
        pressed && styles.pressed,
        style,
      ]}>
      {Icon ? <Icon size={size} color={tone ?? colors.text} /> : children}
    </Pressable>
  );
}

export function Badge({
  label,
  tone = 'neutral',
  color,
  backgroundColor,
  icon: Icon,
}: {
  label: string;
  tone?: 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'secondary';
  color?: string;
  backgroundColor?: string;
  icon?: IconComponent;
}) {
  const {colors} = useTheme();
  const tones = {
    neutral: {bg: colors.surfaceAlt, fg: colors.muted},
    primary: {bg: colors.primarySoft, fg: colors.primary},
    success: {bg: colors.successSoft, fg: colors.success},
    warning: {bg: colors.warningSoft, fg: colors.warning},
    danger: {bg: colors.dangerSoft, fg: colors.danger},
    secondary: {bg: colors.secondarySoft, fg: colors.secondary},
  }[tone];
  return (
    <View style={[styles.badge, {backgroundColor: backgroundColor ?? tones.bg}]}>
      {Icon ? <Icon size={12} color={color ?? tones.fg} /> : null}
      <Text style={[styles.badgeText, {color: color ?? tones.fg}]}>{label}</Text>
    </View>
  );
}

export function Avatar({
  name,
  url,
  size = 40,
  style,
}: {
  name?: string | null;
  url?: string | null;
  size?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const bg = avatarColor(name ?? 'member');
  if (url) {
    return (
      <Image
        source={{uri: url}}
        style={[
          {width: size, height: size, borderRadius: size / 2, backgroundColor: bg},
          style as any,
        ]}
      />
    );
  }
  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: bg,
          alignItems: 'center',
          justifyContent: 'center',
        },
        style,
      ]}>
      <Text style={{color: '#FFFFFF', fontSize: size * 0.36, fontWeight: '700'}}>
        {initials(name)}
      </Text>
    </View>
  );
}

export function Input({
  label,
  error,
  hint,
  icon: Icon,
  right,
  style,
  ...props
}: TextInputProps & {
  label?: string;
  error?: string | null;
  hint?: string;
  icon?: IconComponent;
  right?: ReactNode;
}) {
  const {colors} = useTheme();
  return (
    <View style={styles.inputWrap}>
      {label ? <Txt variant="label" color={colors.textSoft} style={{marginBottom: 7}}>{label}</Txt> : null}
      <View
        style={[
          styles.inputShell,
          {backgroundColor: colors.surface, borderColor: error ? colors.danger : colors.border},
        ]}>
        {Icon ? <Icon size={18} color={colors.muted} /> : null}
        <TextInput
          placeholderTextColor={colors.muted}
          {...props}
          style={[styles.input, {color: colors.text}, style]}
        />
        {right}
      </View>
      {error ? <Text style={[styles.inputHint, {color: colors.danger}]}>{error}</Text> : null}
      {!error && hint ? <Text style={[styles.inputHint, {color: colors.muted}]}>{hint}</Text> : null}
    </View>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  icon: Icon,
  style,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: IconComponent;
  style?: StyleProp<ViewStyle>;
}) {
  const {colors} = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({pressed}) => [
        styles.chip,
        {
          backgroundColor: selected ? colors.primary : colors.surface,
          borderColor: selected ? colors.primary : colors.border,
          opacity: pressed ? 0.75 : 1,
        },
        style,
      ]}>
      {Icon ? <Icon size={14} color={selected ? colors.primaryText : colors.muted} /> : null}
      <Text
        style={[
          styles.chipText,
          {color: selected ? colors.primaryText : colors.textSoft},
        ]}>
        {label}
      </Text>
    </Pressable>
  );
}

export function SectionHeader({
  title,
  actionLabel,
  onAction,
  subtitle,
  style,
}: {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
  subtitle?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const {colors} = useTheme();
  return (
    <View style={[styles.sectionHeader, style]}>
      <View style={{flex: 1}}>
        <Txt variant="h3">{title}</Txt>
        {subtitle ? <Txt variant="caption" color={colors.muted} style={{marginTop: 2}}>{subtitle}</Txt> : null}
      </View>
      {actionLabel ? (
        <Pressable onPress={onAction} hitSlop={8} style={styles.sectionAction}>
          <Text style={[styles.sectionActionText, {color: colors.primary}]}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  message,
  description,
  actionLabel,
  onAction,
  action,
  compact = false,
}: {
  icon?: IconComponent;
  title: string;
  message?: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  action?: React.ReactNode;
  compact?: boolean;
}) {
  const {colors} = useTheme();
  return (
    <View style={[styles.empty, compact && {paddingVertical: 24}]}>
      {Icon ? (
        <View style={[styles.emptyIcon, {backgroundColor: colors.primarySoft}]}>
          <Icon size={26} color={colors.primary} />
        </View>
      ) : null}
      <Txt variant="h3" center style={{marginTop: Icon ? 12 : 0}}>
        {title}
      </Txt>
      {message || description ? (
        <Txt variant="small" color={colors.muted} center style={{marginTop: 6, maxWidth: 280}}>
          {message ?? description}
        </Txt>
      ) : null}
      {actionLabel && onAction ? (
        <Button title={actionLabel} onPress={onAction} variant="soft" size="sm" style={{marginTop: 16}} fullWidth={false} />
      ) : null}
      {action ? <View style={{marginTop: 16, alignSelf: 'stretch'}}>{action}</View> : null}
    </View>
  );
}

export function ProgressBar({
  value,
  percent,
  color,
  tone,
  height = 8,
  track,
}: {
  value?: number;
  percent?: number;
  color?: string;
  tone?: 'primary' | 'success' | 'warning' | 'danger';
  height?: number;
  track?: string;
}) {
  const {colors} = useTheme();
  const toneColors = {
    primary: colors.primary,
    success: colors.success,
    warning: colors.warning,
    danger: colors.danger,
  };
  const resolved = color ?? (tone ? toneColors[tone] : colors.primary);
  const clamped = Math.max(0, Math.min(100, percent ?? value ?? 0));
  return (
    <View
      style={{
        height,
        borderRadius: height / 2,
        backgroundColor: track ?? colors.surfaceAlt,
        overflow: 'hidden',
      }}>
      <View
        style={{
          width: `${clamped}%`,
          height,
          borderRadius: height / 2,
          backgroundColor: resolved,
        }}
      />
    </View>
  );
}

export function Divider({style}: {style?: StyleProp<ViewStyle>}) {
  const {colors} = useTheme();
  return <View style={[{height: StyleSheet.hairlineWidth, backgroundColor: colors.border}, style]} />;
}

export function StatTile({
  label,
  value,
  hint,
  tone,
  icon: Icon,
  style,
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: string;
  icon?: IconComponent;
  style?: StyleProp<ViewStyle>;
}) {
  const {colors} = useTheme();
  return (
    <View
      style={[
        styles.statTile,
        {backgroundColor: colors.surface, borderColor: colors.border},
        style,
      ]}>
      <View style={styles.statTop}>
        <Txt variant="caption" color={colors.muted}>{label}</Txt>
        {Icon ? <Icon size={15} color={tone ?? colors.primary} /> : null}
      </View>
      <Txt variant="h3" color={tone} style={{marginTop: 6}} numberOfLines={1}>
        {value}
      </Txt>
      {hint ? <Txt variant="caption" color={colors.muted} style={{marginTop: 2}} numberOfLines={1}>{hint}</Txt> : null}
    </View>
  );
}

export function ListRow({
  icon: Icon,
  iconColor,
  title,
  subtitle,
  value,
  valueTone,
  onPress,
  right,
  badge,
  style,
}: {
  icon?: IconComponent;
  iconColor?: string;
  title: string;
  subtitle?: string;
  value?: string;
  valueTone?: string;
  onPress?: () => void;
  right?: ReactNode;
  badge?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const {colors} = useTheme();
  const content = (
    <View style={[styles.row, style]}>
      {Icon ? (
        <View style={[styles.rowIcon, {backgroundColor: `${iconColor ?? colors.primary}18`}]}>
          <Icon size={19} color={iconColor ?? colors.primary} />
        </View>
      ) : null}
      <View style={{flex: 1, marginLeft: Icon ? 12 : 0}}>
        <View style={{flexDirection: 'row', alignItems: 'center', gap: 8}}>
          <Txt variant="body" style={{fontFamily: fonts.medium, flexShrink: 1}} numberOfLines={1}>
            {title}
          </Txt>
          {badge}
        </View>
        {subtitle ? (
          <Txt variant="caption" color={colors.muted} style={{marginTop: 2}} numberOfLines={1}>
            {subtitle}
          </Txt>
        ) : null}
      </View>
      {value ? (
        <Txt variant="body" color={valueTone} style={{fontFamily: fonts.medium, marginLeft: 10}}>
          {value}
        </Txt>
      ) : null}
      {right ? <View style={{marginLeft: 8}}>{right}</View> : null}
      {onPress ? <ChevronRight size={17} color={colors.muted} style={{marginLeft: 6}} /> : null}
    </View>
  );
  if (onPress) {
    return (
      <Pressable onPress={onPress} style={({pressed}) => pressed && {opacity: 0.7}}>
        {content}
      </Pressable>
    );
  }
  return content;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  style,
}: {
  options: Array<{value: T; label: string}>;
  value: T;
  onChange: (value: T) => void;
  style?: StyleProp<ViewStyle>;
}) {
  const {colors} = useTheme();
  return (
    <View
      style={[
        styles.segmentWrap,
        {backgroundColor: colors.surfaceAlt, borderColor: colors.border},
        style,
      ]}>
      {options.map(option => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            style={[
              styles.segment,
              active && {backgroundColor: colors.surface, shadowColor: colors.shadow},
            ]}>
            <Text
              style={[
                styles.segmentText,
                {color: active ? colors.text : colors.muted, fontFamily: active ? fonts.medium : fonts.regular},
              ]}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Skeleton({height = 16, width = '100%', style}: {height?: number; width?: number | string; style?: StyleProp<ViewStyle>}) {
  const {colors} = useTheme();
  const opacity = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {toValue: 1, duration: 700, useNativeDriver: true}),
        Animated.timing(opacity, {toValue: 0.5, duration: 700, useNativeDriver: true}),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);
  return (
    <Animated.View
      style={[
        {height, width, borderRadius: 8, backgroundColor: colors.surfaceAlt, opacity},
        style,
      ]}
    />
  );
}

export function LoadingBlock({label = 'Loading…'}: {label?: string}) {
  const {colors} = useTheme();
  return (
    <View style={styles.loadingBlock}>
      <ActivityIndicator color={colors.primary} />
      <Txt variant="small" color={colors.muted} style={{marginTop: 10}}>{label}</Txt>
    </View>
  );
}

export function ModalSheet({
  visible,
  onClose,
  title,
  children,
  footer,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const {colors} = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={[styles.modalBackdrop, {backgroundColor: colors.overlay}]}>
        <Pressable style={{flex: 1}} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.bg,
              paddingBottom: Math.max(insets.bottom, 16),
              borderColor: colors.border,
            },
          ]}>
          <View style={styles.sheetHandle}>
            <View style={[styles.handle, {backgroundColor: colors.border}]} />
          </View>
          <View style={styles.sheetHeader}>
            <Txt variant="h3">{title}</Txt>
            <IconButton icon={X} onPress={onClose} />
          </View>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            style={{maxHeight: 480}}>
            {children}
          </ScrollView>
          {footer ? <View style={{marginTop: 12}}>{footer}</View> : null}
        </View>
      </View>
    </Modal>
  );
}

export function FAB({
  onPress,
  icon: Icon,
  label,
  style,
}: {
  onPress: () => void;
  icon: IconComponent;
  label?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const {colors} = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Pressable
      onPress={onPress}
      style={({pressed}) => [
        styles.fab,
        {
          backgroundColor: colors.secondary,
          bottom: Math.max(insets.bottom, 16) + 12,
          opacity: pressed ? 0.85 : 1,
        },
        label ? {paddingHorizontal: 18} : null,
        style,
      ]}>
      <Icon size={22} color="#FFFFFF" />
      {label ? <Text style={styles.fabLabel}>{label}</Text> : null}
    </Pressable>
  );
}

export function PressableCard(props: PressableProps & {children: ReactNode; style?: StyleProp<ViewStyle>}) {
  const {children, style, ...rest} = props;
  return (
    <Pressable {...rest} style={({pressed}) => [style, pressed && styles.pressed]}>
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  padded: {paddingHorizontal: 16},
  card: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    shadowOpacity: 1,
    shadowRadius: 14,
    shadowOffset: {width: 0, height: 6},
    elevation: 2,
  },
  cardPadded: {padding: 16},
  pressed: {opacity: 0.78},
  button: {
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  buttonText: {fontFamily: fonts.medium, fontWeight: '700'},
  iconButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: radius.pill,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  badgeText: {fontSize: 11, lineHeight: 14, fontFamily: fonts.medium, fontWeight: '600'},
  inputWrap: {gap: 2},
  inputShell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 13,
    minHeight: 50,
  },
  input: {flex: 1, fontSize: 15, paddingVertical: 12, fontFamily: fonts.regular},
  inputHint: {fontSize: 12, marginTop: 5, lineHeight: 16},
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chipText: {fontSize: 12.5, fontFamily: fonts.medium, fontWeight: '600'},
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    gap: 10,
  },
  sectionAction: {paddingVertical: 4, paddingLeft: 8},
  sectionActionText: {fontSize: 13, fontFamily: fonts.medium, fontWeight: '600'},
  empty: {alignItems: 'center', paddingVertical: 40, paddingHorizontal: 20},
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statTile: {
    flex: 1,
    minWidth: 0,
    padding: 13,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  statTop: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6},
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    minHeight: 56,
  },
  rowIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentWrap: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  segment: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentText: {fontSize: 12.5},
  loadingBlock: {alignItems: 'center', justifyContent: 'center', paddingVertical: 48},
  modalBackdrop: {flex: 1, justifyContent: 'flex-end'},
  sheet: {
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 18,
    paddingTop: 8,
    maxHeight: '88%',
  },
  sheetHandle: {alignItems: 'center', paddingVertical: 6},
  handle: {width: 40, height: 4, borderRadius: 2},
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  fab: {
    position: 'absolute',
    right: 18,
    zIndex: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minWidth: 58,
    height: 58,
    borderRadius: 20,
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 14,
    shadowOffset: {width: 0, height: 8},
    elevation: 7,
  },
  fabLabel: {color: '#FFFFFF', fontSize: 15, fontFamily: fonts.medium, fontWeight: '700'},
});
