import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

// SecureStore keys only allow alphanumerics, ".", "-" and "_".
const SECURE_KEY = 'bacurilabs.token';
// Key used by previous app versions, which kept the token in AsyncStorage.
const LEGACY_KEY = '@BacuriLabs:token';

// expo-secure-store has no web implementation, so the web build keeps using
// AsyncStorage (localStorage).
const isWeb = Platform.OS === 'web';

export async function getToken(): Promise<string | null> {
  if (isWeb) {
    return AsyncStorage.getItem(LEGACY_KEY);
  }

  const token = await SecureStore.getItemAsync(SECURE_KEY);
  if (token) {
    return token;
  }

  // One-time migration of a token saved by an older version of the app.
  const legacyToken = await AsyncStorage.getItem(LEGACY_KEY);
  if (legacyToken) {
    await SecureStore.setItemAsync(SECURE_KEY, legacyToken);
    await AsyncStorage.removeItem(LEGACY_KEY);
  }

  return legacyToken;
}

export async function setToken(token: string): Promise<void> {
  if (isWeb) {
    await AsyncStorage.setItem(LEGACY_KEY, token);
    return;
  }

  await SecureStore.setItemAsync(SECURE_KEY, token);
}

export async function removeToken(): Promise<void> {
  if (isWeb) {
    await AsyncStorage.removeItem(LEGACY_KEY);
    return;
  }

  await SecureStore.deleteItemAsync(SECURE_KEY);
}
