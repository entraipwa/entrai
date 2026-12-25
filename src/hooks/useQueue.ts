import { useEffect, useState } from 'react';
import { listPending, onSent, QUEUE_EVENT, syncQueue, type Pending } from '../lib/queue';

/** Itens que ainda não subiram, atualizados sozinhos. */
export function usePending(userId: string | null): Pending[] {
  const [items, setItems] = useState<Pending[]>([]);
  useEffect(() => {
    if (!userId) return setItems([]);
    let cancelled = false;
    const load = () => void listPending(userId).then((list) => !cancelled && setItems(list)).catch(() => {});
    load();
    window.addEventListener(QUEUE_EVENT, load);
    return () => {
      cancelled = true;
      window.removeEventListener(QUEUE_EVENT, load);
    };
  }, [userId]);
  return items;
}

/** Tenta enviar ao abrir, ao voltar a internet, ao voltar para o app e a cada minuto. */
export function useQueueSync(userId: string | null) {
  useEffect(() => {
    if (!userId) return;
    const sync = () => void syncQueue(userId).catch((err) => console.error('Fila de envio:', err));
    const onVisible = () => document.visibilityState === 'visible' && sync();
    sync();
    const timer = setInterval(sync, 60_000);
    window.addEventListener('online', sync);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      window.removeEventListener('online', sync);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [userId]);
}

/** Chama `action` quando algo da fila termina de subir. */
export function useOnSent(action: () => unknown) {
  useEffect(() => {
    onSent.add(action);
    return () => void onSent.delete(action);
  }, [action]);
}
