const HAPTICS_KEY = 'tombola_haptics_v1';

export function getHapticsEnabled(): boolean {
  try {
    const saved = localStorage.getItem(HAPTICS_KEY);
    return saved === null ? true : saved === 'true';
  } catch {
    return true;
  }
}

export function setHapticsEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(HAPTICS_KEY, String(enabled));
  } catch {
    // Vibrations remain an optional enhancement.
  }
}

export function vibrate(pattern: number | number[]): void {
  if (!getHapticsEnabled()) return;
  try {
    if ('vibrate' in navigator) {
      navigator.vibrate(pattern);
    }
  } catch {
    // Unsupported or denied haptics must not affect gameplay.
  }
}
