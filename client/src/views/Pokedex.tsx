import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { api, artworkUrl, prettyName, spriteUrl, STAT_PT, TYPE_PT } from "../lib";

const GENS = [
  { gen: 1, label: "Gen 1", region: "Kanto" },
  { gen: 2, label: "Gen 2", region: "Johto" },
  { gen: 3, label: "Gen 3", region: "Hoenn" },
  { gen: 4, label: "Gen 4", region: "Sinnoh" },
  { gen: 5, label: "Gen 5", region: "Unova" },
  { gen: 6, label: "Gen 6", region: "Kalos" },
  { gen: 7, label: "Gen 7", region: "Alola" },
  { gen: 8, label: "Gen 8", region: "Galar" },
  { gen: 9, label: "Gen 9", region: "Paldea" },
  { gen: 10, label: "Formas", region: "Variantes" },
];

const GEN_PT: Record<string, string> = {
  "generation-i": "Geração 1 · Kanto",
  "generation-ii": "Geração 2 · Johto",
  "generation-iii": "Geração 3 · Hoenn",
  "generation-iv": "Geração 4 · Sinnoh",
  "generation-v": "Geração 5 · Unova",
  "generation-vi": "Geração 6 · Kalos",
  "generation-vii": "Geração 7 · Alola",
  "generation-viii": "Geração 8 · Galar / Hisui",
  "generation-ix": "Geração 9 · Paldea",
};

const GROWTH_PT: Record<string, string> = {
  slow: "Lento",
  "medium-slow": "Médio-lento",
  medium: "Médio",
  "medium-fast": "Médio-rápido",
  fast: "Rápido",
  erratic: "Irregular",
};

const EGG_PT: Record<string, string> = {
  monster: "Monstro",
  water1: "Água 1",
  water2: "Água 2",
  water3: "Água 3",
  bug: "Inseto",
  flying: "Voador",
  ground: "Campo",
  field: "Campo",
  fairy: "Fada",
  plant: "Planta",
  grass: "Planta",
  humanshape: "Humanoide",
  "human-like": "Humanoide",
  mineral: "Mineral",
  indeterminate: "Amorfo",
  amorphous: "Amorfo",
  ditto: "Ditto",
  dragon: "Dragão",
  "no-eggs": "Não põe ovos",
  undiscovered: "Não põe ovos",
  genderless: "Sem gênero",
};

const HABITAT_PT: Record<string, string> = {
  cave: "Caverna",
  forest: "Floresta",
  grassland: "Pradaria",
  mountain: "Montanha",
  rare: "Raro",
  "rough-terrain": "Terreno acidentado",
  sea: "Mar",
  urban: "Urbano",
  "waters-edge": "Beira da água",
};

function typeName(t: string): string {
  return TYPE_PT[t] ?? prettyName(t);
}

function shinyArtworkUrl(id: number): string {
  return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/shiny/${id}.png`;
}

export function PokedexView() {
  const [gen, setGen] = useState(1);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<number | null>(null);

  const dex = useQuery({
    queryKey: ["pokedex", gen],
    queryFn: () => api.getPokedex({ gen }),
    staleTime: 1000 * 60 * 30,
  });

  const filtered = useMemo(() => {
    const list = dex.data?.entries ?? [];
    // Os nomes da PokéAPI são slugs ("mr-mime", "nidoran-f"): a busca
    // ignora acentos e troca espaços por hífen, pra "mr mime" achar.
    const q = search
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/\s+/g, "-");
    if (!q) return list;
    return list.filter((e) => e.name.includes(q) || String(e.id) === search.trim());
  }, [dex.data, search]);

  return (
    <div>
      <div className="flex gap-2 overflow-x-auto pb-2 -mx-1 px-1" role="tablist" aria-label="Gerações da Pokédex">
        {GENS.map((g) => (
          <button
            key={g.gen}
            role="tab"
            aria-selected={gen === g.gen}
            onClick={() => { setGen(g.gen); setSelected(null); }}
            className={`shrink-0 rounded-full px-4 py-2 font-display font-bold text-sm border ${gen === g.gen ? "glass-primary border-transparent" : "glass-chip"}`}
          >
            {g.label} · {g.region}
          </button>
        ))}
      </div>

      <label htmlFor="dex-search" className="sr-only">Buscar Pokémon por nome ou número</label>
      <input
        id="dex-search"
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Buscar por nome ou número…"
        className="w-full mt-2 rounded-2xl glass-input px-4 py-2.5"
      />

      {dex.isPending && <p className="text-[var(--dim)] mt-4">Carregando a Pokédex…</p>}
      {dex.error && (
        <div className="glass-card rounded-[22px] p-4 mt-4">
          <p className="text-sm">A Pokédex não carregou agora (a PokéAPI pode estar lenta).</p>
          <button type="button" onClick={() => void dex.refetch()} className="mt-2 rounded-xl bg-[var(--accent)] text-white px-4 py-2 text-sm font-semibold">
            Tentar de novo
          </button>
        </div>
      )}
      {dex.data && (
        <p className="text-xs text-[var(--dim)] mt-3">
          {filtered.length} de {dex.data.entries.length} nesta aba · {dex.data.total} entradas no total (PokéAPI) · Toque num Pokémon pra ver todas as informações dele.
        </p>
      )}
      {dex.data && filtered.length === 0 && (
        <p className="text-[var(--dim)] mt-4">Nenhum Pokémon encontrado com essa busca nesta geração.</p>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 mt-3">
        {filtered.map((e) => (
          <button
            key={e.id}
            type="button"
            onClick={() => setSelected(e.id)}
            aria-label={`Ver detalhes de ${prettyName(e.name)}`}
            aria-haspopup="dialog"
            className="glass-card rounded-[22px] p-3 text-left"
          >
            <img
              src={artworkUrl(e.id)}
              alt={`Arte oficial de ${prettyName(e.name)}`}
              loading="lazy"
              className="w-full h-28 object-contain"
              onError={(ev) => {
                const img = ev.currentTarget;
                if (!img.src.includes("/sprites/pokemon/")) img.src = spriteUrl(e.id);
                else img.style.visibility = "hidden";
              }}
            />
            <p className="text-xs text-[var(--dim)] mt-1">Nº {e.id}</p>
            <p className="font-display font-bold leading-tight">{prettyName(e.name)}</p>
            <p className="text-xs text-[var(--accent)] font-semibold mt-0.5">Ver todas as informações ›</p>
          </button>
        ))}
      </div>

      {selected != null && (
        <PokemonDetail
          key={selected}
          id={selected}
          onClose={() => setSelected(null)}
          onSelect={(next) => setSelected(next)}
        />
      )}
    </div>
  );
}

function evoCondition(e: {
  depth: number;
  minLevel: number | null;
  trigger: string;
  item: string;
  heldItem: string;
  minHappiness: number | null;
  timeOfDay: string;
  knownMove: string;
}): string {
  if (e.depth === 0) return "Forma base";
  const parts: string[] = [];
  if (e.trigger === "trade") parts.push(e.heldItem ? `Troca segurando ${prettyName(e.heldItem)}` : "Troca");
  else if (e.trigger === "use-item") parts.push(e.item ? `Usar ${prettyName(e.item)}` : "Usar item");
  else if (e.trigger === "shed") parts.push("Evolui deixando um espaço livre na equipe");
  else {
    if (e.minLevel != null) parts.push(`Nível ${e.minLevel}`);
    if (e.minHappiness != null) parts.push("Felicidade alta");
    if (e.knownMove) parts.push(`Sabendo ${prettyName(e.knownMove)}`);
    if (e.heldItem) parts.push(`Segurando ${prettyName(e.heldItem)}`);
    if (e.item) parts.push(`Com ${prettyName(e.item)}`);
    if (e.timeOfDay) parts.push(e.timeOfDay === "day" ? "Durante o dia" : "Durante a noite");
    if (parts.length === 0) parts.push("Subir de nível");
  }
  return parts.join(" · ");
}

function PokemonDetail({ id, onClose, onSelect }: { id: number; onClose: () => void; onSelect: (id: number) => void }) {
  const detail = useQuery({
    queryKey: ["pokemon", id],
    queryFn: () => api.getPokemon({ id }),
    staleTime: 1000 * 60 * 30,
  });
  const [level, setLevel] = useState(50);
  const [ivs, setIvs] = useState<Record<string, number>>({});
  const [evs, setEvs] = useState<Record<string, number>>({});
  const [shiny, setShiny] = useState(false);
  const [showAllMoves, setShowAllMoves] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    panelRef.current?.scrollTo({ top: 0 });
  }, [id]);

  useEffect(() => {
    function onKey(ev: KeyboardEvent) {
      if (ev.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const d = detail.data;

  function calcStat(base: number, statName: string): number {
    const iv = ivs[statName] ?? 31;
    const ev = evs[statName] ?? 0;
    if (statName === "hp") return Math.floor(((2 * base + iv + Math.floor(ev / 4)) * level) / 100) + level + 10;
    return Math.floor(((2 * base + iv + Math.floor(ev / 4)) * level) / 100) + 5;
  }

  const weaknesses = (d?.effectiveness ?? []).filter((e) => e.multiplier > 1);
  const resistances = (d?.effectiveness ?? []).filter((e) => e.multiplier > 0 && e.multiplier < 1);
  const immunities = (d?.effectiveness ?? []).filter((e) => e.multiplier === 0);
  const levelMoves = (d?.moves ?? []).filter((m) => m.method === "level-up");
  const otherMoves = (d?.moves ?? []).filter((m) => m.method !== "level-up");
  const visibleOtherMoves = showAllMoves ? otherMoves : otherMoves.slice(0, 40);
  const statTotal = (d?.stats ?? []).reduce((acc, s) => acc + s.value, 0);
  const otherVarieties = (d?.varieties ?? []).filter((v) => v.id !== d?.id);
  const femalePct = d && d.genderRate >= 0 ? (d.genderRate / 8) * 100 : null;

  return (
    <div className="fixed inset-0 z-40 glass-scrim flex items-end sm:items-center justify-center" role="dialog" aria-modal="true" aria-label={d ? `Detalhes de ${prettyName(d.name)}` : "Detalhes do Pokémon"}>
      <button type="button" aria-label="Fechar detalhes" onClick={onClose} className="absolute inset-0 cursor-default" tabIndex={-1} />
      <div ref={panelRef} className="glass-panel relative w-full sm:max-w-2xl max-h-[92dvh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] p-4 sm:p-5 pb-safe">
        <div className="flex items-start gap-2">
          <h2 className="font-display font-bold text-xl">
            {d ? prettyName(d.name) : "Carregando…"} <span className="text-[var(--dim)] text-base">Nº {id}</span>
          </h2>
          <button type="button" onClick={onClose} aria-label="Fechar detalhes" className="ml-auto text-[var(--dim)] px-2 text-lg shrink-0">✕</button>
        </div>

        {detail.isPending && <p className="text-[var(--dim)] text-sm mt-3">Buscando todas as informações na PokéAPI…</p>}
        {detail.error && (
          <div className="mt-3">
            <p className="text-sm">Não deu pra carregar os detalhes agora (a PokéAPI pode estar lenta).</p>
            <button type="button" onClick={() => void detail.refetch()} className="mt-2 rounded-xl bg-[var(--accent)] text-white px-4 py-2 text-sm font-semibold">
              Tentar de novo
            </button>
          </div>
        )}

        {d && (
          <div className="mt-2">
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="mx-auto shrink-0 text-center">
                <img
                  src={shiny ? shinyArtworkUrl(d.id) : artworkUrl(d.id)}
                  alt={`Arte oficial ${shiny ? "shiny " : ""}de ${prettyName(d.name)}`}
                  className="w-44 h-44 object-contain"
                  onError={(ev) => { ev.currentTarget.src = spriteUrl(d.id); }}
                />
                <button
                  type="button"
                  onClick={() => setShiny((v) => !v)}
                  aria-pressed={shiny}
                  className="rounded-full glass-chip px-3 py-1.5 text-xs font-semibold"
                >
                  {shiny ? "✨ Ver normal" : "✨ Ver shiny"}
                </button>
                <img
                  src={spriteUrl(d.id)}
                  alt={`Sprite de ${prettyName(d.name)} nos jogos`}
                  className="w-20 h-20 object-contain mx-auto mt-1"
                  onError={(ev) => { ev.currentTarget.style.visibility = "hidden"; }}
                />
                <p className="text-[11px] text-[var(--dim)] -mt-2">Sprite dos jogos</p>
              </div>
              <div className="flex-1">
                <div className="flex flex-wrap gap-1.5">
                  {d.types.map((t) => (
                    <span key={t} className="rounded-full bg-[var(--accent-soft)] text-[var(--accent)] font-semibold text-xs px-2.5 py-1">
                      {typeName(t)}
                    </span>
                  ))}
                  {d.isLegendary && <span className="rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300 font-semibold text-xs px-2.5 py-1">Lendário</span>}
                  {d.isMythical && <span className="rounded-full bg-fuchsia-500/20 text-fuchsia-700 dark:text-fuchsia-300 font-semibold text-xs px-2.5 py-1">Mítico</span>}
                  {d.isBaby && <span className="rounded-full bg-sky-500/20 text-sky-700 dark:text-sky-300 font-semibold text-xs px-2.5 py-1">Bebê</span>}
                  {d.genus && <span className="text-xs text-[var(--dim)] self-center">{d.genus}</span>}
                </div>
                <p className="text-sm mt-2">{d.flavor || "Sem descrição disponível."}</p>

                <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm mt-3">
                  <div><dt className="text-[var(--dim)] text-xs">Altura</dt><dd className="font-semibold">{d.heightM.toLocaleString("pt-BR")} m</dd></div>
                  <div><dt className="text-[var(--dim)] text-xs">Peso</dt><dd className="font-semibold">{d.weightKg.toLocaleString("pt-BR")} kg</dd></div>
                  {d.generation && <div><dt className="text-[var(--dim)] text-xs">Estreia</dt><dd className="font-semibold">{GEN_PT[d.generation] ?? prettyName(d.generation)}</dd></div>}
                  <div><dt className="text-[var(--dim)] text-xs">Exp. base</dt><dd className="font-semibold">{d.baseExperience || "—"}</dd></div>
                  <div><dt className="text-[var(--dim)] text-xs">Taxa de captura</dt><dd className="font-semibold">{d.captureRate ?? "—"}{d.captureRate != null && <span className="text-[var(--dim)] font-normal"> / 255</span>}</dd></div>
                  <div><dt className="text-[var(--dim)] text-xs">Felicidade base</dt><dd className="font-semibold">{d.baseHappiness ?? "—"}</dd></div>
                  {d.growthRate && <div><dt className="text-[var(--dim)] text-xs">Crescimento</dt><dd className="font-semibold">{GROWTH_PT[d.growthRate] ?? prettyName(d.growthRate)}</dd></div>}
                  {d.habitat && <div><dt className="text-[var(--dim)] text-xs">Habitat</dt><dd className="font-semibold">{HABITAT_PT[d.habitat] ?? prettyName(d.habitat)}</dd></div>}
                  <div>
                    <dt className="text-[var(--dim)] text-xs">Gênero</dt>
                    <dd className="font-semibold">
                      {femalePct == null ? "Sem gênero" : `♂ ${(100 - femalePct).toLocaleString("pt-BR")}% · ♀ ${femalePct.toLocaleString("pt-BR")}%`}
                    </dd>
                  </div>
                  <div><dt className="text-[var(--dim)] text-xs">Ciclos pra chocar ovo</dt><dd className="font-semibold">{d.hatchCounter || "—"}</dd></div>
                  {d.eggGroups.length > 0 && (
                    <div className="col-span-2">
                      <dt className="text-[var(--dim)] text-xs">Grupos de ovos</dt>
                      <dd className="font-semibold">{d.eggGroups.map((g) => EGG_PT[g] ?? prettyName(g)).join(", ")}</dd>
                    </div>
                  )}
                </dl>
              </div>
            </div>

            <h3 className="font-display font-bold mt-5">Habilidades</h3>
            <ul className="mt-2 flex flex-col gap-2">
              {d.abilities.map((a) => (
                <li key={a.name} className="glass-card rounded-2xl px-3 py-2">
                  <p className="text-sm font-bold">
                    {prettyName(a.name)}
                    {a.hidden && <span className="ml-2 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] text-[11px] font-semibold px-2 py-0.5">Oculta</span>}
                  </p>
                  {a.effect && <p className="text-sm text-[var(--dim)] mt-0.5">{a.effect}</p>}
                </li>
              ))}
            </ul>

            {(weaknesses.length > 0 || resistances.length > 0 || immunities.length > 0) && (
              <>
                <h3 className="font-display font-bold mt-5">Fraquezas e resistências</h3>
                <p className="text-xs text-[var(--dim)]">Dano que {prettyName(d.name)} recebe de cada tipo, somando os tipos dele.</p>
                {weaknesses.length > 0 && (
                  <div className="mt-2">
                    <p className="text-xs font-bold text-[var(--dim)]">FRAQUEZAS</p>
                    <div className="flex flex-wrap gap-1.5 mt-1">
                      {weaknesses.map((e) => (
                        <span key={e.type} className="rounded-full bg-red-500/15 text-red-700 dark:text-red-300 font-semibold text-xs px-2.5 py-1">
                          {typeName(e.type)} ×{e.multiplier.toLocaleString("pt-BR")}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                {resistances.length > 0 && (
                  <div className="mt-2">
                    <p className="text-xs font-bold text-[var(--dim)]">RESISTÊNCIAS</p>
                    <div className="flex flex-wrap gap-1.5 mt-1">
                      {resistances.map((e) => (
                        <span key={e.type} className="rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold text-xs px-2.5 py-1">
                          {typeName(e.type)} ×{e.multiplier.toLocaleString("pt-BR")}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                {immunities.length > 0 && (
                  <div className="mt-2">
                    <p className="text-xs font-bold text-[var(--dim)]">IMUNIDADES</p>
                    <div className="flex flex-wrap gap-1.5 mt-1">
                      {immunities.map((e) => (
                        <span key={e.type} className="rounded-full bg-sky-500/15 text-sky-700 dark:text-sky-300 font-semibold text-xs px-2.5 py-1">
                          {typeName(e.type)} ×0
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}

            <h3 className="font-display font-bold mt-5">Atributos base <span className="text-sm text-[var(--dim)] font-sans font-normal">· Total {statTotal}</span></h3>
            <ul className="mt-2 flex flex-col gap-1.5">
              {d.stats.map((s) => (
                <li key={s.name} className="flex items-center gap-2 text-sm">
                  <span className="w-20 shrink-0">{STAT_PT[s.name] ?? s.name}</span>
                  <span className="w-8 font-bold">{s.value}</span>
                  <span className="flex-1 h-2.5 rounded-full bg-[var(--surface2)] overflow-hidden">
                    <span className="block h-full bg-[var(--accent)]" style={{ width: `${Math.min(100, (s.value / 255) * 100)}%` }} />
                  </span>
                </li>
              ))}
            </ul>

            {d.evolution.length > 1 && (
              <>
                <h3 className="font-display font-bold mt-5">Linha evolutiva</h3>
                <p className="text-xs text-[var(--dim)]">Toque num Pokémon da linha pra ver as informações dele.</p>
                <div className="flex flex-wrap items-stretch gap-2 mt-2">
                  {d.evolution.map((e) => (
                    <div key={`${e.id}-${e.name}`} className="flex items-center gap-2">
                      {e.depth > 0 && <span aria-hidden className="text-[var(--dim)] font-bold">›</span>}
                      <button
                        type="button"
                        onClick={() => onSelect(e.id)}
                        aria-label={`Ver detalhes de ${prettyName(e.name)}`}
                        className={`glass-card rounded-2xl p-2 w-28 text-center ${e.id === d.id ? "ring-2 ring-[var(--accent)]" : ""}`}
                      >
                        <img
                          src={artworkUrl(e.id)}
                          alt={`Arte oficial de ${prettyName(e.name)}`}
                          loading="lazy"
                          className="w-16 h-16 object-contain mx-auto"
                          onError={(ev) => { ev.currentTarget.src = spriteUrl(e.id); }}
                        />
                        <span className="block font-display font-bold text-sm leading-tight">{prettyName(e.name)}</span>
                        <span className="block text-[11px] text-[var(--dim)] mt-0.5">{evoCondition(e)}</span>
                      </button>
                    </div>
                  ))}
                </div>
              </>
            )}

            {otherVarieties.length > 0 && (
              <>
                <h3 className="font-display font-bold mt-5">Formas e variantes</h3>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {otherVarieties.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => onSelect(v.id)}
                      className="rounded-full glass-chip px-3 py-1.5 text-xs font-semibold"
                    >
                      {prettyName(v.name)}
                    </button>
                  ))}
                </div>
              </>
            )}

            <h3 className="font-display font-bold mt-5">Golpes <span className="text-sm text-[var(--dim)] font-sans font-normal">· {d.moves.length} no total</span></h3>
            {levelMoves.length > 0 && (
              <>
                <p className="text-xs font-bold text-[var(--dim)] mt-2">POR NÍVEL</p>
                <ul className="mt-1 grid grid-cols-1 sm:grid-cols-2 gap-x-4">
                  {levelMoves.map((m) => (
                    <li key={m.name} className="flex items-center gap-2 text-sm py-1 border-b border-[var(--border)]">
                      <span className="w-14 shrink-0 text-[var(--dim)]">{m.level <= 1 ? "Início" : `Nv. ${m.level}`}</span>
                      <span className="font-semibold">{prettyName(m.name)}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {otherMoves.length > 0 && (
              <>
                <p className="text-xs font-bold text-[var(--dim)] mt-3">TM, OVO, TUTOR E OUTROS</p>
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {visibleOtherMoves.map((m) => (
                    <span key={m.name} className="rounded-full glass-chip px-2.5 py-1 text-xs font-semibold">{prettyName(m.name)}</span>
                  ))}
                </div>
                {otherMoves.length > 40 && (
                  <button type="button" onClick={() => setShowAllMoves((v) => !v)} className="mt-2 text-sm font-semibold text-[var(--accent)]">
                    {showAllMoves ? "Mostrar menos" : `Ver todos os ${otherMoves.length} golpes`}
                  </button>
                )}
              </>
            )}
            {d.moves.length === 0 && <p className="text-sm text-[var(--dim)] mt-1">A PokéAPI não lista golpes pra esta forma.</p>}

            <h3 className="font-display font-bold mt-5">Onde encontrar</h3>
            {d.locations.length > 0 ? (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {d.locations.map((loc) => (
                  <span key={loc} className="rounded-full glass-chip px-2.5 py-1 text-xs font-semibold">{prettyName(loc)}</span>
                ))}
              </div>
            ) : (
              <p className="text-sm text-[var(--dim)] mt-1">A PokéAPI não registra encontros selvagens pra ele — geralmente é obtido por evolução, troca, evento ou presente nos jogos.</p>
            )}

            {d.heldItems.length > 0 && (
              <>
                <h3 className="font-display font-bold mt-5">Itens que pode segurar na natureza</h3>
                <p className="text-sm mt-1">{d.heldItems.map(prettyName).join(", ")}</p>
              </>
            )}

            <h3 className="font-display font-bold mt-5">Calculadora de IVs e EVs</h3>
            <p className="text-xs text-[var(--dim)]">Natureza neutra. Ajuste o nível, os IVs (0–31) e os EVs (0–252) pra ver o atributo final.</p>
            <label className="flex items-center gap-3 mt-3 text-sm font-semibold">
              Nível
              <input
                type="number"
                aria-label="Nível do Pokémon"
                min={1}
                max={100}
                value={level}
                onChange={(e) => setLevel(Math.min(100, Math.max(1, Number(e.target.value) || 1)))}
                className="w-20 rounded-lg glass-input px-2 py-1.5"
              />
            </label>
            <div className="overflow-x-auto mt-3">
              <table className="w-full text-sm min-w-[430px]">
                <thead>
                  <tr className="text-left text-[var(--dim)]">
                    <th className="py-1 pr-2">Atributo</th>
                    <th className="py-1 pr-2">IV</th>
                    <th className="py-1 pr-2">EV</th>
                    <th className="py-1">Final</th>
                  </tr>
                </thead>
                <tbody>
                  {d.stats.map((s) => (
                    <tr key={s.name} className="border-t border-[var(--border)]">
                      <td className="py-1.5 pr-2">{STAT_PT[s.name] ?? s.name}</td>
                      <td className="py-1.5 pr-2">
                        <input
                          type="number"
                          aria-label={`IV de ${STAT_PT[s.name] ?? s.name}`}
                          min={0}
                          max={31}
                          value={ivs[s.name] ?? 31}
                          onChange={(e) => setIvs((v) => ({ ...v, [s.name]: Math.min(31, Math.max(0, Number(e.target.value) || 0)) }))}
                          className="w-16 rounded-lg glass-input px-2 py-1"
                        />
                      </td>
                      <td className="py-1.5 pr-2">
                        <input
                          type="number"
                          aria-label={`EV de ${STAT_PT[s.name] ?? s.name}`}
                          min={0}
                          max={252}
                          step={4}
                          value={evs[s.name] ?? 0}
                          onChange={(e) => setEvs((v) => ({ ...v, [s.name]: Math.min(252, Math.max(0, Number(e.target.value) || 0)) }))}
                          className="w-16 rounded-lg glass-input px-2 py-1"
                        />
                      </td>
                      <td className="py-1.5 font-bold">{calcStat(s.value, s.name)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-[11px] text-[var(--dim)] mt-4">Dados da PokéAPI (pokeapi.co).</p>
          </div>
        )}
      </div>
    </div>
  );
}
