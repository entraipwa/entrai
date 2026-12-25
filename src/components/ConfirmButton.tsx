import { Trash2 } from 'lucide-react';
import { useState } from 'react';

/** Botão de apagar em dois toques, sem a janela de confirmação do navegador. */
export function ConfirmButton({ label, question, confirmLabel = 'Apagar', onConfirm, disabled }: { label: string; question: string; confirmLabel?: string; onConfirm: () => void; disabled?: boolean }) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button type="button" className="btn-perigo w-full" onClick={() => setAsking(true)} disabled={disabled}>
        <Trash2 className="size-5" aria-hidden /> {label}
      </button>
    );
  }
  return (
    <div role="group" aria-label={label} className="rounded-xl border border-perigo/40 bg-white p-4">
      <p className="text-sm">{question}</p>
      <div className="mt-3 flex gap-2">
        <button type="button" className="btn-borda flex-1" onClick={() => setAsking(false)} disabled={disabled} autoFocus>Cancelar</button>
        <button type="button" className="btn flex-1 bg-perigo text-white" onClick={onConfirm} disabled={disabled}>{confirmLabel}</button>
      </div>
    </div>
  );
}
