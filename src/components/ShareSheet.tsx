import { Check, Copy, Lock, Plus, QrCode, Share2, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createLink, deleteLink, errorMessage, listLinks, setLinkActive } from '../lib/api';
import { shareUrl } from '../lib/supabase';
import type { ShareLink } from '../types';
import { ErrorText } from './Feedback';
import { QrCard } from './QrCard';
import { Sheet } from './Sheet';

const DAYS = [
  [0, 'Sem prazo'],
  [1, '1 dia'],
  [7, '7 dias'],
  [30, '30 dias'],
  [90, '90 dias'],
] as const;

function status(link: ShareLink): string {
  if (!link.active) return 'Desligado';
  if (!link.expires_at) return 'Ligado, sem prazo';
  const date = new Date(link.expires_at);
  if (date.getTime() <= Date.now()) return 'Vencido';
  return `Ligado até ${date.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}`;
}

/** Links do tour: um para cada cliente, com prazo e senha opcionais. */
export function ShareSheet({ houseId, title, onClose }: { houseId: string; title: string; onClose: () => void }) {
  const [links, setLinks] = useState<ShareLink[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [label, setLabel] = useState('');
  const [days, setDays] = useState(0);
  const [password, setPassword] = useState('');
  const [qr, setQr] = useState<ShareLink | null>(null);
  const [copiedId, setCopiedId] = useState('');
  const [deletingId, setDeletingId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => setLinks(await listLinks(houseId)), [houseId]);
  useEffect(() => {
    load().catch((err) => setError(errorMessage(err)));
  }, [load]);

  async function run(action: () => Promise<void>): Promise<boolean> {
    setBusy(true);
    setError('');
    try {
      await action();
      await load();
      return true;
    } catch (err) {
      setError(errorMessage(err));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function create(e: FormEvent) {
    e.preventDefault();
    const expiresAt = days ? new Date(Date.now() + days * 86_400_000).toISOString() : null;
    if (await run(() => createLink(houseId, { label: label.trim() || 'Link geral', expiresAt, password }))) {
      setAdding(false);
      setLabel('');
      setDays(0);
      setPassword('');
    }
  }

  async function copy(link: ShareLink) {
    try {
      await navigator.clipboard.writeText(shareUrl(link.token));
      setCopiedId(link.id);
    } catch {
      setError('Não foi possível copiar. Toque em Enviar ou use o QR Code.');
    }
  }

  if (qr) return <QrCard url={shareUrl(qr.token)} title={title} onClose={() => setQr(null)} />;

  return (
    <Sheet title="Compartilhar tour" onClose={onClose} busy={busy}>
      <div className="space-y-4">
        <p>Quem abre um link passeia pelo imóvel sem precisar de conta e sem alterar nada.</p>
        <ul className="space-y-3">
          {links?.map((link) => (
            <li key={link.id} className="rounded-2xl border border-linha bg-white p-3" aria-label={link.label}>
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 font-semibold"><span className="truncate">{link.label}</span>{link.has_password && <Lock className="size-4 shrink-0" aria-label="Tem senha" />}</p>
                  <p className="text-sm text-musgo">{status(link)}</p>
                </div>
                <button type="button" className="min-h-11 rounded-xl px-3 text-sm font-semibold underline underline-offset-4" disabled={busy} onClick={() => void run(() => setLinkActive(link.id, !link.active))}>
                  {link.active ? 'Desligar' : 'Ligar'}
                </button>
              </div>
              <div className="mt-2 flex gap-2">
                <button type="button" className="btn-borda min-h-11 flex-1 px-2 text-sm" onClick={() => void copy(link)}>
                  {copiedId === link.id ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />} {copiedId === link.id ? 'Copiado' : 'Copiar'}
                </button>
                {'share' in navigator && (
                  <button type="button" className="btn-borda min-h-11 px-3" aria-label="Enviar" onClick={() => void navigator.share({ title, url: shareUrl(link.token) }).catch(() => {})}><Share2 className="size-4" aria-hidden /></button>
                )}
                <button type="button" className="btn-borda min-h-11 px-3" aria-label="QR Code" onClick={() => setQr(link)}><QrCode className="size-4" aria-hidden /></button>
                <button type="button" className="btn-borda min-h-11 px-3 text-perigo" aria-label="Apagar link" disabled={busy} onClick={() => setDeletingId(link.id)}><Trash2 className="size-4" aria-hidden /></button>
              </div>
              {deletingId === link.id && (
                <div className="mt-3 border-t border-linha pt-3 text-sm">
                  <p>Apagar este link? Quem o recebeu não abre mais o tour, e isso não dá para desfazer.</p>
                  <div className="mt-2 flex gap-2">
                    <button type="button" className="btn-borda min-h-11 flex-1" onClick={() => setDeletingId('')} autoFocus>Cancelar</button>
                    <button type="button" className="btn min-h-11 flex-1 bg-perigo text-white" disabled={busy} onClick={() => void run(() => deleteLink(link.id))}>Apagar</button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
        {!links && !error && <p role="status" className="text-musgo">Carregando…</p>}
        <ErrorText>{error}</ErrorText>
        {adding ? (
          <form className="space-y-3 rounded-2xl border border-linha p-3" onSubmit={create}>
            <div>
              <label className="rotulo" htmlFor="link-nome">Para quem é</label>
              <input id="link-nome" className="campo" maxLength={80} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Ex.: Cliente Marcos" autoFocus />
              <p className="mt-1 text-sm text-musgo">Só você vê este nome.</p>
            </div>
            <div>
              <label className="rotulo" htmlFor="link-prazo">Prazo</label>
              <select id="link-prazo" className="campo" value={days} onChange={(e) => setDays(Number(e.target.value))}>
                {DAYS.map(([n, text]) => <option key={n} value={n}>{text}</option>)}
              </select>
            </div>
            <div>
              <label className="rotulo" htmlFor="link-senha">Senha (opcional)</label>
              <input id="link-senha" className="campo" minLength={4} maxLength={72} autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} />
              <p className="mt-1 text-sm text-musgo">Anote antes de salvar: depois ela não aparece mais.</p>
            </div>
            <div className="flex gap-2">
              <button type="button" className="btn-borda flex-1" onClick={() => setAdding(false)} disabled={busy}>Cancelar</button>
              <button type="submit" className="btn-luz flex-1" disabled={busy}>Criar link</button>
            </div>
          </form>
        ) : (
          links && <button type="button" className="btn-luz w-full" onClick={() => setAdding(true)}><Plus className="size-5" aria-hidden /> Novo link</button>
        )}
      </div>
    </Sheet>
  );
}
