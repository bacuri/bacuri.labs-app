import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

import { getToken, setToken, removeToken } from './tokenStorage';

const LEGACY_KEY = '@BacuriLabs:token';

interface WebModules {
  storage: typeof import('./tokenStorage');
  asyncStorage: typeof AsyncStorage;
  secureStore: typeof SecureStore;
}

// Loads a fresh copy of tokenStorage (and the storage modules it uses) with
// Platform.OS set to web, since the platform is read at module load time.
function loadWebStorage(): WebModules {
  let modules: WebModules | undefined;

  jest.isolateModules(() => {
    const originalOS = Platform.OS;
    Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
    // The official AsyncStorage Jest mock is CommonJS, without a default.
    const asyncStorageModule = require('@react-native-async-storage/async-storage');
    modules = {
      storage: require('./tokenStorage'),
      asyncStorage: asyncStorageModule.default ?? asyncStorageModule,
      secureStore: require('expo-secure-store'),
    };
    Object.defineProperty(Platform, 'OS', {
      value: originalOS,
      configurable: true,
    });
  });

  if (!modules) {
    throw new Error('failed to load tokenStorage');
  }

  return modules;
}

describe('tokenStorage', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    await SecureStore.deleteItemAsync('bacurilabs.token');
    jest.clearAllMocks();
  });

  it('returns null when no token is stored', async () => {
    await expect(getToken()).resolves.toBeNull();
  });

  it('stores the token in SecureStore, not AsyncStorage', async () => {
    await setToken('abc');

    await expect(getToken()).resolves.toBe('abc');
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith(
      'bacurilabs.token',
      'abc',
    );
    expect(AsyncStorage.setItem).not.toHaveBeenCalled();
  });

  it('removes the token', async () => {
    await setToken('abc');
    await removeToken();

    await expect(getToken()).resolves.toBeNull();
  });

  it('migrates a token left in AsyncStorage by an older version', async () => {
    await AsyncStorage.setItem(LEGACY_KEY, 'legacy-token');

    await expect(getToken()).resolves.toBe('legacy-token');

    expect(SecureStore.setItemAsync).toHaveBeenCalledWith(
      'bacurilabs.token',
      'legacy-token',
    );
    await expect(AsyncStorage.getItem(LEGACY_KEY)).resolves.toBeNull();
    await expect(getToken()).resolves.toBe('legacy-token');
  });

  it('falls back to AsyncStorage on web, where SecureStore is unavailable', async () => {
    const { storage, asyncStorage, secureStore } = loadWebStorage();

    await storage.setToken('web-token');
    await expect(storage.getToken()).resolves.toBe('web-token');
    await expect(asyncStorage.getItem(LEGACY_KEY)).resolves.toBe('web-token');

    await storage.removeToken();
    await expect(storage.getToken()).resolves.toBeNull();
    expect(secureStore.setItemAsync).not.toHaveBeenCalled();
    expect(secureStore.getItemAsync).not.toHaveBeenCalled();
  });
});
