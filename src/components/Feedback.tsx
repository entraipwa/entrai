import { LoaderCircle } from 'lucide-react';
import type { ReactNode } from 'react';

export function Loading({ label = 'Carregando' }: { label?: string }) {
  return (
    <div role="status" className="grid min-h-dvh place-items-center bg-noite text-white">
      <LoaderCircle className="size-9 animate-spin text-luz" aria-hidden />
      <span className="sr-only">{label}</span>
    </div>
  );
}

export function FullScreenMessage({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-noite p-6 text-center text-white">
      <div className="max-w-sm">
        <h1 className="text-2xl font-bold">{title}</h1>
        {children && <p className="mt-3 text-white/80">{children}</p>}
        {action && <div className="mt-6">{action}</div>}
      </div>
    </main>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  if (!children) return null;
  return <p role="alert" className="rounded-xl bg-perigo/10 px-4 py-3 text-sm font-medium text-perigo">{children}</p>;
}
