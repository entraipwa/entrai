import { ChevronDown, Lightbulb, Search } from 'lucide-react';
import { useDeferredValue, useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { HeroCard, MenuPage } from '../components/Menu';
import { HELP, searchHelp, START, type Topic } from '../lib/help';

function TopicCard({ topic, open }: { topic: Topic; open: boolean }) {
  const Icon = topic.icon;
  return (
    <details id={topic.id} open={open} className="group scroll-mt-20">
      <summary className="flex min-h-16 cursor-pointer list-none items-center gap-3.5 px-4 py-3 [&::-webkit-details-marker]:hidden">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-ciano/20 text-noite-2 group-open:bg-luz group-open:text-noite"><Icon className="size-5" aria-hidden /></span>
        <span className="flex-1 font-semibold">{topic.title}</span>
        <ChevronDown className="size-5 shrink-0 text-musgo transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="space-y-4 px-4 pb-5">
        <p>{topic.summary}</p>
        {topic.steps && (
          <ol className="space-y-3">
            {topic.steps.map((step, i) => (
              <li key={i} className="flex gap-3">
                <span aria-hidden className="grid size-6 shrink-0 place-items-center rounded-full bg-noite text-xs font-bold text-white">{i + 1}</span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        )}
        {topic.tips && (
          <div className="flex gap-3 rounded-2xl bg-luz/20 p-3.5">
            <Lightbulb className="size-5 shrink-0" aria-hidden />
            <ul className="space-y-2 text-sm">{topic.tips.map((tip, i) => <li key={i}>{tip}</li>)}</ul>
          </div>
        )}
      </div>
    </details>
  );
}

export function HelpPage() {
  const [query, setQuery] = useState('');
  const sections = searchHelp(useDeferredValue(query));
  const searching = query.trim() !== '';
  const wanted = useLocation().hash.slice(1);

  useEffect(() => {
    if (HELP.some((s) => s.topics.some((t) => t.id === wanted))) document.getElementById(wanted)?.scrollIntoView();
  }, [wanted]);

  return (
    <MenuPage title="Ajuda">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-musgo" aria-hidden />
        <input type="search" className="campo pl-12" aria-label="Buscar na ajuda" placeholder="O que você quer fazer?" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      {!searching && (
        <HeroCard className="mt-4">
          <h2 className="text-xl font-extrabold">Seu primeiro tour</h2>
          <ol className="mt-4 space-y-3.5">
            {START.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex items-center gap-3.5">
                <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-white/12 text-luz"><Icon className="size-5" aria-hidden /></span>
                <span><span className="block font-bold">{title}</span><span className="block text-sm text-white/85">{text}</span></span>
              </li>
            ))}
          </ol>
        </HeroCard>
      )}
      {sections.map((section) => (
        <section key={section.title}>
          <h2 className="mt-7 mb-2 px-2 text-sm font-bold text-musgo">{section.title}</h2>
          <div className="divide-y divide-linha/70 overflow-hidden rounded-3xl border border-linha/70 bg-white shadow-sm">
            {section.topics.map((t) => <TopicCard key={`${t.id}${searching}`} topic={t} open={t.id === wanted || (searching && sections.length === 1 && section.topics.length === 1)} />)}
          </div>
        </section>
      ))}
      {sections.length === 0 && <p role="status" className="mt-8 text-center text-musgo">Nada encontrado. Tente outra palavra, como câmera, link ou porta.</p>}
    </MenuPage>
  );
}
