import { render } from '@testing-library/react-native';
import * as SplashScreen from 'expo-splash-screen';

import Routes from '.';

const mockAuth = { signed: false, loading: false };

jest.mock('../contexts/auth', () => ({
  useAuth: () => mockAuth,
}));

jest.mock('./SignOutStack', () => {
  const React = require('react');
  const { Text } = require('react-native');

  return function MockSignOutStack() {
    return React.createElement(Text, null, 'SignOutStack');
  };
});

jest.mock('./SignInStack', () => {
  const React = require('react');
  const { Text } = require('react-native');

  return function MockSignInStack() {
    return React.createElement(Text, null, 'SignInStack');
  };
});

describe('Routes', () => {
  beforeEach(() => {
    jest.mocked(SplashScreen.hideAsync).mockClear();
    mockAuth.signed = false;
    mockAuth.loading = false;
  });

  it('renders nothing and keeps the splash screen while auth is loading', () => {
    mockAuth.loading = true;

    const { queryByText } = render(<Routes />);

    expect(queryByText('SignOutStack')).toBeNull();
    expect(queryByText('SignInStack')).toBeNull();
    expect(SplashScreen.hideAsync).not.toHaveBeenCalled();
  });

  it('hides the splash screen once auth has loaded', () => {
    render(<Routes />);

    expect(SplashScreen.hideAsync).toHaveBeenCalled();
  });

  it('renders the sign-out stack when the user is signed out', () => {
    const { getByText } = render(<Routes />);

    expect(getByText('SignOutStack')).toBeTruthy();
  });

  it('renders the sign-in stack when the user is signed in', () => {
    mockAuth.signed = true;

    const { getByText } = render(<Routes />);

    expect(getByText('SignInStack')).toBeTruthy();
  });
});
