import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { api, formatWhen } from "../lib";

const PAGE = 20;

export function NewsView() {
  const news = useQuery({
    queryKey: ["news"],
    queryFn: () => api.getNews({}),
    staleTime: 1000 * 60 * 10,
  });
  const [visible, setVisible] = useState(PAGE);
  const sentinelRef = useRef<HTMLDivElement>(null);

  const total = news.data?.items.length ?? 0;
  const shown = news.data?.items.slice(0, visible) ?? [];
  const hasMore = visible < total;

  // Rolagem quase infinita: ao chegar perto do fim da lista, revela o
  // próximo lote de matérias — como um feed pra ir lendo sem pressa.
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMore) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible((v) => Math.min(v + PAGE, total));
        }
      },
      { rootMargin: "600px 0px" },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [hasMore, total]);

  return (
    <div>
      <div className="flex items-center gap-3">
        <p className="text-sm text-[var(--dim)]">
          Só Pokémon e derivados — jogos, anime, TCG, Champions, Pokopia, Legends — e o cenário de fangames e rom hacks. É só rolar e ler.
        </p>
        <button
          type="button"
          onClick={() => { setVisible(PAGE); void news.refetch(); }}
          className="ml-auto shrink-0 rounded-full glass-chip px-4 py-2 text-sm font-semibold"
        >
          ↻ Atualizar
        </button>
      </div>
      {news.isPending && <p className="text-[var(--dim)] mt-4">Buscando as notícias…</p>}
      {news.error && (
        <div className="glass-card rounded-[22px] p-4 mt-4">
          <p className="text-sm">As notícias não carregaram agora.</p>
          <button type="button" onClick={() => void news.refetch()} className="mt-2 rounded-xl glass-primary px-4 py-2 text-sm font-semibold">
            Tentar de novo
          </button>
        </div>
      )}
      {news.data && news.data.items.length === 0 && (
        <p className="text-[var(--dim)] mt-4">Nenhuma notícia de Pokémon retornou dos feeds agora. Toque em Atualizar pra tentar de novo.</p>
      )}
      {total > 0 && (
        <p className="text-xs text-[var(--dim)] mt-3" role="status">
          Mostrando {shown.length} de {total} matérias — continue rolando pra ler mais. A lista se renova sozinha ao longo do dia, todos os dias.
        </p>
      )}
      <ul className="flex flex-col gap-2.5 mt-3">
        {shown.map((item) => (
          <li key={item.url}>
            <a
              href={item.url}
              target="_blank"
              rel="noreferrer"
              className="block glass-card rounded-[22px] p-4"
            >
              <p className="font-semibold leading-snug">{item.title}</p>
              <p className="text-xs text-[var(--dim)] mt-1.5">
                {item.source}
                {item.date ? ` · ${formatWhen(item.date)}` : ""}
              </p>
            </a>
          </li>
        ))}
      </ul>
      {hasMore && (
        <div ref={sentinelRef} className="py-6 text-center">
          <p className="text-sm text-[var(--dim)]">Carregando mais matérias…</p>
          <button
            type="button"
            onClick={() => setVisible((v) => Math.min(v + PAGE, total))}
            className="mt-2 rounded-full glass-chip px-4 py-2 text-sm font-semibold"
          >
            Ver mais notícias
          </button>
        </div>
      )}
      {total > 0 && !hasMore && (
        <p className="text-center text-sm text-[var(--dim)] py-6">
          Você chegou ao fim das matérias de agora. Toque em Atualizar pra buscar as mais novas.
        </p>
      )}
    </div>
  );
}
