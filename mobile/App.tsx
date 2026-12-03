import React, { useEffect } from 'react';

import { API_BASE_URL } from './src/config';
import { RootNavigator } from './src/navigation/RootNavigator';
import { AppProviders } from './src/providers/AppProviders';

export default function App() {
  useEffect(() => {
    if (typeof globalThis.fetch === 'function') {
      globalThis.fetch(`${API_BASE_URL}/health`).catch(() => undefined);
    }
  }, []);

  return (
    <AppProviders>
      <RootNavigator />
    </AppProviders>
  );
}
