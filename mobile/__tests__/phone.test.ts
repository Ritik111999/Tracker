import { Linking } from 'react-native';

import {
  buildTelUri,
  openMemberDialer,
  sanitizePhoneNumber,
} from '../src/lib/phone';

describe('phone dialer helpers', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('normalizes formatted phone numbers cleanly', () => {
    expect(sanitizePhoneNumber('+91 98200-11002')).toBe('+919820011002');
    expect(sanitizePhoneNumber('(022) 2640 1234')).toBe('02226401234');
    expect(sanitizePhoneNumber('  ')).toBeNull();
    expect(sanitizePhoneNumber('12')).toBeNull();
  });

  it('builds tel URIs and opens the dialer with prefilled number', async () => {
    expect(buildTelUri('+91 98200 11002')).toBe('tel:+919820011002');
    expect(buildTelUri(null)).toBeNull();

    const openSpy = jest.spyOn(Linking, 'openURL').mockResolvedValueOnce();
    const onError = jest.fn();

    const opened = await openMemberDialer(
      'Aarav Mehta',
      '+91 98200 11002',
      onError,
    );

    expect(opened).toBe(true);
    expect(openSpy).toHaveBeenCalledWith('tel:+919820011002');
    expect(onError).not.toHaveBeenCalled();
  });

  it('reports cleanly when member has no valid phone number', async () => {
    const openSpy = jest.spyOn(Linking, 'openURL').mockClear();
    const onError = jest.fn();

    const opened = await openMemberDialer('Kabir Rao', null, onError);

    expect(opened).toBe(false);
    expect(openSpy).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith('No phone number added for Kabir Rao');
  });
});
