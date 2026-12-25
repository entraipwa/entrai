import { Aperture, BadgeCheck, CircleHelp, CloudUpload, Download, HardDrive, KeyRound, LogOut, RefreshCw, Smartphone, Sparkles, SunMedium, Timer, Vibrate, Wifi } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { ErrorText } from '../components/Feedback';
import { Avatar, HeroCard, MenuGroup, MenuPage, MenuRow, MenuSwitch } from '../components/Menu';
import { Sheet } from '../components/Sheet';
import { useAuth } from '../hooks/useAuth';
import { usePending } from '../hooks/useQueue';
import { errorMessage } from '../lib/api';
import { APP_NAME } from '../lib/brand';
import { install, isIOS, useCanInstall } from '../lib/install';
import { forgetLenses } from '../lib/lens';
import { forgetEverything, forgetPhotos, photosSize } from '../lib/offline';
import { changeSettings, STAY_OPTIONS, useSettings } from '../lib/settings';
import { supabase } from '../lib/supabase';
import { checkForUpdate } from '../lib/update';

type Panel = 'name' | 'install' | 'photos' | 'leave';
const UPDATE_TEXT = { checking: 'Procurando…', latest: 'Você já está na versão mais nova.', found: 'Versão nova encontrada. Atualizando…', failed: 'Não deu para verificar. Confira a internet.' };

function size(bytes: number) {
  return bytes < 1_000_000 ? 'até 1 MB' : `${Math.round(bytes / 1_000_000)} MB`;
}

export function SettingsPage() {
  const { userId, profile } = useAuth();
  const navigate = useNavigate();
  const settings = useSettings();
  const canInstall = useCanInstall();
  const pending = usePending(userId);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [update, setUpdate] = useState<keyof typeof UPDATE_TEXT | null>(null);
  const [lensesReset, setLensesReset] = useState(false);
  const [photos, setPhotos] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const close = () => setPanel(null);
  const shownName = profile?.name || profile?.email.split('@')[0] || 'Sua conta';

  useEffect(() => {
    void photosSize().then(setPhotos);
  }, []);

  async function saveName(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const { error } = await supabase.auth.updateUser({ data: { full_name: name.trim() } });
    setBusy(false);
    if (error) return setError(errorMessage(error));
    close();
  }

  async function signOut() {
    setBusy(true);
    await supabase.auth.signOut({ scope: 'local' });
    await forgetEverything();
    navigate('/', { replace: true });
  }

  return (
    <MenuPage title="Ajustes">
      <HeroCard>
        <div className="flex items-center gap-4">
          <Avatar name={shownName} src={profile?.avatar} />
          <div className="min-w-0">
            <p className="text-xl leading-tight font-extrabold wrap-anywhere">{shownName}</p>
            <p className="truncate text-sm text-white/85">{profile?.email}</p>
          </div>
        </div>
        <button type="button" className="btn mt-4 min-h-11 bg-white px-4 text-sm text-noite" onClick={() => { setName(profile?.name ?? ''); setError(''); setPanel('name'); }}>Mudar o nome</button>
      </HeroCard>

      <MenuGroup title="Seus tours">
        <MenuRow icon={BadgeCheck} label="Sua marca" detail="Seu nome, foto e logo para o cliente ver" onClick={() => navigate('/marca')} />
      </MenuGroup>

      <MenuGroup title="Aprender">
        <MenuRow icon={CircleHelp} label="Ajuda" detail="Como fotografar, ligar os cômodos e compartilhar" onClick={() => navigate('/ajuda')} />
      </MenuGroup>

      <MenuGroup title="Câmera e tour">
        <MenuSwitch icon={SunMedium} label="Melhorar a luz das fotos" detail="Clareia e corrige a cor das fotos novas" checked={settings.improve} onChange={(improve) => changeSettings({ improve })} />
        <MenuSwitch icon={Vibrate} label="Vibrar ao fotografar" checked={settings.vibrate} onChange={(vibrate) => changeSettings({ vibrate })} />
        <MenuRow
          icon={Timer} label="Passeio automático" detail="Tempo em cada cômodo" value={`${settings.stay} s`}
          onClick={() => changeSettings({ stay: STAY_OPTIONS[(STAY_OPTIONS.indexOf(settings.stay) + 1) % STAY_OPTIONS.length] })}
        />
        <MenuRow
          icon={Aperture} label="Reconhecer as lentes de novo" detail={lensesReset ? 'Pronto. O app confere as lentes na próxima foto.' : 'Use se a foto 360° sair com a lente errada'}
          onClick={() => { forgetLenses(); setLensesReset(true); }}
        />
      </MenuGroup>

      <MenuGroup title="Aplicativo">
        {canInstall && <MenuRow icon={Smartphone} label="Instalar no celular" detail="Abre em tela cheia, com ícone na tela inicial" onClick={() => void install().then((ok) => !ok && setPanel('install'))} />}
        <MenuSwitch icon={Sparkles} label="Entrada animada" detail="A logo ao abrir o app" checked={settings.intro} onChange={(intro) => changeSettings({ intro })} />
        <MenuSwitch icon={Wifi} label="Economizar internet" detail="Baixa cada cômodo só quando você entra nele" checked={settings.saveData} onChange={(saveData) => changeSettings({ saveData })} />
        <MenuRow icon={HardDrive} label="Fotos guardadas no aparelho" detail="Deixam o tour rápido e disponível sem internet" value={photos === null ? '…' : photos === 0 ? 'Nenhuma' : size(photos)} disabled={!photos} onClick={() => setPanel('photos')} />
        <MenuRow
          icon={RefreshCw} label="Procurar atualização" detail={<span role="status">{update ? UPDATE_TEXT[update] : `Versão de ${__VERSION__}`}</span>} disabled={update === 'checking'}
          onClick={() => { setUpdate('checking'); void checkForUpdate().then(setUpdate); }}
        />
      </MenuGroup>

      <MenuGroup title="Conta">
        {pending.length > 0 && <MenuRow icon={CloudUpload} label="Esperando para enviar" detail="Sobe sozinho quando houver internet" value={pending.length} onClick={() => navigate('/')} />}
        <MenuRow icon={KeyRound} label="Criar ou trocar a senha" onClick={() => navigate('/nova-senha')} />
        <MenuRow icon={LogOut} label="Sair da conta" danger onClick={() => setPanel('leave')} />
      </MenuGroup>

      <p className="mt-8 text-center text-sm text-musgo">{APP_NAME}, tours em 360°</p>

      {panel === 'name' && (
        <Sheet title="Como podemos chamar você?" onClose={close} busy={busy}>
          <form className="space-y-4" onSubmit={saveName}>
            <div>
              <label className="rotulo" htmlFor="nome">Nome</label>
              <input id="nome" className="campo" required maxLength={80} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <ErrorText>{error}</ErrorText>
            <button type="submit" className="btn-luz w-full" disabled={busy || !name.trim()}>{busy ? 'Salvando…' : 'Salvar nome'}</button>
          </form>
        </Sheet>
      )}
      {panel === 'install' && (
        <Sheet title="Instalar no celular" onClose={close}>
          <ol className="list-decimal space-y-2 pl-5">
            {(isIOS
              ? ['Abra este endereço no Safari.', 'Toque em Compartilhar, na barra do navegador.', 'Toque em Adicionar à Tela de Início e confirme.']
              : ['Toque no menu do navegador, os três pontinhos.', 'Toque em Instalar app ou Adicionar à tela inicial.', 'Confirme.']
            ).map((s) => <li key={s}>{s}</li>)}
          </ol>
          <button type="button" className="btn-luz mt-5 w-full" onClick={close}><Download className="size-5" aria-hidden /> Entendi</button>
        </Sheet>
      )}
      {panel === 'photos' && (
        <Sheet title="Apagar as fotos guardadas?" onClose={close}>
          <p>Seus imóveis continuam salvos na conta. As fotos são baixadas de novo quando você abrir cada cômodo.</p>
          <div className="mt-5 flex gap-2">
            <button type="button" className="btn-borda flex-1" onClick={close}>Cancelar</button>
            <button type="button" className="btn-luz flex-1" onClick={() => void forgetPhotos().then(photosSize).then((n) => { setPhotos(n); close(); })}>Apagar cópias</button>
          </div>
        </Sheet>
      )}
      {panel === 'leave' && (
        <Sheet title={pending.length ? 'Ainda há fotos por enviar' : 'Sair da conta?'} onClose={close} busy={busy}>
          <p>{pending.length ? 'Elas continuam guardadas neste aparelho e só sobem quando você entrar de novo com esta mesma conta.' : 'Seus imóveis continuam salvos. Para ver de novo, é só entrar.'}</p>
          <div className="mt-5 flex gap-2">
            <button type="button" className="btn-borda flex-1" onClick={close} disabled={busy}>Continuar aqui</button>
            <button type="button" className="btn-perigo flex-1" onClick={() => void signOut()} disabled={busy}>Sair</button>
          </div>
        </Sheet>
      )}
    </MenuPage>
  );
}
