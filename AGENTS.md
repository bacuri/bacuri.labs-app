# AGENTS.md

Guidance for AI agents working in this repository.

## Project Overview

Expo / React Native vaccine tracking app ("Vaccine Tracker"). Manages family
vaccination records, QR-code vaccine scanning, and vaccination campaigns with a
map. Uses a backend API via Axios.

## Tech Stack

- React Native 0.86 + Expo 57, TypeScript (strict)
- React Navigation (stack) with signed/sign-out stacks
- styled-components for styling
- SWR for data fetching
- i18next (pt-BR + en-US)
- React Hook Form + Zod (zodResolver) for forms
- Axios for HTTP (single shared instance)
- State managed via React Context

## Architecture

- Provider order in `App.tsx`: `GestureHandlerRootView` → `SWRConfig` (global
  `fetcher` = `httpClient.get(url).then(r => r.data)`) → `NavigationContainer`
  → `AuthProvider` → `Routes`. The splash screen stays up until fonts and
  `i18nReady` resolve.
- Dev builds use a fake backend: when `__DEV__` is true, `App.tsx` calls
  `setupAxiosMocks()` (`src/mocks/axiosMock.ts`), which attaches
  `axios-mock-adapter` to the shared `httpClient`. In development every API
  call is answered by these stubs, not by `apiUrl`; a new endpoint needs a
  handler there to work in dev. Logging in as `error@error.com` / `123456`
  returns a 401; logging in as `expired@expired.com` issues a token that the
  authenticated endpoints (wrapped in `authenticated()`) reject with 401, to
  exercise the expired-session flow.
- Auth flow: `src/routes/index.tsx` renders `SignOutStack` (Login, SignUp) or
  `SignInStack` (everything else) based on `useAuth().signed`, which is true
  when a token is present. While `useAuth().loading` is true (the stored token
  is still being read) `Routes` renders nothing and keeps the splash screen up;
  `Routes`, not `App.tsx`, hides the splash. `useAuth` throws outside
  `AuthProvider`.
- The token is persisted through `src/lib/tokenStorage.ts`: `expo-secure-store`
  on native (migrating a token left in AsyncStorage under `@BacuriLabs:token`
  by older versions), AsyncStorage on web. It is set as a Bearer header on
  `httpClient.defaults`; logout deletes that header.
- `AuthProvider` registers a response interceptor on `httpClient`: any 401
  except from `/oauth/token` logs the user out. There is no token refresh.
- Login is an OAuth password grant: `auth.service.login` POSTs to
  `/oauth/token` with Basic auth built from `clientId:secret` (see
  Environment).
- API responses are usually wrapped in `{ content: ... }`. Services unwrap
  them, except `getUser`, which returns the full response.

## Commands

- `pnpm start` — start Expo dev server
- `pnpm lint` — run ESLint (`eslint .`, flat config in `eslint.config.js`)
- `pnpm typecheck` — typecheck (`tsc --noEmit`; needs `environment.ts`)
- `pnpm test` / `pnpm test:watch` — run Jest (jest-expo preset)
- `pnpm test src/pages/Login/index.test.tsx` — run a single test file
- `pnpm test -t "<test name>"` — run tests matching a name
- `pnpm test --coverage` — coverage (scope set by `collectCoverageFrom` in
  `jest.config.js`)
- `pnpm ios` / `pnpm android` — run on device/simulator
- `pnpm web` — start web build

## Testing

- Jest + jest-expo preset, `@testing-library/react-native` for component/page
  tests. No test suite existed before; tests live next to source as
  `*.test.ts(x)`.
- Test infra lives in `jest/` (`setup.ts`, `svgMock.ts`, `environmentMock.ts`).
  `jest/setup.ts` mocks `react-i18next` (`t` returns the key) and
  `@react-native-async-storage/async-storage` uses its official Jest mock
  (wired via `moduleNameMapper`). It also mocks `@expo/vector-icons`,
  `react-native-gesture-handler`, `react-native-maps`, `expo-location`,
  `expo-splash-screen` and `expo-secure-store` (an in-memory store) globally.
- `environment.ts` is gitignored; tests resolve it via `moduleNameMapper`
  (`environment$` → `jest/environmentMock.ts`).
- Service/page tests should mock the service module (or `src/lib/httpClient`),
  not SWR, so SWR loading/error paths are exercised. Render SWR consumers with
  `renderWithSWR` from `src/testUtils.tsx` (fresh cache per test, no deduping
  or retries).
- Form pages use `react-hook-form` `Controller` + `zodResolver`; their tests
  render the page and drive the inputs with RNTL `fireEvent` (changeText/blur),
  asserting validation messages (i18n keys) and that submit calls the mocked
  service/context functions.
- Run `pnpm typecheck` and `pnpm lint` alongside `pnpm test`; test files must
  satisfy `strict` + `noUncheckedIndexedAccess`.

## Conventions

- TypeScript throughout. New files must be `.ts` (non-component) or `.tsx`
  (components/pages).
- Pages live in `src/pages/<Name>/index.tsx` + `styles.ts` (styled-components).
- Components live in `src/components/<Name>/index.tsx` + `styles.ts`.
- Shared types live in `src/@types/` (`models.ts`, `navigation.ts`,
  `declarations.d.ts`). Navigation params are typed via `RootStackParamList` in
  `src/@types/navigation.ts`; use `RouteProps`/`NavigationProp` helpers.
- Use `import type` for type-only imports (`verbatimModuleSyntax` is enabled).
- Navigation routes are defined in `src/routes`.
- API calls go through `src/services/<domain>/<name>.service.ts` (thin
  functions) using the shared `httpClient` from `src/lib/httpClient.ts`; use
  SWR hooks to consume them.
- All user-facing strings must use i18n keys via `useTranslation()` and live in
  `src/i18n/locales/{en-US,pt-BR}/translation.json`. Keep both locales in sync.
- Forms use React Hook Form + Zod, with validation messages from i18n keys.
- Authentication state lives in `src/contexts/auth.tsx`; the Axios instance
  keeps the Bearer token in its default headers.
- Imports follow the pattern: react, third-party libs, local modules, then assets.
- Named imports for pages/views (`function Login()`), default export at end.

## Environment

- Copy `environment.example.ts` to `environment.ts` and set `apiUrl`.
- `environment.ts` is gitignored.
- `getEnvVars()` returns `apiUrl`, `clientId` and `secret` (the latter two
  build the OAuth Basic auth header). It picks dev, staging or prod from
  `__DEV__` and the `expo-updates` channel.

## Git

- Commits follow conventional-ish style, e.g. `feat:`, `fix:`, `chore:`,
  `refactor:` with a short scope note. Recent history uses `(#<PR>)` suffixes.
- Branches are named `<type>/<kebab-description>` (e.g. `feat/vaccine-reminders`),
  using the commit types `feat`, `fix`, `chore`, `docs`, `refactor`, `test`,
  `ci`, `perf`, `build` or `revert`. The CI `Branch name` job fails PRs from
  other names (Dependabot/Renovate branches are exempt).

## Local Backlog

- `BACKLOG.local.md` is a gitignored personal backlog; don't commit it.

## CI

- `.github/workflows/ci.yml` runs on PRs and pushes to `main`: frozen
  `pnpm install` → copies `environment.example.ts` to `environment.ts` →
  `pnpm typecheck` → `pnpm lint` → `pnpm test --ci --coverage`.
- `css-to-react-native` is a direct dependency on purpose: styled-components
  declares it as an optional peer, so pnpm skips installing it unless the app
  lists it, and `styled-components/native` then fails to resolve.
