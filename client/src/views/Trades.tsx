import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Avatar, RoleBadge } from "../components/Avatar";
import { api, artworkUrl, FIELDS, formatWhen, prettyName, type PublicUser } from "../lib";
import { TcgTradesView, type CardTradePrefill } from "./TcgTrades";

export type { CardTradePrefill };

// ---------- Quadro de trocas (sem chat) ----------
// Cada oferta diz: QUERO este Pokémon / TENHO este pra oferecer.
// Não existe conversa dentro do app: quem se interessa copia o código de
// amigo do autor (perfil dele) e combina a troca no próprio jogo.

export const TRADE_PLATFORMS = [
  { id: "qualquer", label: "Qualquer uma" },
  { id: "home", label: "Pokémon HOME" },
  { id: "switch", label: "Nintendo Switch" },
  { id: "champions", label: "Pokémon Champions" },
  { id: "3ds", label: "Nintendo 3DS" },
  { id: "tcg_pocket", label: "TCG Pocket" },
] as const;

type PlatformId = (typeof TRADE_PLATFORMS)[number]["id"];

function platformLabel(id: string): string {
  return TRADE_PLATFORMS.find((p) => p.id === id)?.label ?? "Qualquer uma";
}

type Offer = {
  id: number;
  wantPokemonId: number;
  wantPokemonName: string;
  havePokemonId: number;
  havePokemonName: string;
  platform: string;
  note: string;
  status: "aberta" | "concluida" | "cancelada";
  createdAt: string;
  author: PublicUser;
  isMine: boolean;
};

type Picked = { id: number; name: string };

function PokemonPicker({
  label,
  hint,
  picked,
  onPick,
  onClear,
}: {
  label: string;
  hint: string;
  picked: Picked | null;
  onPick: (p: Picked) => void;
  onClear: () => void;
}) {
  const [search, setSearch] = useState("");
  const dexQueries = useQueries({
    queries: [1, 2, 3, 4, 5, 6, 7, 8, 9].map((gen) => ({
      queryKey: ["dex", gen],
      queryFn: () => api.getPokedex({ gen }),
      staleTime: 1000 * 60 * 60,
    })),
  });
  const entries = dexQueries.flatMap((q) => q.data?.entries ?? []);
  const q = search.trim().toLowerCase().replace(/\s+/g, "-");
  const results = q
    ? entries.filter((e) => e.name.includes(q) || String(e.id) === search.trim()).slice(0, 6)
    : [];
  const loading = dexQueries.some((x) => x.isPending);

  return (
    <fieldset className="rounded-2xl glass-card p-3">
      <legend className="text-sm font-display font-bold px-1">{label}</legend>
      <p className="text-xs text-[var(--dim)]">{hint}</p>
      {picked ? (
        <div className="flex items-center gap-3 mt-2 rounded-2xl glass-chip px-3 py-2">
          <img src={artworkUrl(picked.id)} alt={`Arte oficial de ${picked.name}`} className="w-14 h-14 object-contain shrink-0" />
          <div className="min-w-0">
            <p className="font-display font-bold leading-tight">{picked.name}</p>
            <p className="text-xs text-[var(--dim)]">Nº {picked.id}</p>
          </div>
          <button
            type="button"
            onClick={() => { onClear(); setSearch(""); }}
            aria-label={`Trocar o Pokémon escolhido em ${label}`}
            className="ml-auto rounded-full glass-chip px-3 py-1.5 text-xs font-semibold shrink-0"
          >
            Trocar
          </button>
        </div>
      ) : (
        <>
          <label htmlFor={`trade-pick-${label}`} className="sr-only">{`Buscar Pokémon: ${label}`}</label>
          <input
            id={`trade-pick-${label}`}
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar Pokémon… (ex.: blastoise)"
            className="rounded-xl glass-input px-3 py-2 mt-2 w-full"
          />
          {search.trim() && (
            <div className="flex flex-col gap-1.5 mt-2">
              {results.length > 0 ? results.map((e) => (
                <button
                  key={e.id}
                  type="button"
                  onClick={() => onPick({ id: e.id, name: prettyName(e.name) })}
                  aria-label={`Escolher ${prettyName(e.name)} em ${label}`}
                  className="flex items-center gap-3 rounded-2xl glass-card px-3 py-2 text-left"
                >
                  <img src={artworkUrl(e.id)} alt="" className="w-10 h-10 object-contain shrink-0" loading="lazy" />
                  <span className="text-sm font-semibold">{prettyName(e.name)}</span>
                  <span className="ml-auto text-xs text-[var(--dim)]">Nº {e.id}</span>
                </button>
              )) : (
                <p className="text-xs text-[var(--dim)]">{loading ? "Carregando a Pokédex…" : "Nenhum Pokémon encontrado com essa busca."}</p>
              )}
            </div>
          )}
        </>
      )}
    </fieldset>
  );
}

export function FriendCodes({ author, highlight }: { author: PublicUser; highlight: string }) {
  const codes: { key: string; label: string; value: string }[] = [
    { key: "switch", label: "Nintendo Switch", value: author.switchCode },
    { key: "home", label: "Pokémon HOME", value: author.homeId },
    { key: "champions", label: "Pokémon Champions", value: author.championsId },
    { key: "3ds", label: "Nintendo 3DS", value: author.dsCode },
    { key: "tcg_pocket", label: "Pokémon TCG Pocket", value: author.tcgPocketId },
  ].filter((c) => c.value);
  if (codes.length === 0) {
    return (
      <p className="text-xs text-[var(--dim)] mt-3">
        Este treinador ainda não cadastrou códigos de amigo no perfil — sem código, não dá pra adicionar ele no jogo.
      </p>
    );
  }
  return (
    <div className="mt-3">
      <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--accent)]">Adicione pelos códigos de amigo</p>
      <dl className="mt-1.5 flex flex-col gap-1.5">
        {codes.map((c) => (
          <div
            key={c.key}
            className={`flex items-center gap-2 rounded-2xl px-3 py-2 ${c.key === highlight ? "glass-primary" : "glass-card"}`}
          >
            <dt className={`text-xs font-semibold shrink-0 ${c.key === highlight ? "text-white" : "text-[var(--dim)]"}`}>{c.label}</dt>
            <dd className="font-mono text-sm font-semibold ml-auto break-all text-right">{c.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function PokemonSide({ title, id, name, tone }: { title: string; id: number; name: string; tone: "want" | "have" }) {
  return (
    <div className={`flex-1 rounded-2xl px-3 py-2.5 text-center ${tone === "want" ? "bg-[var(--accent-soft)]" : "glass-card"}`}>
      <p className={`text-[11px] font-bold uppercase tracking-wide ${tone === "want" ? "text-[var(--accent)]" : "text-[var(--dim)]"}`}>{title}</p>
      <img src={artworkUrl(id)} alt={`Arte oficial de ${name}`} className="w-20 h-20 object-contain mx-auto mt-1" loading="lazy" />
      <p className="font-display font-bold leading-tight">{name}</p>
      <p className="text-[11px] text-[var(--dim)]">Nº {id}</p>
    </div>
  );
}

function PokemonTradesBoard({ token, me }: { token: string; me: PublicUser }) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"todas" | "minhas" | "combina">("todas");
  const [showForm, setShowForm] = useState(false);
  const [want, setWant] = useState<Picked | null>(null);
  const [have, setHave] = useState<Picked | null>(null);
  const [platform, setPlatform] = useState<PlatformId>("qualquer");
  const [note, setNote] = useState("");
  const [formError, setFormError] = useState("");
  const [actionError, setActionError] = useState("");

  const board = useQuery({
    queryKey: ["trade-offers", token, search],
    queryFn: () => api.listTradeOffers({ token, search: search.trim() || undefined, includeClosed: false, limit: 60 }),
    refetchInterval: 60_000,
  });
  const offers = (board.data?.offers ?? []) as Offer[];

  // Combina comigo: alguém QUER o que eu ofereço, ou TEM o que eu quero,
  // comparando com as minhas ofertas abertas.
  const myOpen = offers.filter((o) => o.isMine && o.status === "aberta");
  const matchesMine = (o: Offer): boolean =>
    !o.isMine &&
    o.status === "aberta" &&
    myOpen.some(
      (m) =>
        m.wantPokemonId === o.havePokemonId ||
        m.havePokemonId === o.wantPokemonId ||
        (m.wantPokemonId === o.havePokemonId && m.havePokemonId === o.wantPokemonId),
    );
  const matchCount = offers.filter(matchesMine).length;

  const visible = useMemo(() => {
    if (filter === "minhas") return offers.filter((o) => o.isMine);
    if (filter === "combina") return offers.filter(matchesMine);
    return offers;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offers, filter, myOpen.length]);

  const invalidate = () => void queryClient.invalidateQueries({ queryKey: ["trade-offers"] });

  const create = useMutation({
    mutationFn: async () => {
      if (!want || !have) throw new Error("Escolha os dois Pokémon: o que você quer e o que você tem pra oferecer.");
      return await api.createTradeOffer({
        token,
        wantPokemonId: want.id,
        wantPokemonName: want.name,
        havePokemonId: have.id,
        havePokemonName: have.name,
        platform,
        note: note.trim() || undefined,
      });
    },
    onSuccess: () => {
      setWant(null);
      setHave(null);
      setNote("");
      setPlatform("qualquer");
      setFormError("");
      setShowForm(false);
      setFilter("minhas");
      invalidate();
    },
    onError: (e) => setFormError(e instanceof Error ? e.message : "Não foi possível publicar a oferta."),
  });

  const setStatus = useMutation({
    mutationFn: async (vars: { offerId: number; status: "aberta" | "concluida" | "cancelada" }) =>
      await api.setTradeOfferStatus({ token, offerId: vars.offerId, status: vars.status }),
    onSuccess: () => { setActionError(""); invalidate(); },
    onError: (e) => setActionError(e instanceof Error ? e.message : "Não foi possível mudar o status da oferta."),
  });

  const remove = useMutation({
    mutationFn: async (offerId: number) => await api.deleteTradeOffer({ token, offerId }),
    onSuccess: () => { setActionError(""); invalidate(); },
    onError: (e) => setActionError(e instanceof Error ? e.message : "Não foi possível apagar a oferta."),
  });

  function submitOffer(ev: FormEvent) {
    ev.preventDefault();
    if (!want) { setFormError("Escolha o Pokémon que você QUER receber."); return; }
    if (!have) { setFormError("Escolha o Pokémon que você TEM pra oferecer em troca."); return; }
    if (want.id === have.id) { setFormError("O Pokémon que você quer e o que você oferece são o mesmo. Escolha dois diferentes."); return; }
    setFormError("");
    create.mutate();
  }

  const myCodesCount = [me.switchCode, me.dsCode, me.homeId, me.championsId, me.tcgPocketId].filter(Boolean).length;

  return (
    <div>
      <section className="glass-hero rounded-[28px] p-5 text-white">
        <div className="relative z-[1]">
          <h2 className="font-display font-bold text-2xl leading-tight">Quadro de trocas</h2>
          <p className="text-sm text-[#b9c9e4] mt-1 max-w-xl">
            Sem chat e sem conversa fiada: você anuncia o Pokémon que <strong className="text-white">quer</strong> e o que{" "}
            <strong className="text-white">tem pra oferecer</strong>. Quem tiver o que você procura te adiciona pelo{" "}
            <strong className="text-white">código de amigo</strong> do seu perfil e vocês trocam no próprio jogo.
          </p>
          <ol className="grid sm:grid-cols-3 gap-2 mt-4 text-sm">
            <li className="rounded-2xl bg-white/10 px-3 py-2.5"><strong>1.</strong> Publique: quero um Blastoise, ofereço um Venusaur.</li>
            <li className="rounded-2xl bg-white/10 px-3 py-2.5"><strong>2.</strong> Quem tem o Blastoise vê sua oferta e copia seu código de amigo.</li>
            <li className="rounded-2xl bg-white/10 px-3 py-2.5"><strong>3.</strong> Vocês se adicionam no HOME/Switch e trocam no jogo. Deu certo? Marque como concluída.</li>
          </ol>
          <div className="flex flex-wrap items-center gap-2 mt-4">
            <button
              type="button"
              onClick={() => setShowForm((v) => !v)}
              aria-expanded={showForm}
              className="rounded-xl glass-primary font-display font-bold px-5 py-3"
            >
              {showForm ? "Fechar o formulário" : "＋ Publicar uma oferta"}
            </button>
            <p className="text-xs text-[#b9c9e4]" role="status">
              {board.data ? `${board.data.openCount} ${board.data.openCount === 1 ? "oferta aberta" : "ofertas abertas"} no quadro` : "Carregando o quadro…"}
              {matchCount > 0 ? ` · ${matchCount} ${matchCount === 1 ? "combina" : "combinam"} com as suas ofertas 🎉` : ""}
            </p>
          </div>
        </div>
      </section>

      {showForm && (
        <form onSubmit={submitOffer} className="glass-card rounded-[22px] p-4 mt-4 flex flex-col gap-3">
          <h3 className="font-display font-bold text-lg">Nova oferta de troca</h3>
          <div className="grid sm:grid-cols-2 gap-3">
            <PokemonPicker label="🔎 Quero este Pokémon" hint="O Pokémon que você está precisando no jogo." picked={want} onPick={setWant} onClear={() => setWant(null)} />
            <PokemonPicker label="🎁 Tenho este pra oferecer" hint="O Pokémon que você entrega em troca." picked={have} onPick={setHave} onClear={() => setHave(null)} />
          </div>

          <fieldset>
            <legend className="text-sm font-semibold">Por onde você prefere trocar?</legend>
            <div className="flex flex-wrap gap-1.5 mt-2" role="group" aria-label="Plataforma preferida pra troca">
              {TRADE_PLATFORMS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={platform === p.id}
                  onClick={() => setPlatform(p.id)}
                  className={`rounded-full px-3 py-2 text-xs font-bold ${platform === p.id ? "glass-primary" : "glass-chip"}`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </fieldset>

          <div>
            <label htmlFor="trade-note" className="text-sm font-semibold">Recado curto (opcional)</label>
            <input
              id="trade-note"
              {...FIELDS.createTradeOffer.note}
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ex.: shiny, nível 100, com a habilidade oculta…"
              className="rounded-2xl glass-input px-4 py-2 mt-1 w-full"
            />
            <p className="text-xs text-[var(--dim)] mt-1">Detalhe nível, shiny, natureza ou o que mais importa — continua sem chat: o recado é só este.</p>
          </div>

          {myCodesCount > 0 ? (
            <p className="text-xs text-[var(--dim)]" role="note">
              📇 Seus códigos de amigo do perfil vão aparecer na oferta pra pessoa te adicionar:{" "}
              {[me.switchCode && `Switch ${me.switchCode}`, me.homeId && `HOME ${me.homeId}`, me.championsId && `Champions ${me.championsId}`, me.dsCode && `3DS ${me.dsCode}`, me.tcgPocketId && `TCG Pocket ${me.tcgPocketId}`].filter(Boolean).join(" · ")}
            </p>
          ) : (
            <p className="text-xs rounded-xl bg-[var(--accent-soft)] px-3 py-2" role="alert">
              ⚠️ Você ainda não cadastrou nenhum código de amigo: sem ele, ninguém consegue te adicionar pra trocar.
              Cadastre no seu perfil (toque na sua foto/nome no topo → Conta → Códigos de amigo) — a oferta pode ser publicada, mas vai aparecer sem código.
            </p>
          )}

          {formError && <p role="alert" className="text-sm text-red-600">{formError}</p>}
          <button type="submit" disabled={create.isPending} className="rounded-2xl glass-primary font-display font-bold py-3 disabled:opacity-60">
            {create.isPending ? "Publicando…" : "Publicar no quadro"}
          </button>
        </form>
      )}

      <div className="flex flex-col sm:flex-row gap-2 mt-5">
        <div className="flex gap-1 rounded-full glass-seg-track p-1 self-start" role="group" aria-label="Filtrar o quadro de trocas">
          {([
            ["todas", "Todas"],
            ["minhas", "Minhas ofertas"],
            ["combina", `Combina comigo${matchCount > 0 ? ` (${matchCount})` : ""}`],
          ] as ["todas" | "minhas" | "combina", string][]).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={filter === id}
              onClick={() => setFilter(id)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${filter === id ? "glass-seg-active" : "text-[var(--dim)]"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <label htmlFor="trade-search" className="sr-only">Buscar no quadro por Pokémon ou treinador</label>
        <input
          id="trade-search"
          {...FIELDS.listTradeOffers.search}
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por Pokémon ou treinador… (ex.: blastoise)"
          className="rounded-2xl glass-input px-4 py-2 flex-1"
        />
      </div>

      {actionError && <p role="alert" className="text-sm text-red-600 mt-3">{actionError}</p>}

      {board.isPending && <p className="text-[var(--dim)] mt-4">Carregando o quadro de trocas…</p>}
      {board.isError && (
        <div className="glass-card rounded-[22px] p-4 mt-4">
          <p className="text-sm">O quadro não carregou agora.</p>
          <button type="button" onClick={() => void board.refetch()} className="mt-2 rounded-xl bg-[var(--accent)] text-white px-4 py-2 text-sm font-semibold">
            Tentar de novo
          </button>
        </div>
      )}

      {board.data && visible.length === 0 && (
        <div className="glass-card rounded-[22px] p-5 mt-4 text-center">
          <p className="text-3xl" aria-hidden>🔄</p>
          <p className="font-display font-bold text-lg mt-1">
            {filter === "minhas"
              ? "Você ainda não publicou nenhuma oferta"
              : filter === "combina"
                ? "Nenhuma oferta combina com as suas por enquanto"
                : search.trim()
                  ? "Nenhuma oferta encontrada com essa busca"
                  : "O quadro está vazio por enquanto"}
          </p>
          <p className="text-sm text-[var(--dim)] mt-1">
            {filter === "combina" && myOpen.length === 0
              ? "Publique uma oferta primeiro: aí o quadro mostra quem quer o que você oferece, ou quem tem o que você procura."
              : "Seja a primeira pessoa a anunciar: toque em “Publicar uma oferta”, diga o que você quer e o que tem pra oferecer."}
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 mt-4">
        {visible.map((o) => (
          <article key={o.id} className={`glass-card rounded-[22px] p-4 ${o.status !== "aberta" ? "opacity-75" : ""}`} aria-label={`Oferta de ${o.author.username}: quer ${o.wantPokemonName}, oferece ${o.havePokemonName}`}>
            <div className="flex items-center gap-2.5">
              <Avatar user={o.author} size={40} />
              <div className="min-w-0">
                <p className="font-display font-bold leading-tight truncate">
                  {o.isMine ? "Você" : o.author.username}
                  <RoleBadge role={o.author.role} />
                </p>
                <p className="text-[11px] text-[var(--dim)] leading-tight">
                  {o.author.presence === "online" ? "🟢 Online agora · " : o.author.presence === "oculto" ? "🟡 Online (não mostrar) · " : ""}
                  {formatWhen(o.createdAt)}
                </p>
              </div>
              <span className={`ml-auto shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${o.status === "aberta" ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : o.status === "concluida" ? "bg-sky-500/15 text-sky-700 dark:text-sky-300" : "bg-zinc-500/15 text-zinc-600 dark:text-zinc-300"}`}>
                {o.status === "aberta" ? "Aberta" : o.status === "concluida" ? "Concluída ✔" : "Cancelada"}
              </span>
            </div>

            <div className="flex items-stretch gap-2 mt-3">
              <PokemonSide title="Quero" id={o.wantPokemonId} name={o.wantPokemonName} tone="want" />
              <span aria-hidden className="self-center text-xl text-[var(--dim)]">⇄</span>
              <PokemonSide title="Tenho pra oferecer" id={o.havePokemonId} name={o.havePokemonName} tone="have" />
            </div>

            <p className="text-xs text-[var(--dim)] mt-2.5">
              Troca por: <strong className="text-[var(--text)]">{platformLabel(o.platform)}</strong>
            </p>
            {o.note && <p className="text-sm mt-1">“{o.note}”</p>}

            {!o.isMine && o.status === "aberta" && matchesMine(o) && (
              <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300 mt-2" role="status">
                🎉 Combina com uma oferta sua: {myOpen.find((m) => m.wantPokemonId === o.havePokemonId || m.havePokemonId === o.wantPokemonId) ? "essa pessoa tem o que você quer ou quer o que você oferece!" : ""}
              </p>
            )}

            {!o.isMine && <FriendCodes author={o.author} highlight={o.platform} />}
            {o.isMine && <FriendCodes author={o.author} highlight={o.platform} />}

            {(o.isMine || me.role === "dev") && (
              <div className="flex flex-wrap gap-1.5 mt-3">
                {o.status === "aberta" && (
                  <>
                    <button type="button" disabled={setStatus.isPending} onClick={() => setStatus.mutate({ offerId: o.id, status: "concluida" })} className="rounded-full glass-primary px-3 py-1.5 text-xs font-bold disabled:opacity-60">
                      ✔ Troca feita! Marcar concluída
                    </button>
                    <button type="button" disabled={setStatus.isPending} onClick={() => setStatus.mutate({ offerId: o.id, status: "cancelada" })} className="rounded-full glass-chip px-3 py-1.5 text-xs font-semibold disabled:opacity-60">
                      Cancelar oferta
                    </button>
                  </>
                )}
                {o.status !== "aberta" && (
                  <button type="button" disabled={setStatus.isPending} onClick={() => setStatus.mutate({ offerId: o.id, status: "aberta" })} className="rounded-full glass-chip px-3 py-1.5 text-xs font-semibold disabled:opacity-60">
                    Reabrir oferta
                  </button>
                )}
                <button type="button" disabled={remove.isPending} onClick={() => remove.mutate(o.id)} className="rounded-full glass-chip px-3 py-1.5 text-xs font-semibold text-red-600 disabled:opacity-60">
                  Apagar
                </button>
              </div>
            )}
          </article>
        ))}
      </div>

      <p className="text-xs text-[var(--dim)] mt-5 leading-relaxed">
        Combinou a troca? Adicione a pessoa pelo código de amigo e troquem dentro do jogo (Pokémon HOME, Switch ou onde vocês combinaram pelo quadro).
        O PK Trainer Club não tem chat de propósito: o quadro é só o anúncio — quero, tenho e código de amigo. Cuidado com golpes: confira o Pokémon recebido antes de confirmar a troca no jogo.
      </p>
    </div>
  );
}

// ---------- Aba Trocas: duas repartições ----------
// Pokémon (jogos principais/HOME/Switch...) e Cartas do TCG Pocket são
// trocas diferentes: a de cartas segue as regras do Pocket (mesma
// raridade, cópias, ID do jogo). O alternador troca de repartição; o
// anúncio vindo do catálogo de cartas cai direto na repartição de cartas.

export function TradesView({
  token,
  me,
  cardPrefill,
  onCardPrefillHandled,
}: {
  token: string;
  me: PublicUser;
  cardPrefill: CardTradePrefill;
  onCardPrefillHandled: () => void;
}) {
  const [mode, setMode] = useState<"pokemon" | "cartas">("pokemon");

  useEffect(() => {
    if (cardPrefill) setMode("cartas");
  }, [cardPrefill]);

  return (
    <div>
      <div className="flex gap-1 rounded-full glass-seg-track p-1 self-start mb-4 w-fit" role="group" aria-label="Escolher a repartição de trocas">
        <button
          type="button"
          aria-pressed={mode === "pokemon"}
          onClick={() => setMode("pokemon")}
          className={`rounded-full px-4 py-2 text-sm font-semibold whitespace-nowrap ${mode === "pokemon" ? "glass-seg-active" : "text-[var(--dim)]"}`}
        >
          🔄 Trocas de Pokémon
        </button>
        <button
          type="button"
          aria-pressed={mode === "cartas"}
          onClick={() => setMode("cartas")}
          className={`rounded-full px-4 py-2 text-sm font-semibold whitespace-nowrap ${mode === "cartas" ? "glass-seg-active" : "text-[var(--dim)]"}`}
        >
          🃏 Cartas TCG Pocket
        </button>
      </div>

      {mode === "pokemon" ? (
        <PokemonTradesBoard token={token} me={me} />
      ) : (
        <TcgTradesView token={token} me={me} prefill={cardPrefill} onPrefillHandled={onCardPrefillHandled} />
      )}
    </div>
  );
}
