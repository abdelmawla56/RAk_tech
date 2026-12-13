export type AppMode = 'mock' | 'real';

export interface AppModeEnv {
  APP_MODE?: string;
  VITE_APP_MODE?: string;
  NODE_ENV?: string;
  VERCEL_ENV?: string;
  VITE_VERCEL_ENV?: string;
  /** True in Vite production builds when not explicitly running local preview */
  IS_PRODUCTION_DEPLOYMENT?: boolean;
}

/**
 * Determines whether the current runtime is a production deployment.
 * Mock mode is strictly forbidden in production deployments.
 */
export function isProductionDeployment(env: AppModeEnv): boolean {
  if (env.IS_PRODUCTION_DEPLOYMENT === true) return true;
  if (env.VERCEL_ENV === 'production' || env.VITE_VERCEL_ENV === 'production') return true;
  if (env.NODE_ENV === 'production') return true;
  return false;
}

/**
 * Resolves APP_MODE ('mock' | 'real').
 * Throws immediately if 'mock' is requested in a production deployment.
 */
export function resolveAppMode(env: AppModeEnv): AppMode {
  const raw = (env.APP_MODE ?? env.VITE_APP_MODE ?? 'real').trim().toLowerCase();
  const prod = isProductionDeployment(env);

  if (raw !== 'mock' && raw !== 'real') {
    throw new Error(`Invalid APP_MODE "${raw}". Expected "mock" or "real".`);
  }

  if (raw === 'mock' && prod) {
    throw new Error(
      'SECURITY_VIOLATION: APP_MODE=mock cannot be enabled in a production deployment. Set APP_MODE=real.',
    );
  }

  return raw;
}
