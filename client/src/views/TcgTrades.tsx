import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Avatar, RoleBadge } from "../components/Avatar";
import { api, FIELDS, formatWhen, type PublicUser } from "../lib";
import { rarityInfo, type PickedCard } from "../tcgp";
import { FriendCodes } from "./Trades";

// ---------- Quadro de trocas de CARTAS do TCG Pocket (sem chat) ----------
// Repartição própria das trocas: aqui não é Pokémon, é CARTA. Valem as
// regras do próprio jogo: só carta trocável (promocional, imersiva de 3
// estrelas e Coroa NÃO trocam) e sempre da MESMA raridade dos dois lados.
// O anúncio diz a carta que a pessoa quer, a que ela tem pra trocar e
// QUANTAS cópias tem dela. O contato é pelo ID de amigo do TCG Pocket do
// perfil do autor — sem chat, igual ao quadro de Pokémon.

type CardOffer = {
  id: number;
  wantCardId: string;
  wantCardName: string;
  wantSetId: string;
  wantSetName: string;
  wantRarity: string;
  wantImage: string;
  haveCardId: string;
  haveCardName: string;
  haveSetId: string;
  haveSetName: string;
  haveRarity: string;
  haveImage: string;
  haveCopies: number;
  note: string;
  status: "aberta" | "concluida" | "cancelada";
  createdAt: string;
  author: PublicUser;
  isMine: boolean;
};

export type CardTradePrefill = { side: "want" | "have"; card: PickedCard } | null;

function RarityBadge({ rarity, className = "" }: { rarity: string; className?: string }) {
  const info = rarityInfo(rarity);
  return (
    <span className={`inline-flex items-center gap-1 rounded-full glass-chip px-2 py-0.5 text-[11px] font-bold ${className}`}>
      <span aria-hidden>{info.symbol}</span> {info.label}
    </span>
  );
}

function CardPicker({
  label,
  hint,
  picked,
  onPick,
  onClear,
}: {
  label: string;
  hint: string;
  picked: PickedCard | null;
  onPick: (c: PickedCard) => void;
  onClear: () => void;
}) {
  const [setId, setSetId] = useState("");
  const [search, setSearch] = useState("");
  const [pendingId, setPendingId] = useState<string | null>(null);

  const sets = useQuery({
    queryKey: ["tcgp-sets"],
    queryFn: () => api.getTcgPocketSets({}),
    staleTime: 1000 * 60 * 60,
  });
  const setDetail = useQuery({
    queryKey: ["tcgp-set", setId],
    queryFn: () => api.getTcgPocketSet({ setId }),
    enabled: setId.length > 0,
    staleTime: 1000 * 60 * 60,
  });
  const pending = useQuery({
    queryKey: ["tcgp-card", pendingId],
    queryFn: () => api.getTcgPocketCard({ cardId: pendingId ?? "" }),
    enabled: !!pendingId,
    staleTime: 1000 * 60 * 60,
  });

  useEffect(() => {
    const d = pending.data;
    if (d && pendingId === d.id) {
      onPick({ id: d.id, localId: d.localId, name: d.name, image: d.image, setId: d.setId, setName: d.setName, rarity: d.rarity });
      setPendingId(null);
      setSearch("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending.data, pendingId]);

  const q = search.trim().toLowerCase();
  const results = q
    ? (setDetail.data?.cards ?? []).filter((c) => c.name.toLowerCase().includes(q) || c.localId === q.padStart(3, "0")).slice(0, 8)
    : [];

  return (
    <fieldset className="rounded-2xl glass-card p-3">
      <legend className="text-sm font-display font-bold px-1">{label}</legend>
      <p className="text-xs text-[var(--dim)]">{hint}</p>
      {picked ? (
        <div className="flex items-center gap-3 mt-2 rounded-2xl glass-chip px-3 py-2">
          <img src={picked.image} alt={`Foto oficial da carta ${picked.name}`} className="w-10 aspect-[5/7] object-contain shrink-0 rounded" />
          <div className="min-w-0">
            <p className="font-display font-bold leading-tight truncate">{picked.name}</p>
            <p className="text-xs text-[var(--dim)]">{picked.setName} · Nº {picked.localId}</p>
            <RarityBadge rarity={picked.rarity} className="mt-1" />
          </div>
          <button
            type="button"
            onClick={() => { onClear(); setSearch(""); }}
            aria-label={`Trocar a carta escolhida em ${label}`}
            className="ml-auto rounded-full glass-chip px-3 py-1.5 text-xs font-semibold shrink-0"
          >
            Trocar
          </button>
        </div>
      ) : (
        <>
          <label htmlFor={`cardpick-set-${label}`} className="text-sm font-semibold block mt-2">Coleção da carta</label>
          <select
            id={`cardpick-set-${label}`}
            value={setId}
            onChange={(e) => { setSetId(e.target.value); setSearch(""); }}
            className="rounded-xl glass-input px-3 py-2 mt-1 w-full"
          >
            <option value="">Escolha a coleção…</option>
            {(sets.data?.sets ?? []).map((s) => (
              <option key={s.id} value={s.id}>{s.namePt || s.name} ({s.id})</option>
            ))}
          </select>
          {setId && (
            <>
              <label htmlFor={`cardpick-search-${label}`} className="sr-only">{`Buscar carta: ${label}`}</label>
              <input
                id={`cardpick-search-${label}`}
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar a carta pelo nome… (ex.: celebi)"
                className="rounded-xl glass-input px-3 py-2 mt-2 w-full"
              />
              {pendingId && <p className="text-xs text-[var(--dim)] mt-2">Conferindo a raridade da carta…</p>}
              {search.trim() && !pendingId && (
                <div className="grid grid-cols-4 gap-1.5 mt-2">
                  {results.length > 0 ? results.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setPendingId(c.id)}
                      aria-label={`Escolher a carta ${c.name} em ${label}`}
                      className="rounded-xl glass-card p-1.5 text-left"
                    >
                      <img src={c.image} alt="" className="w-full aspect-[5/7] object-contain rounded" loading="lazy" />
                      <span className="block text-[11px] font-bold leading-tight truncate mt-1">{c.name}</span>
                      <span className="block text-[10px] text-[var(--dim)]">Nº {c.localId}</span>
                    </button>
                  )) : (
                    <p className="text-xs text-[var(--dim)] col-span-4">{setDetail.isPending ? "Carregando as cartas da coleção…" : "Nenhuma carta encontrada com essa busca nesta coleção."}</p>
                  )}
                </div>
              )}
            </>
          )}
        </>
      )}
    </fieldset>
  );
}

function CardSide({ title, offer, side }: { title: string; offer: CardOffer; side: "want" | "have" }) {
  const isWant = side === "want";
  const name = isWant ? offer.wantCardName : offer.haveCardName;
  const setName = isWant ? offer.wantSetName : offer.haveSetName;
  const rarity = isWant ? offer.wantRarity : offer.haveRarity;
  const image = isWant ? offer.wantImage : offer.haveImage;
  return (
    <div className={`flex-1 rounded-2xl px-3 py-2.5 text-center ${isWant ? "bg-[var(--accent-soft)]" : "glass-card"}`}>
      <p className={`text-[11px] font-bold uppercase tracking-wide ${isWant ? "text-[var(--accent)]" : "text-[var(--dim)]"}`}>{title}</p>
      <img src={image} alt={`Foto oficial da carta ${name}`} className="h-28 aspect-[5/7] object-contain mx-auto mt-1 rounded" loading="lazy" />
      <p className="font-display font-bold leading-tight mt-1">{name}</p>
      <p className="text-[11px] text-[var(--dim)]">{setName}</p>
      <RarityBadge rarity={rarity} className="mt-1" />
      {!isWant && (
        <p className="text-[11px] font-bold mt-1">
          {offer.haveCopies} {offer.haveCopies === 1 ? "cópia pra trocar" : "cópias pra trocar"}
        </p>
      )}
    </div>
  );
}

export function TcgTradesView({
  token,
  me,
  prefill,
  onPrefillHandled,
}: {
  token: string;
  me: PublicUser;
  prefill: CardTradePrefill;
  onPrefillHandled: () => void;
}) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"todas" | "minhas" | "combina">("todas");
  const [showForm, setShowForm] = useState(false);
  const [want, setWant] = useState<PickedCard | null>(null);
  const [have, setHave] = useState<PickedCard | null>(null);
  const [copies, setCopies] = useState("1");
  const [note, setNote] = useState("");
  const [formError, setFormError] = useState("");
  const [actionError, setActionError] = useState("");

  // Vindo do catálogo ("Quero esta carta" / "Tenho esta pra trocar"):
  // abre o formulário já com a carta escolhida no lado certo.
  useEffect(() => {
    if (!prefill) return;
    if (prefill.side === "want") setWant(prefill.card);
    else setHave(prefill.card);
    setShowForm(true);
    setFilter("todas");
    onPrefillHandled();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefill]);

  const board = useQuery({
    queryKey: ["tcg-card-trades", token, search],
    queryFn: () => api.listTcgCardTrades({ token, search: search.trim() || undefined, includeClosed: false, limit: 60 }),
    refetchInterval: 60_000,
  });
  const offers = (board.data?.offers ?? []) as CardOffer[];

  const myOpen = offers.filter((o) => o.isMine && o.status === "aberta");
  const matchesMine = (o: CardOffer): boolean =>
    !o.isMine &&
    o.status === "aberta" &&
    myOpen.some((m) => m.wantCardId === o.haveCardId || m.haveCardId === o.wantCardId);
  const matchCount = offers.filter(matchesMine).length;

  const visible = useMemo(() => {
    if (filter === "minhas") return offers.filter((o) => o.isMine);
    if (filter === "combina") return offers.filter(matchesMine);
    return offers;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offers, filter, myOpen.length]);

  const invalidate = () => void queryClient.invalidateQueries({ queryKey: ["tcg-card-trades"] });

  const create = useMutation({
    mutationFn: async () => {
      if (!want || !have) throw new Error("Escolha as duas cartas: a que você quer e a que você tem pra trocar.");
      const n = Number.parseInt(copies, 10);
      return await api.createTcgCardTrade({
        token,
        wantCardId: want.id,
        haveCardId: have.id,
        haveCopies: Number.isFinite(n) ? n : 1,
        note: note.trim() || undefined,
      });
    },
    onSuccess: () => {
      setWant(null);
      setHave(null);
      setCopies("1");
      setNote("");
      setFormError("");
      setShowForm(false);
      setFilter("minhas");
      invalidate();
    },
    onError: (e) => setFormError(e instanceof Error ? e.message : "Não foi possível publicar a oferta."),
  });

  const setStatus = useMutation({
    mutationFn: async (vars: { offerId: number; status: "aberta" | "concluida" | "cancelada" }) =>
      await api.setTcgCardTradeStatus({ token, offerId: vars.offerId, status: vars.status }),
    onSuccess: () => { setActionError(""); invalidate(); },
    onError: (e) => setActionError(e instanceof Error ? e.message : "Não foi possível mudar o status da oferta."),
  });

  const remove = useMutation({
    mutationFn: async (offerId: number) => await api.deleteTcgCardTrade({ token, offerId }),
    onSuccess: () => { setActionError(""); invalidate(); },
    onError: (e) => setActionError(e instanceof Error ? e.message : "Não foi possível apagar a oferta."),
  });

  // Compatibilidade ao vivo, pelas regras do jogo: mesma raridade e as
  // duas trocáveis. O servidor confere de novo antes de publicar.
  const compat = (() => {
    if (!want || !have) return null;
    const wi = rarityInfo(want.rarity);
    const hi = rarityInfo(have.rarity);
    if (!wi.tradable) return { ok: false, msg: `${want.name} é ${wi.label}: essa raridade NÃO pode ser trocada no TCG Pocket.` };
    if (!hi.tradable) return { ok: false, msg: `${have.name} é ${hi.label}: essa raridade NÃO pode ser trocada no TCG Pocket.` };
    if (want.rarity !== have.rarity) {
      return { ok: false, msg: `Raridades diferentes não combinam: ${want.name} é ${wi.label} e ${have.name} é ${hi.label}. No TCG Pocket, só troca carta da MESMA raridade.` };
    }
    const dust = wi.shinedust ?? 0;
    return {
      ok: true,
      msg: `✔ Combinação válida: as duas são ${wi.label}. No jogo, essa troca usa 1 vigor de troca${dust > 0 ? ` e ${dust.toLocaleString("pt-BR")} de Pó Brilhante de cada lado` : " e não custa Pó Brilhante"}.`,
    };
  })();

  function submitOffer(ev: FormEvent) {
    ev.preventDefault();
    if (!want) { setFormError("Escolha a carta que você QUER receber."); return; }
    if (!have) { setFormError("Escolha a carta que você TEM pra trocar."); return; }
    if (want.id === have.id) { setFormError("A carta que você quer e a que você oferece são a mesma. Escolha duas diferentes."); return; }
    const n = Number.parseInt(copies, 10);
    if (!Number.isFinite(n) || n < 1) { setFormError("Diga quantas cópias da sua carta você tem pra trocar (pelo menos 1)."); return; }
    if (compat && !compat.ok) { setFormError(compat.msg); return; }
    setFormError("");
    create.mutate();
  }

  return (
    <div>
      <section className="glass-hero rounded-[28px] p-5 text-white">
        <div className="relative z-[1]">
          <h2 className="font-display font-bold text-2xl leading-tight">Trocas de cartas — TCG Pocket</h2>
          <p className="text-sm text-[#b9c9e4] mt-1 max-w-xl">
            Aqui a troca é <strong className="text-white">carta por carta</strong>, do jeito do jogo: você anuncia a
            carta que <strong className="text-white">quer</strong>, a que <strong className="text-white">tem pra trocar</strong>{" "}
            e <strong className="text-white">quantas cópias</strong> tem dela. Quem tiver a sua carta te adiciona pelo{" "}
            <strong className="text-white">ID de amigo do TCG Pocket</strong> e vocês trocam no jogo — sem chat.
          </p>
          <div className="flex flex-wrap items-center gap-2 mt-4">
            <button
              type="button"
              onClick={() => setShowForm((v) => !v)}
              aria-expanded={showForm}
              className="rounded-xl glass-primary font-display font-bold px-5 py-3"
            >
              {showForm ? "Fechar o formulário" : "＋ Publicar uma troca de carta"}
            </button>
            <p className="text-xs text-[#b9c9e4]" role="status">
              {board.data ? `${board.data.openCount} ${board.data.openCount === 1 ? "oferta aberta" : "ofertas abertas"} no quadro de cartas` : "Carregando o quadro…"}
              {matchCount > 0 ? ` · ${matchCount} ${matchCount === 1 ? "combina" : "combinam"} com as suas ofertas 🎉` : ""}
            </p>
          </div>
        </div>
      </section>

      <section aria-label="Regras de troca do Pokémon TCG Pocket" className="glass-card rounded-[22px] p-4 mt-4">
        <h3 className="font-display font-bold text-lg">⚖️ As regras do jogo (não dá pra trocar qualquer carta)</h3>
        <ul className="list-disc pl-5 mt-2 text-sm leading-relaxed flex flex-col gap-1">
          <li><strong>Só mesma raridade:</strong> carta só troca por carta da mesma raridade — ◆ por ◆, ★ por ★, shiny por shiny.</li>
          <li><strong>Trocáveis:</strong> 1 a 4 diamantes (◆–◆◆◆◆), 1 e 2 estrelas (★–★★) e shiny de 1 e 2 estrelas (✦–✦✦).</li>
          <li><strong>Nunca trocam:</strong> cartas <strong>promocionais</strong>, as imersivas de <strong>3 estrelas</strong> e as <strong>Coroa</strong> 👑 — o quadro nem aceita anunciar essas.</li>
          <li><strong>Custo no jogo:</strong> cada troca usa 1 vigor de troca; de 3 diamantes pra cima, os dois lados pagam Pó Brilhante — 3◆ 1.200 · 1★ 4.000 · 4◆ 5.000 · ✦ 10.000 · ★★ 25.000 · ✦✦ 30.000. Trocas de 1◆ e 2◆ são grátis.</li>
          <li><strong>Só entre amigos no jogo:</strong> adicione a pessoa pelo ID do TCG Pocket antes de trocar — e carta com enfeite (flair) só troca por outra com enfeite.</li>
        </ul>
        <p className="text-xs text-[var(--dim)] mt-2">
          Regras conferidas nas fontes:{" "}
          <a href="https://www.polygon.com/pokemon-tcg-pocket-guides/515774/trading-how-to-trade-rules-restrictions-offers" target="_blank" rel="noreferrer" className="underline text-[var(--accent)]">Polygon — regras e restrições de troca</a>{" · "}
          <a href="https://pro-game-guides.com/gaming/pokemon/tcg-pocket-trading/" target="_blank" rel="noreferrer" className="underline text-[var(--accent)]">Pro Game Guides — trocas explicadas</a>
        </p>
      </section>

      {showForm && (
        <form onSubmit={submitOffer} className="glass-card rounded-[22px] p-4 mt-4 flex flex-col gap-3">
          <h3 className="font-display font-bold text-lg">Nova troca de carta</h3>
          <div className="grid sm:grid-cols-2 gap-3">
            <CardPicker label="🔎 Quero esta carta" hint="A carta que está faltando na sua coleção." picked={want} onPick={setWant} onClear={() => setWant(null)} />
            <CardPicker label="🎁 Tenho esta carta pra trocar" hint="A carta repetida que você entrega em troca." picked={have} onPick={setHave} onClear={() => setHave(null)} />
          </div>

          <div>
            <label htmlFor="tcg-copies" className="text-sm font-semibold">Quantas cópias dessa carta você tem pra trocar?</label>
            <input
              id="tcg-copies"
              {...FIELDS.createTcgCardTrade.haveCopies}
              type="number"
              inputMode="numeric"
              value={copies}
              onChange={(e) => setCopies(e.target.value)}
              className="rounded-2xl glass-input px-4 py-2 mt-1 w-32"
            />
            <p className="text-xs text-[var(--dim)] mt-1">Conte só as repetidas que você topa entregar — quem precisa de várias cópias vê de cara se vale te adicionar.</p>
          </div>

          {compat && (
            <p role="status" className={`text-sm rounded-xl px-3 py-2 ${compat.ok ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-200" : "bg-red-500/10 text-red-700 dark:text-red-300"}`}>
              {compat.msg}
            </p>
          )}

          <div>
            <label htmlFor="tcg-trade-note" className="text-sm font-semibold">Recado curto (opcional)</label>
            <input
              id="tcg-trade-note"
              {...FIELDS.createTcgCardTrade.note}
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ex.: aceito qualquer carta da mesma raridade, tenho 2 cópias…"
              className="rounded-2xl glass-input px-4 py-2 mt-1 w-full"
            />
          </div>

          {me.tcgPocketId ? (
            <p className="text-xs text-[var(--dim)]" role="note">
              📇 Seu ID do TCG Pocket ({me.tcgPocketId}) aparece na oferta pra pessoa te adicionar no jogo.
            </p>
          ) : (
            <p className="text-xs rounded-xl bg-[var(--accent-soft)] px-3 py-2" role="alert">
              ⚠️ Você ainda não cadastrou seu ID de amigo do TCG Pocket: sem ele, ninguém consegue te adicionar no jogo pra trocar.
              Cadastre no seu perfil (toque na sua foto/nome no topo → Conta → Códigos de amigo) — a oferta pode ser publicada, mas vai aparecer sem o ID.
            </p>
          )}

          {formError && <p role="alert" className="text-sm text-red-600">{formError}</p>}
          <button type="submit" disabled={create.isPending} className="rounded-2xl glass-primary font-display font-bold py-3 disabled:opacity-60">
            {create.isPending ? "Publicando…" : "Publicar no quadro de cartas"}
          </button>
        </form>
      )}

      <div className="flex flex-col sm:flex-row gap-2 mt-5">
        <div className="flex gap-1 rounded-full glass-seg-track p-1 self-start" role="group" aria-label="Filtrar o quadro de trocas de cartas">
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
        <label htmlFor="tcg-trade-search" className="sr-only">Buscar no quadro de cartas por carta, coleção ou treinador</label>
        <input
          id="tcg-trade-search"
          {...FIELDS.listTcgCardTrades.search}
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por carta, coleção ou treinador… (ex.: celebi)"
          className="rounded-2xl glass-input px-4 py-2 flex-1"
        />
      </div>

      {actionError && <p role="alert" className="text-sm text-red-600 mt-3">{actionError}</p>}

      {board.isPending && <p className="text-[var(--dim)] mt-4">Carregando o quadro de cartas…</p>}
      {board.isError && (
        <div className="glass-card rounded-[22px] p-4 mt-4">
          <p className="text-sm">O quadro de cartas não carregou agora.</p>
          <button type="button" onClick={() => void board.refetch()} className="mt-2 rounded-xl bg-[var(--accent)] text-white px-4 py-2 text-sm font-semibold">
            Tentar de novo
          </button>
        </div>
      )}

      {board.data && visible.length === 0 && (
        <div className="glass-card rounded-[22px] p-5 mt-4 text-center">
          <p className="text-3xl" aria-hidden>🃏</p>
          <p className="font-display font-bold text-lg mt-1">
            {filter === "minhas"
              ? "Você ainda não publicou nenhuma troca de carta"
              : filter === "combina"
                ? "Nenhuma troca de carta combina com as suas por enquanto"
                : search.trim()
                  ? "Nenhuma troca de carta encontrada com essa busca"
                  : "O quadro de cartas está vazio por enquanto"}
          </p>
          <p className="text-sm text-[var(--dim)] mt-1">
            {filter === "combina" && myOpen.length === 0
              ? "Publique uma troca primeiro: aí o quadro mostra quem tem a carta que você quer, ou quem quer a carta que você tem."
              : "Seja a primeira pessoa a anunciar: toque em “Publicar uma troca de carta”, escolha a carta que quer e a repetida que você tem pra trocar."}
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 mt-4">
        {visible.map((o) => {
          const dust = rarityInfo(o.wantRarity).shinedust ?? 0;
          return (
            <article key={o.id} className={`glass-card rounded-[22px] p-4 ${o.status !== "aberta" ? "opacity-75" : ""}`} aria-label={`Troca de cartas de ${o.author.username}: quer ${o.wantCardName}, oferece ${o.haveCardName}`}>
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
                <CardSide title="Quero esta carta" offer={o} side="want" />
                <span aria-hidden className="self-center text-xl text-[var(--dim)]">⇄</span>
                <CardSide title="Tenho pra trocar" offer={o} side="have" />
              </div>

              <p className="text-xs text-[var(--dim)] mt-2.5">
                Troca da mesma raridade ({rarityInfo(o.wantRarity).label}) — no jogo custa 1 vigor de troca
                {dust > 0 ? ` + ${dust.toLocaleString("pt-BR")} de Pó Brilhante pra cada lado` : " e nenhum Pó Brilhante"}.
              </p>
              {o.note && <p className="text-sm mt-1">“{o.note}”</p>}

              {!o.isMine && o.status === "aberta" && matchesMine(o) && (
                <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300 mt-2" role="status">
                  🎉 Combina com uma oferta sua: essa pessoa tem a carta que você quer ou quer a carta que você tem!
                </p>
              )}

              <FriendCodes author={o.author} highlight="tcg_pocket" />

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
          );
        })}
      </div>

      <p className="text-xs text-[var(--dim)] mt-5 leading-relaxed">
        Combinou a troca? Adicione a pessoa pelo ID de amigo do TCG Pocket e troquem dentro do jogo, seguindo as
        regras de raridade acima. O PK Trainer Club não tem chat de propósito: o quadro é só o anúncio — quero esta
        carta, tenho esta (e quantas cópias), meu ID é este.
      </p>
    </div>
  );
}
