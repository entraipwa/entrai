// Fila de envio: fotos tiradas sem internet ficam no aparelho (IndexedDB) e
// sobem sozinhas quando a conexão volta. Cada item pertence a uma conta.
import type { PreparedPhoto } from '../types';
import { createHouse, createRoom, errorMessage, isNetworkError, type NewRoom } from './api';
import { supabase } from './supabase';

interface Base {
  id: string;
  userId: string;
  createdAt: number;
  /** Motivo de uma recusa definitiva. Fica parado até a pessoa decidir. */
  error?: string;
}
export interface PendingHouse extends Base {
  kind: 'house';
  title: string;
}
export interface PendingRoom extends Base {
  kind: 'room';
  room: NewRoom & { photo: PreparedPhoto };
}
export type Pending = PendingHouse | PendingRoom;

const STORE = 'fila';
export const QUEUE_EVENT = 'entraai:fila';

/** Telas que recarregam quando um item sobe. */
export const onSent = new Set<() => unknown>();

let opening: Promise<IDBDatabase> | null = null;
function open(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('entraai', 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' });
    request.onsuccess = () => {
      // Se o navegador fechar o banco, a próxima chamada abre de novo.
      request.result.onclose = () => (opening = null);
      resolve(request.result);
    };
    request.onerror = () => reject(request.error);
  }).catch((err) => {
    opening = null;
    throw err;
  });
  return opening;
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const request = action(tx.objectStore(STORE));
    // Só confirma quando está gravado de verdade.
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = tx.onerror = () => reject(tx.error ?? request.error);
  });
}

const changed = () => window.dispatchEvent(new Event(QUEUE_EVENT));

export async function listPending(userId: string): Promise<Pending[]> {
  const all = await run<Pending[]>('readonly', (s) => s.getAll());
  return all.filter((p) => p.userId === userId).sort((a, b) => a.createdAt - b.createdAt);
}

export async function enqueue(item: Pending) {
  try {
    await run('readwrite', (s) => s.put(item));
  } catch (err) {
    console.error('Fila de envio:', err);
    throw new Error('Sem conexão, e não há espaço no aparelho para guardar a foto.');
  }
  // Pede ao navegador para não apagar as fotos se faltar espaço.
  void navigator.storage?.persist?.().catch(() => false);
  changed();
}

export async function discard(id: string) {
  await run('readwrite', (s) => s.delete(id));
  changed();
}

export async function retry(item: Pending) {
  const { error: _error, ...rest } = item;
  await run('readwrite', (s) => s.put(rest));
  changed();
}

const send = (item: Pending) => (item.kind === 'house' ? createHouse(item.id, item.title) : createRoom(item.id, item.room, item.createdAt));

/** Envia o que estiver pendente, um por vez, em uma aba só. */
export async function syncQueue(userId: string) {
  if (!navigator.onLine) return;
  const work = async () => {
    const { data } = await supabase.auth.getSession();
    if (data.session?.user.id !== userId) return;
    const refresh = () => Promise.allSettled([...onSent].map(async (action) => action()));
    for (const item of await listPending(userId)) {
      if (item.error) continue;
      try {
        await send(item);
        // O cômodo só sai da fila depois que a tela já tem a versão do servidor,
        // para não sumir por um instante. O imóvel é o contrário: a tela lê a fila.
        if (item.kind === 'room') await refresh();
        await run('readwrite', (s) => s.delete(item.id));
        if (item.kind === 'house') await refresh();
      } catch (err) {
        if (isNetworkError(err)) break; // tenta de novo depois
        console.error('Envio recusado:', err);
        await run('readwrite', (s) => s.put({ ...item, error: errorMessage(err) }));
      }
      changed();
    }
  };
  if (navigator.locks) await navigator.locks.request('entraai-fila', { ifAvailable: true }, (lock) => (lock ? work() : undefined));
  else await work();
}
