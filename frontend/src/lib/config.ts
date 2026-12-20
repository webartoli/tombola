const defaultWsUrl =
  typeof window !== 'undefined'
    ? `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}`
    : '';

export const API_URL = ((import.meta.env.VITE_API_URL as string) || '').replace(/\/+$/, '');
export const WS_URL = ((import.meta.env.VITE_WS_URL as string) || defaultWsUrl).replace(/\/+$/, '');

export function getOrCreateClientId(): string {
  const key = 'tombola_client_id';
  let id = localStorage.getItem(key);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(key, id);
  }
  return id;
}
