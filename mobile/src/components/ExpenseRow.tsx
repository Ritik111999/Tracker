import React from 'react';
import {
  BedDouble,
  Beer,
  Car,
  Coffee,
  HandCoins,
  HeartPulse,
  Landmark,
  Martini,
  Plug,
  ReceiptText,
  ShoppingBag,
  ShoppingCart,
  Ticket,
  TicketCheck,
  Utensils,
  Waves,
  Fuel,
  Banknote,
  Plane,
  Bus,
  Bike,
  Gamepad2,
  Sparkles,
  CircleDollarSign,
  type LucideIcon,
} from 'lucide-react-native';
import {Expense} from '../api/types';
import {useTheme} from '../theme';
import {formatMoney} from '../utils/money';
import {formatDate} from '../utils/dates';
import {Avatar, Badge, Txt} from './ui';
import {Pressable, StyleSheet, View} from 'react-native';
import {fonts} from '../theme';
import {paymentMethodLabel, statusLabel} from '../utils/format';

const ICONS: Record<string, LucideIcon> = {
  utensils: Utensils,
  coffee: Coffee,
  beer: Beer,
  'bed-double': BedDouble,
  car: Car,
  plane: Plane,
  bus: Bus,
  bike: Bike,
  ticket: Ticket,
  'ticket-check': TicketCheck,
  'shopping-bag': ShoppingBag,
  'shopping-cart': ShoppingCart,
  martini: Martini,
  'heart-pulse': HeartPulse,
  'hand-coins': HandCoins,
  plug: Plug,
  receipt: ReceiptText,
  waves: Waves,
  fuel: Fuel,
  landmark: Landmark,
  banknote: Banknote,
  gamepad: Gamepad2,
  sparkles: Sparkles,
};

export function CategoryIcon({
  icon,
  color,
  size = 20,
}: {
  icon?: string | null;
  color: string;
  size?: number;
}) {
  const Icon = (icon ? ICONS[icon] : undefined) ?? CircleDollarSign;
  return <Icon size={size} color={color} />;
}

export function ExpenseRow({
  expense,
  myMemberId,
  currency,
  onPress,
  showDate = false,
}: {
  expense: Expense;
  myMemberId?: number | null;
  currency: string;
  onPress?: () => void;
  showDate?: boolean;
}) {
  const {colors} = useTheme();
  const mySplit = myMemberId
    ? expense.splits?.find(split => split.member_id === myMemberId)
    : undefined;
  const payerNames = (expense.payers ?? [])
    .map(payer => (payer.payer_type === 'fund' ? 'Trip fund' : payer.display_name))
    .join(', ');
  const iconColor = expense.category?.color ?? colors.primary;
  const commentCount = expense.comments_count ?? expense.comments?.length ?? 0;

  return (
    <Pressable
      onPress={onPress}
      style={({pressed}) => [styles.row, pressed && {opacity: 0.7}]}>
      <View style={[styles.icon, {backgroundColor: `${iconColor}18`}]}>
        <CategoryIcon icon={expense.category?.icon} color={iconColor} />
      </View>
      <View style={{flex: 1, marginLeft: 12}}>
        <View style={{flexDirection: 'row', alignItems: 'center', gap: 6}}>
          <Txt variant="body" style={{fontFamily: fonts.medium, flexShrink: 1}} numberOfLines={1}>
            {expense.title}
          </Txt>
          {expense.status === 'draft' ? <Badge label="Draft" tone="warning" /> : null}
        </View>
        <Txt variant="caption" color={colors.muted} numberOfLines={1} style={{marginTop: 3}}>
          {payerNames ? `${payerNames} paid` : 'Recorded'}
          {` · ${paymentMethodLabel(expense.payment_method)}`}
          {showDate ? ` · ${formatDate(expense.transaction_date)}` : ''}
        </Txt>
        <View style={styles.metaRow}>
          {expense.receipts?.length ? (
            <Badge label={`${expense.receipts.length} receipt${expense.receipts.length > 1 ? 's' : ''}`} tone="primary" />
          ) : null}
          {commentCount > 0 ? <Badge label={`${commentCount} comment${commentCount > 1 ? 's' : ''}`} tone="neutral" /> : null}
          {expense.refunded_minor > 0 ? <Badge label="Refunded" tone="success" /> : null}
        </View>
      </View>
      <View style={{alignItems: 'flex-end', marginLeft: 10}}>
        <Txt variant="body" style={{fontFamily: fonts.medium, fontWeight: '700'}}>
          {formatMoney(expense.base_amount_minor, currency)}
        </Txt>
        {mySplit ? (
          <Txt
            variant="caption"
            color={mySplit.amount_minor > 0 ? colors.muted : colors.success}
            style={{marginTop: 3}}>
            your share {formatMoney(mySplit.amount_minor, currency)}
          </Txt>
        ) : (
          <Txt variant="caption" color={colors.muted} style={{marginTop: 3}}>
            not involved
          </Txt>
        )}
      </View>
    </Pressable>
  );
}

export function MemberPill({
  name,
  avatarUrl,
  meta,
  amount,
  amountTone,
}: {
  name: string;
  avatarUrl?: string | null;
  meta?: string;
  amount?: string;
  amountTone?: string;
}) {
  const {colors} = useTheme();
  return (
    <View style={styles.memberPill}>
      <Avatar name={name} url={avatarUrl} size={38} />
      <View style={{flex: 1, marginLeft: 10}}>
        <Txt variant="body" style={{fontFamily: fonts.medium}}>{name}</Txt>
        {meta ? <Txt variant="caption" color={colors.muted} style={{marginTop: 2}}>{meta}</Txt> : null}
      </View>
      {amount ? (
        <Txt variant="body" color={amountTone} style={{fontFamily: fonts.medium}}>{amount}</Txt>
      ) : null}
    </View>
  );
}

export function StatusPill({status}: {status: string}) {
  const tone =
    status === 'confirmed' || status === 'returned' || status === 'active' || status === 'recorded'
      ? 'success'
      : status === 'pending' || status === 'upcoming' || status === 'draft'
      ? 'warning'
      : status === 'rejected' || status === 'forfeited'
      ? 'danger'
      : 'neutral';
  return <Badge label={statusLabel(status)} tone={tone as 'success' | 'warning' | 'danger' | 'neutral'} />;
}

const styles = StyleSheet.create({
  row: {flexDirection: 'row', alignItems: 'center', paddingVertical: 12},
  icon: {width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center'},
  metaRow: {flexDirection: 'row', gap: 6, marginTop: 5, flexWrap: 'wrap'},
  memberPill: {flexDirection: 'row', alignItems: 'center', paddingVertical: 10},
});
