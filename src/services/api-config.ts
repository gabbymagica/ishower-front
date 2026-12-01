export const LOCAL_API_BASE_URL = 'http://localhost:3000/api/v1';
export const PRODUCTION_API_BASE_URL = 'https://ishower-back.onrender.com/api/v1';

const LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

function normalizeBaseUrl(rawUrl: string): string {
  return rawUrl.trim().replace(/\/+$/, '');
}

/** Resolves the API base URL across Vite overrides, deployed hosts, local dev, and Node tests. */
export function resolveApiBaseUrl(): string {
  const configuredUrl = import.meta.env && import.meta.env.VITE_API_BASE_URL;
  if (typeof configuredUrl === 'string' && configuredUrl.trim() !== '') {
    return normalizeBaseUrl(configuredUrl);
  }

  if (typeof window !== 'undefined' && !LOCAL_HOSTNAMES.has(window.location.hostname)) {
    return PRODUCTION_API_BASE_URL;
  }

  return LOCAL_API_BASE_URL;
}

export const API_BASE_URL = resolveApiBaseUrl();
