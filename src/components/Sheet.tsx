import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';

interface Props {
  title: string;
  onClose: () => void;
  /** Impede fechar no meio de um envio. */
  busy?: boolean;
  children: ReactNode;
}

/** Janela sobre <dialog>: o navegador cuida do foco e da tecla Esc. */
export function Sheet({ title, onClose, busy = false, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close();
  }, []);

  const close = () => !busy && onClose();
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      className="folha rounded-t-3xl bg-cal p-0 text-noite sm:rounded-3xl"
      onCancel={(e) => {
        if (e.target !== ref.current) return; // cancelar o seletor de arquivos também dispara "cancel"
        e.preventDefault();
        close();
      }}
      onClick={(e) => e.target === ref.current && close()}
    >
      <div className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <header className="mb-4 flex items-center justify-between gap-3">
          <h2 id={titleId} className="text-xl font-bold">{title}</h2>
          <button type="button" className="grid size-11 place-items-center rounded-xl hover:bg-linha/60" onClick={close} disabled={busy} aria-label="Fechar">
            <X className="size-5" aria-hidden />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
