import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { api } from "../lib";
import { isSpecialRarity, rarityInfo, specialRank, tcgTypePt, type PickedCard } from "../tcgp";

// ---------- Catálogo do Pokémon TCG Pocket por coleção ----------
// As 27 coleções do catálogo do Pokémon GO Hub (pocket.pokemongohub.net),
// cada uma com as suas próprias cartas — TODAS elas, incluindo as
// especiais que ficam depois das numeradas: as douradas de Coroa (as
// mais raras do jogo), as imersivas de 3 estrelas, as shiny e as de arte
// completa. Pra não pesar, o catálogo carrega uma coleção por vez e as
// fotos oficiais entram com lazy loading, 60 por vez. Tocar numa carta
// abre a ficha dela — e, se ela for trocável no jogo, já dá pra anunciar
// a troca direto pro quadro de trocas de cartas.

const PAGE = 60;

/** Endereço do catálogo do Pokémon GO Hub (o site que o usuário pediu). */
const GO_HUB_CARDS_URL = "https://pocket.pokemongohub.net/en/cards";

/** Selo pequeno e discreto no canto da carta, só pras especiais. */
function SpecialCornerBadge({ rarity }: { rarity: string }) {
  const info = rarityInfo(rarity);
  const gold = rarity === "crown";
  return (
    <span
      aria-hidden
      title={info.label}
      className={`absolute top-1.5 right-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-black leading-none ${
        gold
          ? "bg-gradient-to-r from-amber-300 to-yellow-500 text-amber-950"
          : "bg-[var(--accent)] text-white"
      }`}
    >
      {info.symbol}
    </span>
  );
}

export function TcgPocketView({ onAnnounce }: { onAnnounce: (side: "want" | "have", card: PickedCard) => void }) {
  const [setId, setSetId] = useState<string | null>(null);
  const [cardId, setCardId] = useState<string | null>(null);

  const sets = useQuery({
    queryKey: ["tcgp-sets"],
    queryFn: () => api.getTcgPocketSets({}),
    staleTime: 1000 * 60 * 60,
  });

  return (
    <div>
      {!setId && (
        <>
          <section className="glass-hero rounded-[28px] p-5 text-white">
            <div className="relative z-[1]">
              <h2 className="font-display font-bold text-2xl leading-tight">Todas as coleções, carta por carta</h2>
              <p className="text-sm text-[#b9c9e4] mt-1 max-w-xl">
                Abra uma coleção e veja todas as cartas dela, com a foto oficial de cada uma — incluindo as
                especiais: douradas de Coroa, imersivas de 3 estrelas e shiny.
              </p>
              <a
                href={GO_HUB_CARDS_URL}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full glass-chip-on-dark px-3 py-1.5 text-xs font-bold mt-3"
              >
                🔗 Abrir o catálogo no Pokémon GO Hub
              </a>
            </div>
          </section>

          {sets.isError && (
            <div className="glass-card rounded-[22px] p-4 mt-4">
              <p className="text-sm">O catálogo não carregou agora. A base de cartas pode estar fora do ar por um instante.</p>
              <button type="button" onClick={() => void sets.refetch()} className="mt-2 rounded-xl bg-[var(--accent)] text-white px-4 py-2 text-sm font-semibold">
                Tentar de novo
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mt-5">
            {(sets.data?.sets ?? []).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSetId(s.id)}
                aria-label={`Abrir a coleção ${s.namePt || s.name}: ${s.total} cartas`}
                className="glass-card rounded-[22px] p-4 text-left flex flex-col gap-2"
              >
                <span className="flex items-center justify-center h-24 rounded-2xl bg-white/50 dark:bg-white/10 px-3">
                  {s.logo ? (
                    <img src={s.logo} alt={`Logo oficial da coleção ${s.name}`} className="max-h-20 max-w-full object-contain" loading="lazy" />
                  ) : (
                    <span className="font-display font-bold text-lg text-center leading-tight">{s.name}</span>
                  )}
                </span>
                <span className="font-display font-bold leading-tight">{s.namePt || s.name}</span>
                <span className="text-xs text-[var(--dim)]">{s.total} cartas</span>
              </button>
            ))}
          </div>

          <p className="text-xs text-[var(--dim)] mt-6 leading-relaxed">
            Lista de coleções do <strong>Pokémon GO Hub</strong>; fotos oficiais das cartas da{" "}
            <strong>TCGdex</strong> e do <strong>Serebii.net</strong>.
          </p>
        </>
      )}

      {setId && (
        <SetDetail setId={setId} onBack={() => setSetId(null)} onOpenCard={(id) => setCardId(id)} />
      )}

      {cardId && (
        <CardSheet cardId={cardId} onClose={() => setCardId(null)} onAnnounce={onAnnounce} />
      )}
    </div>
  );
}

const RARITY_FILTERS: { id: string; label: string; match: (rarity: string) => boolean }[] = [
  { id: "all", label: "Todas", match: () => true },
  { id: "special", label: "⭐ Especiais", match: (r) => isSpecialRarity(r) },
  { id: "crown", label: "👑 Douradas", match: (r) => r === "crown" },
  { id: "star3", label: "★★★ Imersivas", match: (r) => r === "star3" },
  { id: "shiny", label: "✦ Shiny", match: (r) => r === "shiny1" || r === "shiny2" },
  { id: "star2", label: "★★ 2 estrelas", match: (r) => r === "star2" },
  { id: "star1", label: "★ 1 estrela", match: (r) => r === "star1" },
  { id: "diamond", label: "◆ Diamantes", match: (r) => r.startsWith("diamond") },
  { id: "none", label: "Promocionais", match: (r) => r === "none" },
];

function SetDetail({ setId, onBack, onOpenCard }: { setId: string; onBack: () => void; onOpenCard: (id: string) => void }) {
  const [search, setSearch] = useState("");
  const [visible, setVisible] = useState(PAGE);
  const [rarityFilter, setRarityFilter] = useState("all");
  const [specialsFirst, setSpecialsFirst] = useState(false);
  const set = useQuery({
    queryKey: ["tcgp-set", setId],
    queryFn: () => api.getTcgPocketSet({ setId }),
    staleTime: 1000 * 60 * 60,
  });
  const d = set.data;
  const q = search.trim().toLowerCase();
  const filter = RARITY_FILTERS.find((f) => f.id === rarityFilter) ?? RARITY_FILTERS[0]!;
  const allCards = d?.cards ?? [];
  let cards = allCards.filter(
    (c) =>
      filter.match(c.rarity) &&
      (!q || c.name.toLowerCase().includes(q) || c.localId.includes(q.padStart(3, "0")) || c.localId === q),
  );
  if (specialsFirst) {
    cards = [...cards].sort(
      (a, b) => specialRank(a.rarity) - specialRank(b.rarity) || Number(a.localId) - Number(b.localId),
    );
  }
  const shown = cards.slice(0, visible);

  return (
    <div>
      <button type="button" onClick={onBack} className="rounded-full glass-chip px-4 py-2 text-sm font-semibold">
        ← Todas as coleções
      </button>

      {set.isPending && <p className="text-[var(--dim)] mt-4">Carregando as cartas da coleção…</p>}
      {set.isError && (
        <div className="glass-card rounded-[22px] p-4 mt-4">
          <p className="text-sm">As cartas dessa coleção não carregaram agora.</p>
          <button type="button" onClick={() => void set.refetch()} className="mt-2 rounded-xl bg-[var(--accent)] text-white px-4 py-2 text-sm font-semibold">
            Tentar de novo
          </button>
        </div>
      )}

      {d && (
        <>
          <section className="glass-card rounded-[22px] p-5 mt-4">
            <div className="flex flex-wrap items-center gap-4">
              {d.logo && (
                <span className="flex items-center justify-center rounded-2xl bg-white/50 dark:bg-white/10 px-3 py-2">
                  <img src={d.logo} alt={`Logo oficial da coleção ${d.name}`} className="h-14 max-w-[180px] object-contain" />
                </span>
              )}
              <div className="min-w-0">
                <h2 className="font-display font-bold text-xl leading-tight">{d.namePt || d.name}</h2>
                <p className="text-sm text-[var(--dim)]">{d.total} cartas</p>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 mt-4">
              <label htmlFor="tcgp-card-search" className="sr-only">Buscar carta nesta coleção</label>
              <input
                id="tcgp-card-search"
                type="search"
                value={search}
                onChange={(e) => { setSearch(e.target.value); setVisible(PAGE); }}
                placeholder="Buscar carta pelo nome ou número…"
                className="rounded-full glass-input px-4 py-2 w-full sm:w-64 shrink-0"
              />
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por raridade">
                {RARITY_FILTERS.map((f) => {
                  if (f.id !== "all" && !allCards.some((c) => f.match(c.rarity))) return null;
                  const active = rarityFilter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => { setRarityFilter(f.id); setVisible(PAGE); }}
                      aria-pressed={active}
                      className={`rounded-full px-3 py-1.5 text-xs font-bold ${active ? "glass-primary" : "glass-chip"}`}
                    >
                      {f.label}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => { setSpecialsFirst((v) => !v); setVisible(PAGE); }}
                  aria-pressed={specialsFirst}
                  className={`rounded-full px-3 py-1.5 text-xs font-bold ${specialsFirst ? "glass-primary" : "glass-chip"}`}
                >
                  👑 Especiais primeiro
                </button>
              </div>
            </div>
          </section>

          {cards.length === 0 && (
            <div className="glass-card rounded-[22px] p-5 mt-5 text-center">
              <p className="font-display font-bold text-lg">Nenhuma carta encontrada</p>
              <p className="text-sm text-[var(--dim)] mt-1">Tente outro nome ou o número da carta (ex.: 025).</p>
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 mt-5">
            {shown.map((c) => {
              const special = isSpecialRarity(c.rarity);
              const info = rarityInfo(c.rarity);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onOpenCard(c.id)}
                  aria-label={`Ver a ficha da carta ${c.name}, número ${c.localId} da coleção ${d.name}, raridade ${info.label}`}
                  className="glass-card rounded-2xl p-2.5 text-left"
                >
                  <span className="relative block">
                    <img
                      src={c.image}
                      alt={`Foto oficial da carta ${c.name}`}
                      className="w-full aspect-[5/7] object-contain rounded-lg"
                      loading="lazy"
                    />
                    {special && <SpecialCornerBadge rarity={c.rarity} />}
                  </span>
                  <span className="block text-sm font-bold leading-tight mt-2 truncate">{c.name}</span>
                  <span className="block text-xs text-[var(--dim)] mt-0.5">
                    <span aria-hidden>{info.symbol}</span> {info.label}
                  </span>
                </button>
              );
            })}
          </div>

          {visible < cards.length && (
            <button
              type="button"
              onClick={() => setVisible((v) => v + PAGE)}
              className="rounded-2xl glass-primary font-display font-bold px-5 py-3 mt-5 w-full sm:w-auto"
            >
              Mostrar mais cartas
            </button>
          )}
        </>
      )}
    </div>
  );
}

function CardSheet({
  cardId,
  onClose,
  onAnnounce,
}: {
  cardId: string;
  onClose: () => void;
  onAnnounce: (side: "want" | "have", card: PickedCard) => void;
}) {
  const detail = useQuery({
    queryKey: ["tcgp-card", cardId],
    queryFn: () => api.getTcgPocketCard({ cardId }),
    staleTime: 1000 * 60 * 60,
  });
  const d = detail.data;

  useEffect(() => {
    function onKey(ev: KeyboardEvent) { if (ev.key === "Escape") onClose(); }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const info = d ? rarityInfo(d.rarity) : null;

  return (
    <div
      className="fixed inset-0 z-40 glass-scrim flex items-end sm:items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-label={d ? `Ficha da carta ${d.name}` : "Ficha da carta"}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="glass-panel w-full sm:max-w-2xl max-h-[88dvh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] p-5 pb-safe">
        <div className="flex items-start gap-3">
          <h2 className="font-display font-bold text-xl leading-tight">
            {d ? d.name : "Carregando a carta…"}
          </h2>
          <button type="button" onClick={onClose} aria-label="Fechar a ficha da carta" className="ml-auto text-[var(--dim)] px-2 text-xl shrink-0">✕</button>
        </div>

        {detail.isPending && <p className="text-[var(--dim)] mt-3">Buscando os detalhes da carta…</p>}
        {detail.isError && (
          <div className="mt-3">
            <p className="text-sm">A ficha dessa carta não carregou agora.</p>
            <button type="button" onClick={() => void detail.refetch()} className="mt-2 rounded-xl bg-[var(--accent)] text-white px-4 py-2 text-sm font-semibold">
              Tentar de novo
            </button>
          </div>
        )}

        {d && info && (
          <div className="flex flex-col sm:flex-row gap-4 mt-3">
            <img
              src={d.imageFull}
              alt={`Foto oficial da carta ${d.name} em alta qualidade`}
              className={`w-56 max-w-full aspect-[5/7] object-contain rounded-2xl mx-auto sm:mx-0 shrink-0 ${
                d.rarity === "crown" ? "ring-2 ring-amber-400 shadow-[0_14px_36px_rgba(245,197,66,0.4)]" : ""
              }`}
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap gap-1.5">
                <span className="rounded-full glass-chip px-2.5 py-1 text-xs font-bold">
                  <span aria-hidden>{info.symbol}</span> {info.label}
                </span>
                <span className="rounded-full glass-chip px-2.5 py-1 text-xs font-semibold">
                  {d.setName} · Nº {d.localId}
                </span>
                {d.hp !== null && (
                  <span className="rounded-full glass-chip px-2.5 py-1 text-xs font-semibold">{d.hp} HP</span>
                )}
                {d.types.map((t) => (
                  <span key={t} className="rounded-full glass-chip px-2.5 py-1 text-xs font-semibold">{tcgTypePt(t)}</span>
                ))}
                {d.stage && (
                  <span className="rounded-full glass-chip px-2.5 py-1 text-xs font-semibold">{d.stage === "Basic" ? "Básico" : d.stage}</span>
                )}
              </div>

              {isSpecialRarity(d.rarity) && info.chase && (
                <p className="text-xs font-bold mt-3 rounded-2xl px-3 py-2 bg-amber-100/80 text-amber-900 dark:bg-amber-400/15 dark:text-amber-200" role="status">
                  {d.rarity === "crown" ? "👑 CARTA DOURADA — " : "⭐ CARTA ESPECIAL — "}
                  {info.chase}
                  {info.packPoints ? ` Dá pra fabricar com ${info.packPoints.toLocaleString("pt-BR")} Pack Points.` : ""}
                </p>
              )}

              {d.tradable ? (
                <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300 mt-3" role="status">
                  ✔ Esta carta PODE ser trocada no TCG Pocket
                  {info.shinedust && info.shinedust > 0
                    ? ` — a troca custa ${info.shinedust.toLocaleString("pt-BR")} de Pó Brilhante pra cada lado.`
                    : " — a troca não custa Pó Brilhante."}
                </p>
              ) : (
                <p className="text-xs font-bold text-red-600 dark:text-red-400 mt-3" role="status">
                  ✖ Esta carta NÃO pode ser trocada no TCG Pocket (promocional, imersiva de 3 estrelas e Coroa nunca entram em troca).
                </p>
              )}

              {d.abilities.map((a) => (
                <div key={a.name} className="mt-3">
                  <p className="text-sm font-display font-bold">Habilidade: {a.name}</p>
                  {a.effect && <p className="text-sm text-[var(--dim)] leading-relaxed">{a.effect}</p>}
                </div>
              ))}
              {d.attacks.map((a) => (
                <div key={a.name} className="mt-3">
                  <p className="text-sm font-display font-bold">
                    {a.name}
                    {a.damage ? <span className="text-[var(--accent)]"> · {a.damage} de dano</span> : ""}
                  </p>
                  <p className="text-xs text-[var(--dim)]">
                    Custo: {a.cost.length > 0 ? a.cost.map(tcgTypePt).join(", ") : "—"}
                  </p>
                  {a.effect && <p className="text-sm text-[var(--dim)] leading-relaxed">{a.effect}</p>}
                </div>
              ))}
              {d.category !== "Pokemon" && d.description && (
                <p className="text-sm text-[var(--dim)] leading-relaxed mt-3">{d.description}</p>
              )}
              {d.category === "Pokemon" && d.description && (
                <p className="text-sm italic text-[var(--dim)] leading-relaxed mt-3">“{d.description}”</p>
              )}

              <dl className="grid grid-cols-2 gap-x-4 gap-y-1 mt-3 text-sm">
                {d.weaknesses.length > 0 && (
                  <>
                    <dt className="text-[var(--dim)]">Fraqueza</dt>
                    <dd className="font-semibold">{d.weaknesses.map((w) => `${tcgTypePt(w.type)} ${w.value}`).join(", ")}</dd>
                  </>
                )}
                {d.retreat !== null && (
                  <>
                    <dt className="text-[var(--dim)]">Custo de recuo</dt>
                    <dd className="font-semibold">{d.retreat === 0 ? "Grátis" : "⭐".repeat(Math.min(d.retreat, 4)) + ` (${d.retreat})`}</dd>
                  </>
                )}
                {d.illustrator && (
                  <>
                    <dt className="text-[var(--dim)]">Ilustrador</dt>
                    <dd className="font-semibold">{d.illustrator}</dd>
                  </>
                )}
              </dl>

              {d.tradable && (
                <div className="flex flex-wrap gap-2 mt-4">
                  <button
                    type="button"
                    onClick={() => onAnnounce("want", { id: d.id, localId: d.localId, name: d.name, image: d.image, setId: d.setId, setName: d.setName, rarity: d.rarity })}
                    className="rounded-xl glass-primary font-display font-bold px-4 py-2.5 text-sm"
                  >
                    🔎 Quero esta carta
                  </button>
                  <button
                    type="button"
                    onClick={() => onAnnounce("have", { id: d.id, localId: d.localId, name: d.name, image: d.image, setId: d.setId, setName: d.setName, rarity: d.rarity })}
                    className="rounded-xl glass-chip font-display font-bold px-4 py-2.5 text-sm"
                  >
                    🎁 Tenho esta pra trocar
                  </button>
                </div>
              )}
              <p className="text-[11px] text-[var(--dim)] mt-3">
                Os botões levam pro quadro de trocas de cartas já com esta carta escolhida — lá você completa o anúncio.
              </p>
              <p className="text-[11px] text-[var(--dim)] mt-2">
                Foto oficial: {d.source === "serebii" ? "Serebii.net — a fonte de dados de cartas do Pokémon GO Hub" : "TCGdex"} ·{" "}
                <a href={GO_HUB_CARDS_URL} target="_blank" rel="noreferrer" className="underline font-semibold">
                  Ver esta coleção no Pokémon GO Hub
                </a>
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
