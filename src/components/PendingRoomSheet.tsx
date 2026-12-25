import { useState } from 'react';
import { discard, retry, syncQueue, type PendingRoom } from '../lib/queue';
import { ConfirmButton } from './ConfirmButton';
import { ErrorText } from './Feedback';
import { Sheet } from './Sheet';

/** Cômodo guardado no aparelho, esperando para subir. */
export function PendingRoomSheet({ item, onClose }: { item: PendingRoom; onClose: () => void }) {
  const [busy, setBusy] = useState(false);

  async function sendNow() {
    setBusy(true);
    await retry(item);
    await syncQueue(item.userId).catch(() => {});
    setBusy(false);
  }

  return (
    <Sheet title={item.room.name} onClose={onClose} busy={busy}>
      <div className="space-y-4">
        <p>A foto está guardada neste aparelho e sobe sozinha quando houver internet. Portas e informações podem ser incluídas depois do envio.</p>
        {item.error && <ErrorText>O envio foi recusado: {item.error}</ErrorText>}
        <button type="button" className="btn-luz w-full" onClick={sendNow} disabled={busy}>{busy ? 'Enviando…' : 'Tentar enviar agora'}</button>
        <ConfirmButton label="Descartar foto" question="A foto ainda não foi enviada e será perdida." confirmLabel="Descartar" disabled={busy} onConfirm={() => void discard(item.id).then(onClose)} />
      </div>
    </Sheet>
  );
}
