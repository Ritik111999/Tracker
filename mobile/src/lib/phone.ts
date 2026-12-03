import { Linking } from 'react-native';

export function sanitizePhoneNumber(value?: string | null): string | null {
  if (!value) {
    return null;
  }
  const trimmed = value.trim();
  const hasLeadingPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 3) {
    return null;
  }
  return `${hasLeadingPlus ? '+' : ''}${digits}`;
}

export function buildTelUri(value?: string | null): string | null {
  const normalized = sanitizePhoneNumber(value);
  return normalized ? `tel:${normalized}` : null;
}

export async function openMemberDialer(
  displayName: string,
  mobile: string | null | undefined,
  onUnavailable: (message: string) => void,
): Promise<boolean> {
  const uri = buildTelUri(mobile);
  if (!uri) {
    onUnavailable(`No phone number added for ${displayName}`);
    return false;
  }

  try {
    await Linking.openURL(uri);
    return true;
  } catch {
    onUnavailable(`Could not open phone dialer for ${displayName}`);
    return false;
  }
}
