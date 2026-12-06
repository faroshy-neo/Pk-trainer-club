import { useMemo, useState } from "react";
import gamesData from "../data/games.json";
import walksData from "../data/walks.json";

// Nem todo jogo do catálogo tem detonado neste app (Ruby, Sapphire,
// Emerald e Winds & Waves não têm): o botão "Ver detonado" só aparece
// pra quem tem, senão a aba Detonados abria outro jogo em silêncio.
const WALK_SLUGS = new Set(Object.keys(walksData as Record<string, unknown>));

type Game = {
  slug: string;
  name: string;
  gen: number;
  console: string;
  year: number;
  region: string;
  img: string | null;
  note: string;
  noCover?: string;
  logo?: boolean;
};

const GAMES = gamesData as Game[];

import { COVERS } from "../data/covers";

export function GamesView({ onOpenWalk }: { onOpenWalk: (slug: string) => void }) {
  const [gen, setGen] = useState(1);
  const gens = useMemo(() => [...new Set(GAMES.map((g) => g.gen))].sort((a, b) => a - b), []);
  const list = GAMES.filter((g) => g.gen === gen);

  return (
    <div>
      <div className="flex gap-2 overflow-x-auto pb-2 -mx-1 px-1" role="tablist" aria-label="Gerações dos jogos">
        {gens.map((g) => (
          <button
            key={g}
            role="tab"
            aria-selected={gen === g}
            onClick={() => setGen(g)}
            className={`shrink-0 rounded-full px-4 py-2 font-display font-bold text-sm border ${gen === g ? "glass-primary border-transparent" : "glass-chip"}`}
          >
            Geração {g}
          </button>
        ))}
      </div>
      <p className="text-xs text-[var(--dim)] mt-2">{list.length} jogos nesta geração · {GAMES.length} no catálogo completo</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-3">
        {list.map((game) => (
          <article key={game.slug} className="glass-card rounded-[22px] overflow-hidden">
            {game.img && COVERS[game.img] ? (
              <img
                src={COVERS[game.img]}
                alt={`${game.logo ? "Logo oficial" : "Capa oficial"} de ${game.name} (foto: Serebii.net)`}
                loading="lazy"
                className="w-full h-44 object-cover"
              />
            ) : (
              <div className="w-full h-44 bg-[var(--surface2)] flex items-center justify-center px-4 text-center text-sm text-[var(--dim)]" role="img" aria-label={`Sem capa disponível para ${game.name}`}>
                {game.noCover ?? "Capa não disponível."}
              </div>
            )}
            <div className="p-4">
              <h3 className="font-display font-bold text-lg leading-tight">{game.name}</h3>
              <p className="text-xs text-[var(--dim)] mt-0.5">
                {game.console} · {game.year} · Região: {game.region}
                {game.img ? " · Capa: Serebii.net" : ""}
              </p>
              <p className="text-sm mt-2">{game.note}</p>
              {WALK_SLUGS.has(game.slug) ? (
                <button
                  type="button"
                  onClick={() => onOpenWalk(game.slug)}
                  className="mt-3 rounded-xl glass-chip px-3 py-2 text-sm font-semibold"
                >
                  Ver detonado
                </button>
              ) : (
                <p className="text-xs text-[var(--dim)] mt-3">Detonado ainda não disponível neste app.</p>
              )}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
