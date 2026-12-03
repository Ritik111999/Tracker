/* eslint-env jest */
require('react-native-gesture-handler/jestSetup');

if (typeof window === 'object' && typeof window.dispatchEvent !== 'function') {
  window.dispatchEvent = () => true;
}

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest'),
);

jest.mock('react-native-safe-area-context', () =>
  require('react-native-safe-area-context/jest/mock').default,
);

jest.mock('@react-native-community/netinfo', () =>
  require('@react-native-community/netinfo/jest/netinfo-mock'),
);

jest.mock('react-native-keychain', () => ({
  getGenericPassword: jest.fn(async () => false),
  resetGenericPassword: jest.fn(async () => true),
  setGenericPassword: jest.fn(async () => ({})),
}));

jest.mock('react-native-fs', () => ({
  CachesDirectoryPath: '/tmp/goasplit-caches',
  DocumentDirectoryPath: '/tmp/goasplit-documents',
  DownloadDirectoryPath: '/tmp/goasplit-downloads',
  TemporaryDirectoryPath: '/tmp',
  copyFile: jest.fn(async () => undefined),
  downloadFile: jest.fn(() => ({ promise: Promise.resolve({ statusCode: 200, bytesWritten: 100 }) })),
  exists: jest.fn(async () => false),
  mkdir: jest.fn(async () => undefined),
  unlink: jest.fn(async () => undefined),
  writeFile: jest.fn(async () => undefined),
}));

jest.mock('@react-native-clipboard/clipboard', () => ({
  __esModule: true,
  default: {
    setString: jest.fn(),
    getString: jest.fn(async () => ''),
  },
}));

jest.mock('react-native-share', () => ({
  __esModule: true,
  default: {
    open: jest.fn(async () => ({ success: true })),
  },
}));

jest.mock('react-native-image-picker', () => ({
  launchCamera: jest.fn(async () => ({ didCancel: true })),
  launchImageLibrary: jest.fn(async () => ({ didCancel: true })),
}));

jest.mock('react-native-image-crop-picker', () => ({
  __esModule: true,
  default: {
    openCropper: jest.fn(async () => ({ path: '' })),
    openCamera: jest.fn(async () => ({ path: '' })),
    openPicker: jest.fn(async () => ({ path: '' })),
  },
}));

jest.mock('@react-native-documents/picker', () => ({
  pick: jest.fn(async () => []),
  types: {
    images: 'image/*',
    pdf: 'application/pdf',
    allFiles: '*/*',
  },
}));

jest.mock('react-native-image-viewing', () => {
  const React = require('react');
  const { View } = require('react-native');

  return {
    __esModule: true,
    default: props => (props.visible ? React.createElement(View, props) : null),
  };
});

jest.mock('react-native-qrcode-svg', () => {
  const React = require('react');
  const { View } = require('react-native');

  return {
    __esModule: true,
    default: props => React.createElement(View, props),
  };
});

jest.mock('@maplibre/maplibre-react-native', () => {
  const React = require('react');
  const { View } = require('react-native');
  const Mock = props => React.createElement(View, props, props.children);

  return {
    __esModule: true,
    Map: React.forwardRef((props, _ref) =>
      React.createElement(View, props, props.children),
    ),
    Camera: React.forwardRef((props, _ref) =>
      React.createElement(View, props, props.children),
    ),
    Marker: Mock,
    ViewAnnotation: Mock,
    Callout: Mock,
    UserLocation: Mock,
    GeoJSONSource: Mock,
    Layer: Mock,
    OfflineManager: {
      createPack: jest.fn(async () => ({
        id: 'mock-pack',
        bounds: [73.65, 14.88, 74.36, 15.82],
        metadata: {},
        status: jest.fn(async () => ({
          id: 'mock-pack',
          state: 'complete',
          percentage: 100,
          completedResourceCount: 0,
          completedResourceSize: 0,
          completedTileCount: 0,
          completedTileSize: 0,
          requiredResourceCount: 0,
        })),
      })),
      getPacks: jest.fn(async () => []),
      deletePack: jest.fn(async () => undefined),
      invalidatePack: jest.fn(async () => undefined),
      setTileCountLimit: jest.fn(),
      setMaximumAmbientCacheSize: jest.fn(async () => undefined),
      removeListener: jest.fn(),
    },
    LocationManager: {
      start: jest.fn(),
      stop: jest.fn(),
      addListener: jest.fn(),
      removeListener: jest.fn(),
      setMinDisplacement: jest.fn(),
      getCurrentPosition: jest.fn(async () => undefined),
    },
  };
});

jest.mock('@react-native-community/datetimepicker', () => {
  const React = require('react');
  const { View } = require('react-native');

  return {
    __esModule: true,
    default: props => React.createElement(View, props),
    DateTimePickerAndroid: {
      open: jest.fn(),
      dismiss: jest.fn(async () => true),
    },
  };
});

jest.mock('react-native-linear-gradient', () => {
  const React = require('react');
  const { View } = require('react-native');

  return {
    __esModule: true,
    default: props => React.createElement(View, props),
  };
});

jest.mock('react-native-svg', () => {
  const React = require('react');
  const { View } = require('react-native');
  const Mock = props => React.createElement(View, props);

  return new Proxy(
    {},
    {
      get(target, property) {
        if (property === '__esModule') {
          return true;
        }
        return property === 'default' ? Mock : Mock;
      },
    },
  );
});

jest.mock('lucide-react-native', () => {
  const React = require('react');
  const { View } = require('react-native');
  const Icon = props => React.createElement(View, props);

  return new Proxy(
    {},
    {
      get(target, property) {
        if (property === '__esModule') {
          return true;
        }
        return property === 'default' ? Icon : Icon;
      },
    },
  );
});
