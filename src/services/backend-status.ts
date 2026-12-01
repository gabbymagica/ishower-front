import { useEffect, useState } from 'react';
import { API_BASE_URL } from './api-config.ts';

export type BackendAvailability = 'checking' | 'waking' | 'online' | 'offline';

export interface BackendStatusSnapshot {
  status: BackendAvailability;
  elapsedSeconds: number;
  message: string | null;
}

const DEFAULT_SNAPSHOT: BackendStatusSnapshot = {
  status: 'checking',
  elapsedSeconds: 0,
  message: null,
};

let snapshot: BackendStatusSnapshot = { ...DEFAULT_SNAPSHOT };
const listeners = new Set<(next: BackendStatusSnapshot) => void>();
let inFlightHealthCheck: Promise<boolean> | null = null;
let pendingRequestCount = 0;

function emit(next: BackendStatusSnapshot) {
  snapshot = next;
  for (const listener of listeners) {
    listener(snapshot);
  }
}

export function getBackendStatus(): BackendStatusSnapshot {
  return snapshot;
}

export function subscribeBackendStatus(listener: (next: BackendStatusSnapshot) => void): () => void {
  listeners.add(listener);
  listener(snapshot);
  return () => {
    listeners.delete(listener);
  };
}

export function useBackendStatus(): BackendStatusSnapshot {
  const [state, setState] = useState<BackendStatusSnapshot>(() => getBackendStatus());
  useEffect(() => subscribeBackendStatus(setState), []);
  return state;
}

/**
 * Executes fetch with cold-start detection for sleeping servers (e.g. Render free tier).
 * Transitions UI status to `waking` after `slowAfterMs` and enforces a generous `timeoutMs`.
 */
export async function trackedFetch(
  input: RequestInfo | URL,
  init: RequestInit = {},
  options?: { slowAfterMs?: number; timeoutMs?: number },
): Promise<Response> {
  const slowAfterMs = options?.slowAfterMs ?? 2500;
  const timeoutMs = options?.timeoutMs ?? 55000;

  pendingRequestCount++;
  const startedAt = Date.now();
  const controller = !init.signal && typeof AbortController !== 'undefined' ? new AbortController() : null;
  let slowTimer: ReturnType<typeof setTimeout> | undefined;
  let tickTimer: ReturnType<typeof setInterval> | undefined;
  let abortTimer: ReturnType<typeof setTimeout> | undefined;
  let timedOut = false;

  const markWaking = () => {
    const elapsedSeconds = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
    emit({
      status: 'waking',
      elapsedSeconds,
      message:
        'O back-end está inativo ou iniciando no momento. Aguarde alguns segundos enquanto reconectamos automaticamente.',
    });
  };

  if (slowAfterMs > 0) {
    slowTimer = setTimeout(() => {
      markWaking();
      tickTimer = setInterval(markWaking, 1000);
    }, slowAfterMs);
  }

  if (controller && timeoutMs > 0) {
    abortTimer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
  }

  try {
    const response = await fetch(
      input,
      controller ? { ...init, signal: controller.signal } : init,
    );
    emit({ status: 'online', elapsedSeconds: 0, message: null });
    return response;
  } catch (err) {
    if (pendingRequestCount <= 1 || timedOut) {
      emit({
        status: 'offline',
        elapsedSeconds: Math.round((Date.now() - startedAt) / 1000),
        message: timedOut
          ? 'O back-end demorou mais que o esperado para responder após hibernação. Tente novamente em instantes.'
          : 'Não foi possível alcançar o back-end no momento. Caso ele esteja iniciando, aguarde um pouco e tente reconectar.',
      });
    }
    throw err;
  } finally {
    pendingRequestCount = Math.max(0, pendingRequestCount - 1);
    if (slowTimer !== undefined) clearTimeout(slowTimer);
    if (tickTimer !== undefined) clearInterval(tickTimer);
    if (abortTimer !== undefined) clearTimeout(abortTimer);
  }
}

/** Pings `/health` to wake a sleeping backend and update global availability banners. */
export async function checkBackendHealth(force = false): Promise<boolean> {
  if (!force && inFlightHealthCheck) {
    return inFlightHealthCheck;
  }

  emit({
    status: snapshot.status === 'online' ? 'online' : 'checking',
    elapsedSeconds: 0,
    message: snapshot.message,
  });

  let promise: Promise<boolean> | null = null;
  promise = (async () => {
    try {
      const response = await trackedFetch(
        `${API_BASE_URL}/health`,
        { method: 'GET', headers: { Accept: 'application/json' } },
        { slowAfterMs: 2000, timeoutMs: 55000 },
      );
      return response.ok;
    } catch {
      return false;
    } finally {
      if (promise && inFlightHealthCheck === promise) {
        inFlightHealthCheck = null;
      }
    }
  })();

  inFlightHealthCheck = promise;
  return promise;
}
