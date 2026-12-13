import {
  resolveAppMode,
  type AuthProvider,
  type DataRepository,
  type FileStore,
  type VideoProvider,
} from '@raktech/shared';
import { createMockProviders, type MockAuthProvider } from './mock/mockProviders.js';
import { createRealProviders } from './real/supabaseProviders.js';

export interface ProviderBundle {
  mode: 'mock' | 'real';
  auth: AuthProvider;
  repo: DataRepository;
  files: FileStore;
  video: VideoProvider;
  mockAuth?: MockAuthProvider;
}

let cachedBundle: ProviderBundle | null = null;

export function getProviders(env: NodeJS.ProcessEnv = process.env): ProviderBundle {
  if (cachedBundle) return cachedBundle;

  const mode = resolveAppMode({
    APP_MODE: env.APP_MODE,
    NODE_ENV: env.NODE_ENV,
    VERCEL_ENV: env.VERCEL_ENV,
  });

  if (mode === 'mock') {
    const secret = env.VIDEO_URL_SIGNING_SECRET || 'raktech-local-dev-signing-secret-32-chars';
    const mock = createMockProviders(secret);
    cachedBundle = {
      mode: 'mock',
      auth: mock.auth,
      repo: mock.repo,
      files: mock.files,
      video: mock.video,
      mockAuth: mock.auth,
    };
    return cachedBundle;
  }

  const real = createRealProviders();
  cachedBundle = {
    mode: 'real',
    auth: real.auth,
    repo: real.repo,
    files: real.files,
    video: real.video,
  };
  return cachedBundle;
}

export function resetProvidersForTest() {
  cachedBundle = null;
}
