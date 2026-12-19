export const API_URL = (import.meta.env.VITE_API_URL as string) || 'http://localhost:8787';
export const WS_URL = (import.meta.env.VITE_WS_URL as string) || 'ws://localhost:8787';

export function getOrCreateClientId(): string {
  const key = 'tombola_client_id';
  let id = localStorage.getItem(key);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(key, id);
  }
  return id;
}

export function isDesktopOrTv(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerWidth >= 1024;
}
