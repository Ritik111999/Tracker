import * as Keychain from 'react-native-keychain';

import { KEYCHAIN_SERVICE } from './keys';

const USERNAME = 'goasplit';

export async function saveToken(token: string): Promise<void> {
  await Keychain.setGenericPassword(USERNAME, token, {
    service: KEYCHAIN_SERVICE,
  });
}

export async function loadToken(): Promise<string | null> {
  const credentials = await Keychain.getGenericPassword({
    service: KEYCHAIN_SERVICE,
  });

  return credentials ? credentials.password : null;
}

export async function clearToken(): Promise<void> {
  await Keychain.resetGenericPassword({ service: KEYCHAIN_SERVICE });
}
