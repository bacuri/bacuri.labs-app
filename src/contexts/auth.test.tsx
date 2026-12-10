import { Text } from 'react-native';
import { render, waitFor, act, fireEvent } from '@testing-library/react-native';
import MockAdapter from 'axios-mock-adapter';

import httpClient from '../lib/httpClient';
import { getToken, setToken, removeToken } from '../lib/tokenStorage';
import { login as authLogin } from '../services/auth/auth.service';
import { AuthProvider, useAuth } from './auth';

jest.mock('../lib/tokenStorage', () => ({
  getToken: jest.fn(),
  setToken: jest.fn(),
  removeToken: jest.fn(),
}));

jest.mock('../services/auth/auth.service', () => ({
  login: jest.fn(),
}));

const mockedAuthLogin = authLogin as jest.Mock;
const mockedGetToken = getToken as jest.Mock;
const mockedSetToken = setToken as jest.Mock;
const mockedRemoveToken = removeToken as jest.Mock;

const headers = httpClient.defaults.headers as Record<string, unknown>;
const httpMock = new MockAdapter(httpClient);

function Consumer() {
  const { signed, loading, login, logout } = useAuth();

  if (loading) {
    return <Text>loading</Text>;
  }

  return (
    <>
      <Text>{signed ? 'signed-in' : 'signed-out'}</Text>
      <Text onPress={() => login('user@example.com', 'secret123')}>
        login-action
      </Text>
      <Text onPress={() => logout()}>logout-action</Text>
    </>
  );
}

function renderAuth() {
  return render(
    <AuthProvider>
      <Consumer />
    </AuthProvider>,
  );
}

describe('AuthProvider', () => {
  beforeEach(() => {
    mockedAuthLogin.mockReset();
    mockedGetToken.mockReset();
    mockedSetToken.mockReset().mockResolvedValue(undefined);
    mockedRemoveToken.mockReset().mockResolvedValue(undefined);
    httpMock.reset();
    delete headers.Authorization;
  });

  it('reports loading until the stored token has been read', async () => {
    let resolveToken: (token: string | null) => void = () => {};
    mockedGetToken.mockReturnValue(
      new Promise((resolve) => {
        resolveToken = resolve;
      }),
    );

    const { getByText } = renderAuth();

    expect(getByText('loading')).toBeTruthy();

    await act(async () => {
      resolveToken(null);
    });

    expect(getByText('signed-out')).toBeTruthy();
  });

  it('starts signed out when no token is stored', async () => {
    mockedGetToken.mockResolvedValue(null);

    const { getByText } = renderAuth();

    await waitFor(() => expect(getByText('signed-out')).toBeTruthy());
  });

  it('starts signed out when reading the stored token fails', async () => {
    mockedGetToken.mockRejectedValue(new Error('keychain unavailable'));

    const { getByText } = renderAuth();

    await waitFor(() => expect(getByText('signed-out')).toBeTruthy());
  });

  it('restores the stored token and sets the Authorization header on mount', async () => {
    mockedGetToken.mockResolvedValue('stored-token');

    const { getByText } = renderAuth();

    await waitFor(() => expect(getByText('signed-in')).toBeTruthy());
    expect(headers.Authorization).toBe('Bearer stored-token');
  });

  it('logs in by persisting the token and setting the Authorization header', async () => {
    mockedAuthLogin.mockResolvedValue('new-token');
    mockedGetToken.mockResolvedValue(null);

    const { getByText } = renderAuth();
    await waitFor(() => expect(getByText('signed-out')).toBeTruthy());

    await act(async () => {
      fireEvent.press(getByText('login-action'));
    });

    expect(mockedAuthLogin).toHaveBeenCalledWith(
      'user@example.com',
      'secret123',
    );
    expect(mockedSetToken).toHaveBeenCalledWith('new-token');
    expect(headers.Authorization).toBe('Bearer new-token');
    expect(getByText('signed-in')).toBeTruthy();
  });

  it('logs out by removing the stored token and the Authorization header', async () => {
    mockedGetToken.mockResolvedValue('stored-token');

    const { getByText } = renderAuth();
    await waitFor(() => expect(getByText('signed-in')).toBeTruthy());

    await act(async () => {
      fireEvent.press(getByText('logout-action'));
    });

    expect(mockedRemoveToken).toHaveBeenCalled();
    expect(headers.Authorization).toBeUndefined();
    expect(getByText('signed-out')).toBeTruthy();
  });

  it('logs out when an authenticated request returns 401', async () => {
    mockedGetToken.mockResolvedValue('expired-token');
    httpMock.onGet('/user').reply(401);

    const { getByText } = renderAuth();
    await waitFor(() => expect(getByText('signed-in')).toBeTruthy());

    await act(async () => {
      await expect(httpClient.get('/user')).rejects.toMatchObject({
        response: { status: 401 },
      });
    });

    expect(mockedRemoveToken).toHaveBeenCalled();
    expect(headers.Authorization).toBeUndefined();
    expect(getByText('signed-out')).toBeTruthy();
  });

  it('stays signed in when a request fails with a non-401 error', async () => {
    mockedGetToken.mockResolvedValue('stored-token');
    httpMock.onGet('/user').reply(500);

    const { getByText } = renderAuth();
    await waitFor(() => expect(getByText('signed-in')).toBeTruthy());

    await act(async () => {
      await expect(httpClient.get('/user')).rejects.toBeTruthy();
    });

    expect(mockedRemoveToken).not.toHaveBeenCalled();
    expect(getByText('signed-in')).toBeTruthy();
  });

  it('does not log out when the login request itself returns 401', async () => {
    mockedGetToken.mockResolvedValue(null);
    httpMock.onPost('/oauth/token').reply(401);

    renderAuth();
    await waitFor(() => expect(mockedGetToken).toHaveBeenCalled());

    await act(async () => {
      await expect(httpClient.post('/oauth/token')).rejects.toBeTruthy();
    });

    expect(mockedRemoveToken).not.toHaveBeenCalled();
  });

  it('stops handling 401s after unmounting', async () => {
    mockedGetToken.mockResolvedValue('stored-token');
    httpMock.onGet('/user').reply(401);

    const { getByText, unmount } = renderAuth();
    await waitFor(() => expect(getByText('signed-in')).toBeTruthy());
    unmount();

    await expect(httpClient.get('/user')).rejects.toBeTruthy();

    expect(mockedRemoveToken).not.toHaveBeenCalled();
  });
});

describe('useAuth', () => {
  it('throws when used outside an AuthProvider', () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => render(<Consumer />)).toThrow(
      'useAuth must be used within an AuthProvider',
    );

    jest.mocked(console.error).mockRestore();
  });
});
