const SOUND_KEY = 'tombola_sound_v1';

export function getSoundEnabled(): boolean {
  try {
    const saved = localStorage.getItem(SOUND_KEY);
    return saved === null ? true : saved === 'true';
  } catch {
    return true;
  }
}

export function setSoundEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(SOUND_KEY, String(enabled));
  } catch {
    // Audio remains an optional enhancement.
  }
}

function playNotes(notes: number[], duration: number, delay = 0): void {
  if (!getSoundEnabled()) return;
  try {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    const context = new AudioContextClass();
    notes.forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const start = context.currentTime + delay + index * duration * 0.72;
      oscillator.frequency.value = frequency;
      oscillator.type = 'sine';
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.12, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + duration + 0.02);
    });
    window.setTimeout(() => void context.close(), (notes.length * duration * 720) + 300);
  } catch {
    // Audio may be blocked until the browser receives a user gesture.
  }
}

export function playDrawSound(): void {
  playNotes([220, 330], 0.09);
}

export function playCelebrationSound(): void {
  playNotes([392, 494, 587, 784], 0.18);
}
