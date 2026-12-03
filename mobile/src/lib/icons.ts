import {
  BedDouble,
  Car,
  HandCoins,
  HeartPulse,
  Martini,
  Plug,
  Receipt,
  ShoppingBag,
  ShoppingCart,
  Ticket,
  TicketCheck,
  Utensils,
  type LucideIcon,
} from 'lucide-react-native';

const categoryIcons: Record<string, LucideIcon> = {
  utensils: Utensils,
  'bed-double': BedDouble,
  car: Car,
  ticket: Ticket,
  'shopping-bag': ShoppingBag,
  'shopping-cart': ShoppingCart,
  martini: Martini,
  'ticket-check': TicketCheck,
  'heart-pulse': HeartPulse,
  'hand-coins': HandCoins,
  plug: Plug,
  receipt: Receipt,
};

export function categoryIcon(name?: string | null): LucideIcon {
  return categoryIcons[name ?? ''] ?? Receipt;
}
