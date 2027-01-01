import { useSyncExternalStore } from 'react';
import type { Music } from '../core/model';

/**
 * Songs come from Audius, an open music service that lets other apps search and stream its tracks.
 * Nothing is stored: a carousel only remembers which song it uses and where the snippet starts.
 */
const API = 'https://api.audius.co/v1/tracks';
const LONGEST = 15 * 60;

interface AudiusTrack {
  id: string; title: string; duration: number; permalink: string;
  user: { name: string };
  artwork: { '150x150'?: string } | null;
  is_streamable?: boolean; is_stream_gated?: boolean; is_delete?: boolean; is_available?: boolean;
}

export type Song = Pick<Music, 'title' | 'artist' | 'artwork' | 'link' | 'trackId' | 'duration'>;

export async function searchSongs(words: string, signal: AbortSignal): Promise<Song[]> {
  const response = await fetch(`${API}/search?query=${encodeURIComponent(words)}&limit=40`, { signal });
  if (!response.ok) throw new Error(`The song search answered with ${response.status}.`);
  const { data } = await response.json() as { data?: AudiusTrack[] };
  return (data ?? [])
    .filter((t) => t.is_streamable !== false && !t.is_stream_gated && !t.is_delete && t.is_available !== false && t.duration >= 5 && t.duration <= LONGEST)
    .slice(0, 25)
    .map((t) => ({
      title: t.title, artist: t.user.name, artwork: t.artwork?.['150x150'] ?? '', link: `https://audius.co${t.permalink}`, trackId: t.id, duration: t.duration,
    }));
}

const streamOf = (trackId: string) => `${API}/${encodeURIComponent(trackId)}/stream`;

/** How loud the song is at 160 points along its length, from 0 to 1, and how long it is. */
export async function measureSong(file: File): Promise<{ duration: number; peaks: number[] }> {
  // A low sample rate is plenty for a small picture and keeps long songs out of memory.
  const sound = await new OfflineAudioContext(1, 1, 8000).decodeAudioData(await file.arrayBuffer());
  const samples = sound.getChannelData(0);
  const step = Math.max(1, Math.floor(samples.length / 160));
  const peaks = Array.from({ length: 160 }, (_, i) => {
    let peak = 0;
    for (let j = i * step; j < Math.min(samples.length, (i + 1) * step); j++) peak = Math.max(peak, Math.abs(samples[j]!));
    return peak;
  });
  const loudest = Math.max(...peaks, 0.01);
  return { duration: sound.duration, peaks: peaks.map((p) => Math.round(p / loudest * 100) / 100) };
}

/* One player for the whole app. iOS only lets a player make sound if a tap started it, so it is kept and reused. */

export interface PlayerState {
  muted: boolean;
  /** iOS is waiting for a tap before it allows sound. */
  blocked: boolean;
  failed: boolean;
}

const player = new Audio();
player.preload = 'auto';
let state: PlayerState = { muted: false, blocked: false, failed: false };
let snippet: { url: string; start: number; length: number } | null = null;
/**
 * The song the player has loaded. Safari on iPhone never finishes a jump it was asked for before sound was allowed,
 * so a song is only loaded when it is about to play, and again after Safari blocked it.
 */
let loaded = '';
/** Reasons to be quiet for now, such as an open export. */
const holds = new Set<string>();
const listeners = new Set<() => void>();
let watch = 0;

function set(patch: Partial<PlayerState>): void {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}

export const usePlayer = (): PlayerState => useSyncExternalStore(
  (listener) => { listeners.add(listener); return () => listeners.delete(listener); },
  () => state,
);

function update(): void {
  clearInterval(watch);
  if (!snippet || state.muted || holds.size > 0 || document.hidden) { player.pause(); return; }
  watch = window.setInterval(() => {
    if (snippet && player.currentTime >= snippet.start + snippet.length) player.currentTime = snippet.start;
  }, 80);
  if (loaded !== snippet.url) {
    loaded = snippet.url;
    player.src = snippet.url;
    player.currentTime = snippet.start;
  }
  player.play().then(() => set({ blocked: false, failed: false }), (error: unknown) => {
    if (error instanceof DOMException && error.name === 'AbortError') return;
    loaded = '';
    if (error instanceof DOMException && error.name === 'NotAllowedError') set({ blocked: true });
    else set({ failed: true });
  });
}

player.addEventListener('ended', () => { if (snippet) { player.currentTime = snippet.start; update(); } });
player.addEventListener('error', () => { if (snippet) set({ failed: true }); });
document.addEventListener('visibilitychange', update);

/** Plays the snippet from its beginning. Call it inside a tap when you can. */
export function playMusic(music: Music | undefined, fileUrl?: string): void {
  const url = music && (music.trackId ? streamOf(music.trackId) : fileUrl);
  if (!music || !url) {
    snippet = null;
    update();
    return;
  }
  if (snippet?.url !== url) {
    player.pause();
    set({ failed: false });
  }
  snippet = { url, start: music.start, length: music.length };
  if (loaded === url) player.currentTime = music.start;
  update();
}

export function restartMusic(): void {
  if (snippet && loaded === snippet.url) player.currentTime = snippet.start;
  update();
}

export function toggleMusic(): void {
  // After iOS blocked the sound, the button looks muted, so the next tap should start it.
  if (state.blocked) set({ blocked: false, muted: false });
  else set({ muted: !state.muted });
  update();
}

export function holdMusic(reason: string, on: boolean): void {
  if (on) holds.add(reason);
  else holds.delete(reason);
  update();
}
