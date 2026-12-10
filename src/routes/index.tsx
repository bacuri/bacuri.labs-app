import { useEffect } from 'react';
import * as SplashScreen from 'expo-splash-screen';

import SignOutStack from './SignOutStack';
import SignInStack from './SignInStack';

import { useAuth } from '../contexts/auth';

function Routes() {
  const { signed, loading } = useAuth();

  // App.tsx keeps the splash screen up until fonts and i18n are ready, then
  // mounts Routes; hide it only once the stored token has been read, so the
  // login screen never flashes for a signed-in user.
  useEffect(() => {
    if (!loading) {
      SplashScreen.hideAsync();
    }
  }, [loading]);

  if (loading) {
    return null;
  }

  return !signed ? <SignOutStack /> : <SignInStack />;
}

export default Routes;
