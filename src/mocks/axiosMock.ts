import MockAdapter from 'axios-mock-adapter';
import type { AxiosRequestConfig } from 'axios';
import api from '../lib/httpClient';

const VALID_TOKEN = 'mocked-jwt-token';
const EXPIRED_TOKEN = 'mocked-expired-jwt-token';

type MockResponse = [number, unknown?];

// Simulates the backend rejecting an expired token: logging in as
// expired@expired.com issues a token that every authenticated endpoint
// answers with 401, which should send the app back to the login screen.
function authenticated(handler: (config: AxiosRequestConfig) => MockResponse) {
  return (config: AxiosRequestConfig): MockResponse => {
    const authorization = config.headers?.Authorization;
    if (authorization === `Bearer ${EXPIRED_TOKEN}`) {
      return [401, { error: 'Token expired' }];
    }
    return handler(config);
  };
}

export function setupAxiosMocks() {
  const mock = new MockAdapter(api, { delayResponse: 500 });

  mock.onPost('/oauth/token').reply((config) => {
    // Axios serializes the body before the adapter sees it.
    const { username, password } =
      typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
    if (username === 'error@error.com' && password === '123456') {
      return [401, { error: 'Invalid credentials' }];
    }
    if (username === 'expired@expired.com') {
      return [200, { access_token: EXPIRED_TOKEN }];
    }
    return [200, { access_token: VALID_TOKEN }];
  });

  mock.onPost('/register').reply((user) => {
    return [200, user.data];
  });

  mock.onGet('/user').reply(
    authenticated(() => [
      200,
      {
        content: {
          dependentProfiles: [
            {
              id: 1,
              firstName: 'John',
              lastName: 'Doe',
            },
          ],
        },
      },
    ]),
  );

  mock.onGet(/vaccine\/timeline\?profileId=.*/).reply(
    authenticated(() => [
      200,
      {
        content: [
          {
            vaccine: {
              name: 'teste',
              preventedDiseases: 'malaria',
              initialRange: 0,
              finalRange: 0,
              observation: '',
              dosage: 'DOSAGE_UNIQUE',
              range: 1,
              requirement: true,
              nextVaccine: null,
            },
            applied: true,
          },
        ],
      },
    ]),
  );

  mock.onGet(/campaign\/my-campaigns\?profileId=.*/).reply(
    authenticated(() => [
      200,
      {
        content: [
          {
            id: 1,
            title: 'Campaign 1',
            description: 'Campaign 1 description',
            image: null,
            places: [
              {
                name: 'Teste',
                applied: 2,
                amount: 6,
                latitude: 12,
                longitude: 12,
              },
            ],
          },
        ],
      },
    ]),
  );

  mock
    .onPost('/dependent-profile')
    .reply(authenticated((dependent) => [200, dependent.data]));
}
