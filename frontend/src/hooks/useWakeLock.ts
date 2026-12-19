import { useEffect, useState } from 'react';

export function useWakeLock(enabled: boolean) {
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (!enabled || !('wakeLock' in navigator)) return;

    let wakeLock: any = null;
    let cancelled = false;

    async function requestLock() {
      try {
        wakeLock = await (navigator as any).wakeLock.request('screen');
        if (!cancelled) setActive(true);
        wakeLock.addEventListener('release', () => {
          if (!cancelled) setActive(false);
        });
      } catch {
        if (!cancelled) setActive(false);
      }
    }

    requestLock();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        requestLock();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibility);
      if (wakeLock) wakeLock.release().catch(() => {});
    };
  }, [enabled]);

  return active;
}
