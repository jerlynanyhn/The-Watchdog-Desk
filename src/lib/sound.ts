// Background music + sound effects, toggled separately from the pause menu.
// The choice is remembered per browser.
let music: HTMLAudioElement | null = null;
const MUSIC_KEY = 'music';
const SFX_KEY = 'sfx';
const listeners = new Set<() => void>();

export const subscribeSound = (cb: () => void) => {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
};

// Sound effects default to ON. Music defaults to OFF so it never plays over a
// presenter or a classmate by surprise. Turn it on from the pause menu.
function read(key: string): boolean {
  try {
    const v = localStorage.getItem(key);
    return key === MUSIC_KEY ? v === 'on' : v !== 'off';
  } catch {
    return key !== MUSIC_KEY;
  }
}

function write(key: string, on: boolean) {
  try {
    localStorage.setItem(key, on ? 'on' : 'off');
  } catch {}
}

export const isMusicOn = () => read(MUSIC_KEY);
export const isSfxOn = () => read(SFX_KEY);

export function setMusicOn(on: boolean) {
  write(MUSIC_KEY, on);
  if (on) startMusic();
  else music?.pause();
  listeners.forEach((l) => l());
}

export function setSfxOn(on: boolean) {
  write(SFX_KEY, on);
  listeners.forEach((l) => l());
}

export function startMusic() {
  if (typeof window === 'undefined' || !isMusicOn()) return;
  if (!music) {
    music = new Audio('/audio/newsroom-loop.mp3');
    music.loop = true;
    music.volume = 0.22;
  }
  music.play().catch(() => {});
}

export function stopMusic() {
  music?.pause();
}

export function playSfx(name: 'correct' | 'wrong' | 'stamp') {
  if (typeof window === 'undefined' || !isSfxOn()) return;
  const a = new Audio(`/audio/${name}.mp3`);
  a.volume = 0.6;
  a.play().catch(() => {});
}
