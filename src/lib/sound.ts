let music: HTMLAudioElement | null = null;
const KEY = 'sound';
const listeners = new Set<() => void>();

export const subscribeSound = (cb: () => void) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};

export function isSoundOn(): boolean {
  try {
    return localStorage.getItem(KEY) === 'on'; // off by default
  } catch {
    return false;
  }
}

export function setSoundOn(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {}
  if (on) startMusic();
  else music?.pause();
  listeners.forEach((l) => l());
}

export function startMusic() {
  if (typeof window === 'undefined' || !isSoundOn()) return;
  if (!music) {
    music = new Audio('/audio/newsroom-loop.mp3');
    music.loop = true;
    music.volume = 0.25;
  }
  music.play().catch(() => {});
}

export function playSfx(name: 'correct' | 'wrong' | 'stamp') {
  if (!isSoundOn()) return;
  const a = new Audio(`/audio/${name}.mp3`);
  a.volume = 0.6;
  a.play().catch(() => {});
}
