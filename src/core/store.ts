import { useSyncExternalStore } from 'react';
import { importFile, importSong, withUrls, type Media } from '../media/library';
import { measureSong } from '../media/music';
import * as db from './db';
import { MAX_SNIPPET, mediaIdsIn, newProject, type FormatId, type Music, type Project } from './model';

const MAX_UNDO = 100;

export interface State {
  ready: boolean;
  projects: Project[];
  project: Project | null;
  canUndo: boolean;
  canRedo: boolean;
  saving: 'saved' | 'saving' | 'failed';
  /** Files being added right now. */
  adding: { done: number; total: number } | null;
  notice: string | null;
}

let state: State = {
  ready: false, projects: [], project: null, canUndo: false, canRedo: false, saving: 'saved', adding: null, notice: null,
};
const listeners = new Set<() => void>();
export const library = new Map<string, Media>();
let past: Project[] = [];
let future: Project[] = [];
/** The project as it was when the current drag or slider movement began. */
let gestureStart: Project | null = null;
let saveTimer = 0;

function set(patch: Partial<State>): void {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}

export const getState = (): State => state;
export const useStore = (): State => useSyncExternalStore(
  (listener) => { listeners.add(listener); return () => listeners.delete(listener); },
  getState,
);

export const notify = (notice: string | null): void => set({ notice });

async function saveNow(): Promise<void> {
  clearTimeout(saveTimer);
  saveTimer = 0;
  const { project } = state;
  if (!project) return;
  try {
    await db.saveProject(project);
    if (!saveTimer) set({ saving: 'saved' });
  } catch {
    set({ saving: 'failed', notice: 'Your changes couldn’t be saved. Free up some storage, and keep this page open until you’ve exported.' });
  }
}

function put(project: Project): void {
  const next = { ...project, updatedAt: Date.now() };
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => void saveNow(), 400);
  set({
    project: next, projects: state.projects.map((p) => (p.id === next.id ? next : p)),
    canUndo: past.length > 0 || gestureStart !== null, canRedo: future.length > 0, saving: 'saving',
  });
}

/** Makes one undoable change. */
export function edit(change: (project: Project) => Project): void {
  // iOS doesn't always report the end of a slider or colour change, so close it here.
  endSlide();
  const before = state.project;
  if (!before) return;
  const after = change(before);
  if (after === before) return;
  past = [...past.slice(1 - MAX_UNDO), before];
  future = [];
  put(after);
}

/** Changes that follow each other quickly, such as a drag, count as one undo step. */
export function slide(change: (project: Project) => Project): void {
  if (!state.project) return;
  gestureStart ??= state.project;
  put(change(state.project));
}

export function endSlide(): void {
  if (!gestureStart) return;
  past = [...past.slice(1 - MAX_UNDO), gestureStart];
  future = [];
  gestureStart = null;
  set({ canUndo: true, canRedo: false });
}

export function undo(): void {
  endSlide();
  const before = past.at(-1);
  if (!before || !state.project) return;
  past = past.slice(0, -1);
  future = [...future, state.project];
  put(before);
}

export function redo(): void {
  endSlide();
  const after = future.at(-1);
  if (!after || !state.project) return;
  future = future.slice(0, -1);
  past = [...past, state.project];
  put(after);
}

export async function start(): Promise<void> {
  try {
    const [projects, media] = await Promise.all([db.loadProjects(), db.loadMedia()]);
    const used = new Set(projects.flatMap(mediaIdsIn));
    for (const item of media) {
      if (used.has(item.id)) library.set(item.id, withUrls(item));
      else void db.deleteMedia(item.id).catch(() => {});
    }
    set({ ready: true, projects: projects.sort((a, b) => b.updatedAt - a.updatedAt) });
  } catch {
    set({ ready: true, notice: 'Saved carousels couldn’t be opened. If you’re in a private window, open POSTer in a normal one.' });
  }
  // iOS may unload the page while Instagram is open, so save before it goes to the background.
  document.addEventListener('visibilitychange', () => { if (document.hidden && saveTimer) void saveNow(); });
}

function show(project: Project | null): void {
  past = [];
  future = [];
  gestureStart = null;
  set({ project, canUndo: false, canRedo: false, saving: 'saved' });
}

export function createProject(format: FormatId): void {
  const project = newProject(format);
  set({ projects: [project, ...state.projects] });
  show(project);
  void saveNow();
  void navigator.storage?.persist?.().catch(() => {});
}

export const openProject = (id: string): void => show(state.projects.find((p) => p.id === id) ?? null);

export function closeProject(): void {
  if (saveTimer) void saveNow();
  set({ projects: [...state.projects].sort((a, b) => b.updatedAt - a.updatedAt) });
  show(null);
}

/** An empty name keeps the old one. */
export function renameProject(id: string, text: string): void {
  const name = text.trim().slice(0, 60);
  const old = state.projects.find((p) => p.id === id);
  if (!old || !name || name === old.name) return;
  if (state.project?.id === id) { edit((p) => ({ ...p, name })); return; }
  const next = { ...old, name };
  set({ projects: state.projects.map((p) => (p.id === id ? next : p)) });
  db.saveProject(next).catch(() => notify('The new name couldn’t be saved. Free up some storage and try again.'));
}

/** Keeps a song from your own files and returns it as the music for a carousel. */
export async function addSong(file: File): Promise<Music | null> {
  try {
    const { duration, peaks } = await measureSong(file);
    const stored = importSong(file, duration);
    library.set(stored.id, withUrls(stored));
    await db.saveMedia(stored).catch(() => notify('There isn’t enough storage to keep this song. It plays until you close the page.'));
    return {
      title: file.name.replace(/\.[^.]+$/, ''), artist: 'Your file', artwork: '', link: '', mediaId: stored.id, peaks, duration, start: 0, length: Math.min(MAX_SNIPPET, duration),
    };
  } catch {
    notify('That song couldn’t be opened. Try an MP3, M4A or WAV file.');
    return null;
  }
}

export async function removeProject(id: string): Promise<void> {
  const projects = state.projects.filter((p) => p.id !== id);
  set({ projects });
  await db.deleteProject(id).catch(() => {});
  const used = new Set(projects.flatMap(mediaIdsIn));
  for (const [mediaId, media] of library) {
    if (used.has(mediaId)) continue;
    [media.previewUrl, media.thumbUrl, media.videoUrl].filter(Boolean).forEach((url) => URL.revokeObjectURL(url));
    library.delete(mediaId);
    await db.deleteMedia(mediaId).catch(() => {});
  }
}

/** Reads files one at a time, to keep memory low, and returns the ids of those that worked, in order. */
export async function importFiles(files: File[]): Promise<string[]> {
  const ids: string[] = [];
  let failed = 0;
  let unsaved = false;
  for (const [i, file] of files.entries()) {
    set({ adding: { done: i, total: files.length } });
    try {
      const stored = await importFile(file);
      library.set(stored.id, withUrls(stored));
      ids.push(stored.id);
      await db.saveMedia(stored).catch(() => { unsaved = true; });
    } catch (error) {
      console.warn('Could not open a file', error);
      failed++;
    }
  }
  const notices = [
    failed === 1 && files.length === 1 && 'That file couldn’t be opened. Try saving it to Photos again, or use a JPEG or MP4.',
    failed > 0 && files.length > 1 && `${failed} of ${files.length} files couldn’t be opened. Try saving them to Photos again, or use JPEG or MP4.`,
    unsaved && 'There isn’t enough storage to keep these files. Export before you close this page.',
  ].filter(Boolean);
  set({ adding: null, ...(notices.length > 0 && { notice: notices.join(' ') }) });
  return ids;
}
