import type { StoredMedia } from '../media/library';
import type { Project } from './model';

/** Projects and their media, kept in this browser only. */
const open = new Promise<IDBDatabase>((resolve, reject) => {
  const request = indexedDB.open('poster', 1);
  request.onupgradeneeded = () => {
    request.result.createObjectStore('projects', { keyPath: 'id' });
    request.result.createObjectStore('media', { keyPath: 'id' });
  };
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});
open.catch(() => {}); // Reported by whichever call needs it.

type Store = 'projects' | 'media';

async function run<T>(store: Store, mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const transaction = (await open).transaction(store, mode);
  const request = work(transaction.objectStore(store));
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = transaction.onerror = () => reject(transaction.error ?? request.error);
  });
}

/** Older carousels may still name a song, from when POSTer had music. It is left out here and gone after the next change. */
export const loadProjects = async (): Promise<Project[]> =>
  (await run<(Project & { music?: unknown })[]>('projects', 'readonly', (s) => s.getAll())).map(({ music: _song, ...project }) => project);
export const saveProject = (project: Project) => run('projects', 'readwrite', (s) => s.put(project));
export const deleteProject = (id: string) => run('projects', 'readwrite', (s) => s.delete(id));
export const loadMedia = (): Promise<StoredMedia[]> => run('media', 'readonly', (s) => s.getAll());
export const saveMedia = (media: StoredMedia) => run('media', 'readwrite', (s) => s.put(media));
export const deleteMedia = (id: string) => run('media', 'readwrite', (s) => s.delete(id));
