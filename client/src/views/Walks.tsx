import { useEffect, useState } from "react";
import gamesData from "../data/games.json";
import walksData from "../data/walks.json";

type Walk = { t: string; tags: string[]; steps: string[] };
const WALKS = walksData as Record<string, Walk>;
const GAME_NAMES = new Map(
  (gamesData as { slug: string; name: string; gen: number }[]).map((g) => [g.slug, g]),
);

export function WalksView({ focusSlug, onFocusHandled }: { focusSlug: string; onFocusHandled: () => void }) {
  const slugs = Object.keys(WALKS);
  const [selected, setSelected] = useState<string>(slugs[0] ?? "");
  // O foco vindo da aba Jogos é aplicado num efeito: chamar setState (daqui
  // e do pai) durante a renderização dispara o aviso "Cannot update a
  // component while rendering" do React e pode entrar em loop.
  useEffect(() => {
    if (focusSlug && WALKS[focusSlug]) {
      setSelected(focusSlug);
      onFocusHandled();
    }
  }, [focusSlug, onFocusHandled]);
  const effective = selected;
  const walk = WALKS[effective];

  return (
    <div>
      <label htmlFor="walk-select" className="text-sm font-semibold">Escolha o jogo</label>
      <select
        id="walk-select"
        value={effective}
        onChange={(e) => setSelected(e.target.value)}
        className="mt-1 w-full rounded-2xl glass-input px-4 py-2.5"
      >
        {slugs.map((slug) => (
          <option key={slug} value={slug}>
            {WALKS[slug]?.t ?? slug} (Gen {GAME_NAMES.get(slug)?.gen ?? "?"})
          </option>
        ))}
      </select>

      {walk && (
        <article className="mt-4 glass-card rounded-[22px] p-4 sm:p-5">
          <h2 className="font-display font-bold text-2xl">Detonado — {walk.t}</h2>
          <div className="flex flex-wrap gap-1.5 mt-2">
            {walk.tags.map((t) => (
              <span key={t} className="rounded-full bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-semibold px-2.5 py-1">
                {t}
              </span>
            ))}
          </div>
          <p className="text-xs text-[var(--dim)] mt-2">
            Roteiro passo a passo do PK Trainer Club.
          </p>
          <ol className="mt-4 flex flex-col gap-3">
            {walk.steps.map((step, i) => (
              <li key={i} className="flex gap-3">
                <span className="shrink-0 w-7 h-7 rounded-full glass-primary font-display font-bold text-sm flex items-center justify-center">
                  {i + 1}
                </span>
                <p className="text-sm leading-relaxed pt-1" dangerouslySetInnerHTML={{ __html: step }} />
              </li>
            ))}
          </ol>
        </article>
      )}
    </div>
  );
}
