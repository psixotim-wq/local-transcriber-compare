import type { TranscriptionResult } from './transcription';

export const models = [
  { id: 'Xenova/whisper-small', label: 'Whisper small' },
  { id: 'Xenova/whisper-tiny', label: 'Whisper tiny (лёгкая)' },
  { id: 'gigaam-v3-ctc', label: 'GigaAM v3 CTC (int8)' },
] as const;
export type ModelId = typeof models[number]['id'];
export type Comparison = { results: Partial<Record<ModelId, TranscriptionResult>>; selected?: ModelId };

// A separate database prevents even same-origin previews from modifying production data.
const open = () => new Promise<IDBDatabase>((resolve, reject) => {
  const request = indexedDB.open('local-transcriber-comparison-only', 1);
  request.onupgradeneeded = () => request.result.createObjectStore('comparisons');
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});
async function access<T>(mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('comparisons', mode);
    const req = operation(tx.objectStore('comparisons'));
    tx.oncomplete = () => { db.close(); resolve(req.result); };
    tx.onabort = tx.onerror = () => { db.close(); reject(tx.error ?? new Error('Ошибка сохранения сравнения')); };
  });
}
export const loadComparison = (id: string) => access<Comparison | undefined>('readonly', s => s.get(id));
export const saveComparison = (id: string, value: Comparison) => access<IDBValidKey>('readwrite', s => s.put(value, id));
export const deleteComparison = (id: string) => access<undefined>('readwrite', s => s.delete(id));
