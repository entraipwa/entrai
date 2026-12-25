import { Check, Copy, Share2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { disableShare, enableShare, errorMessage, getShareToken } from '../lib/api';
import { appUrl } from '../lib/supabase';
import { ErrorText } from './Feedback';
import { Sheet } from './Sheet';

export function ShareSheet({ houseId, title, onClose }: { houseId: string; title: string; onClose: () => void }) {
  const [token, setToken] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const link = token ? appUrl(`tour/${token}`) : '';

  useEffect(() => {
    let cancelled = false;
    getShareToken(houseId)
      .then((t) => !cancelled && setToken(t))
      .catch((err) => !cancelled && setError(errorMessage(err)));
    return () => { cancelled = true; };
  }, [houseId]);

  async function toggle() {
    setBusy(true);
    setError('');
    try {
      setToken(token ? (await disableShare(houseId), null) : await enableShare(houseId));
      setCopied(false);
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusy(false);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setError('Não foi possível copiar. Selecione o link e copie manualmente.');
    }
  }

  return (
    <Sheet title="Compartilhar tour" onClose={onClose} busy={busy}>
      <div className="space-y-4">
        <p>{token ? 'Quem tiver este link pode passear pelo imóvel, sem alterar nada.' : 'Crie um link para outras pessoas passearem pelo imóvel, sem precisar de conta e sem poder alterar nada.'}</p>
        {token && (
          <>
            <input className="campo" readOnly value={link} aria-label="Link do tour" onFocus={(e) => e.target.select()} />
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className="btn-luz" onClick={copy}>
                {copied ? <Check className="size-5" aria-hidden /> : <Copy className="size-5" aria-hidden />} {copied ? 'Copiado' : 'Copiar link'}
              </button>
              {'share' in navigator && (
                <button type="button" className="btn-borda" onClick={() => void navigator.share({ title, url: link }).catch(() => {})}>
                  <Share2 className="size-5" aria-hidden /> Enviar
                </button>
              )}
            </div>
          </>
        )}
        <ErrorText>{error}</ErrorText>
        {token !== undefined && (
          <button key={token ? 'desligar' : 'criar'} type="button" className={token ? 'btn-perigo w-full' : 'btn-luz w-full'} onClick={toggle} disabled={busy}>
            {token ? 'Desligar o link' : busy ? 'Criando…' : 'Criar link'}
          </button>
        )}
        {token && <p className="text-sm text-musgo">Se desligar, este link para de funcionar para sempre. Um novo terá outro endereço.</p>}
      </div>
    </Sheet>
  );
}
