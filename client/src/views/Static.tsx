import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import logoUrl from "../assets/logo.jpg";
import { Avatar, RoleBadge } from "../components/Avatar";
import { LoyaltyLine, RibbonImage } from "../components/Loyalty";
import sectionsData from "../data/sections.json";
import { api, artworkUrl, formatWhen, type PublicUser } from "../lib";

const SECTIONS = sectionsData as { jogar: string; ajuda: string };

export type TabId =
  | "inicio" | "times" | "pokedex" | "trocas" | "cartas" | "detonados" | "nuzlocke"
  | "tipos" | "ataques" | "mapas" | "competitivo"
  | "jogos" | "noticias" | "jogar" | "pkvault" | "ajuda";

type Trainer = PublicUser & { isFollowing: boolean; isFollower: boolean; followerCount: number; followingCount: number };

const PRESENCE_STYLE: Record<PublicUser["presence"], { dot: string; ring: string; label: string }> = {
  online: { dot: "#22c55e", ring: "ring-[#22c55e]", label: "Online" },
  oculto: { dot: "#eab308", ring: "ring-[#eab308]", label: "Não mostrar" },
  offline: { dot: "#9ca3af", ring: "ring-[#9ca3af]/60", label: "Offline" },
};

function presenceRank(t: Trainer): number {
  return t.presence === "online" ? 0 : t.presence === "oculto" ? 1 : 2;
}

/** Fileira de treinadores estilo stories: bolinha grande com a foto, bolinha
 * de status no canto (verde = online, amarela = escolheu não mostrar,
 * cinza = offline). Tocar numa bolinha abre a vitrine daquele treinador. */
function TrainersStories({ token, meId }: { token: string; meId: number }) {
  const [selected, setSelected] = useState<Trainer | null>(null);
  const trainers = useQuery({
    queryKey: ["trainers", token],
    queryFn: () => api.listTrainers({ token, limit: 100 }),
    refetchInterval: 60_000,
  });
  const list = [...(trainers.data?.trainers ?? [])].sort((a, b) => {
    if (a.id === meId) return -1;
    if (b.id === meId) return 1;
    const r = presenceRank(a) - presenceRank(b);
    return r !== 0 ? r : a.username.localeCompare(b.username);
  });
  const onlineCount = list.filter((t) => t.presence === "online").length;

  useEffect(() => {
    if (!selected) return;
    function onKey(ev: KeyboardEvent) { if (ev.key === "Escape") setSelected(null); }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected]);

  return (
    <section aria-label="Treinadores do clube" className="glass-card rounded-[22px] p-4 mb-4">
      <div className="flex items-baseline gap-2">
        <h2 className="font-display font-bold text-lg">Treinadores</h2>
        <p className="text-xs text-[var(--dim)]" role="status">
          {trainers.isPending
            ? "Procurando treinadores…"
            : onlineCount > 0
              ? `${onlineCount} online agora`
              : "Ninguém online agora"}
        </p>
      </div>
      {trainers.isError ? (
        <p className="text-sm text-[var(--dim)] mt-2">
          Não deu pra carregar os treinadores agora.{" "}
          <button type="button" onClick={() => void trainers.refetch()} className="text-[var(--accent)] font-semibold underline">
            Tentar de novo
          </button>
        </p>
      ) : list.length > 0 ? (
        <div className="flex gap-4 mt-3 overflow-x-auto pb-1 -mx-1 px-1" role="list" aria-label="Bolinhas dos treinadores">
          {list.map((t) => {
            const st = PRESENCE_STYLE[t.presence];
            return (
              <button
                key={t.id}
                type="button"
                role="listitem"
                onClick={() => setSelected(t)}
                aria-label={`Ver o perfil de ${t.username}: ${st.label}${t.id === meId ? " (você)" : ""}`}
                className="flex flex-col items-center gap-1 shrink-0 w-[76px]"
              >
                <span className={`relative rounded-full p-[3px] ring-[3px] ${st.ring}`}>
                  <Avatar user={t} size={64} />
                  <span
                    aria-hidden
                    className="absolute bottom-0.5 right-0.5 w-4.5 h-4.5 min-w-[18px] min-h-[18px] rounded-full border-2 border-white shadow"
                    style={{ backgroundColor: st.dot }}
                  />
                </span>
                <span className="text-xs font-semibold leading-tight text-center w-full truncate">
                  {t.id === meId ? "Você" : t.username}
                </span>
                <span className="text-[10px] leading-none" style={{ color: st.dot }}>{st.label}</span>
              </button>
            );
          })}
        </div>
      ) : (
        !trainers.isPending && <p className="text-sm text-[var(--dim)] mt-2">Ainda não há treinadores pra mostrar.</p>
      )}

      {/* Portal pro <body>: a folha precisa ancorar na tela inteira. Dentro
          do cartão .glass-card ela ficava presa ao cartão (o backdrop-filter
          do vidro vira a referência do position:fixed), colada no topo da
          Início e sem rolagem usável quando a vitrine é longa. */}
      {selected && createPortal(
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center glass-scrim p-0 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={`Perfil de ${selected.username}`}
          onClick={(e) => { if (e.target === e.currentTarget) setSelected(null); }}
        >
          <div className="glass-panel w-full max-w-md max-h-[88dvh] overflow-y-auto overscroll-contain rounded-t-[28px] sm:rounded-[28px] p-5 pt-3 sm:pt-5 pb-safe">
            <div aria-hidden className="mx-auto h-1 w-10 rounded-full bg-[var(--border)] mb-4 sm:hidden" />
            <div className="flex items-center gap-3">
              <span className="relative shrink-0">
                <Avatar user={selected} size={56} />
                <span
                  aria-hidden
                  className="absolute bottom-0 right-0 w-[18px] h-[18px] rounded-full border-2 border-white shadow"
                  style={{ backgroundColor: PRESENCE_STYLE[selected.presence].dot }}
                />
              </span>
              <div className="min-w-0">
                <p className="font-display font-bold text-lg leading-tight truncate">
                  {selected.username}
                  <RoleBadge role={selected.role} />
                </p>
                <LoyaltyLine user={selected} className="mt-0.5" />
                <p className="text-xs text-[var(--dim)] leading-tight mt-0.5">
                  {selected.presence === "online"
                    ? "🟢 Online agora"
                    : selected.presence === "oculto"
                      ? "🟡 Escolheu não mostrar o online"
                      : selected.lastSeenAt
                        ? `⚪ Offline · visto por último ${formatWhen(selected.lastSeenAt)}`
                        : "⚪ Offline"}
                </p>
              </div>
              <button type="button" onClick={() => setSelected(null)} aria-label="Fechar o perfil do treinador" className="ml-auto text-[var(--dim)] px-2 text-xl shrink-0">✕</button>
            </div>

            <div className="mt-4">
              <h3 className="font-display font-bold">Ribbons</h3>
              <div className="flex flex-wrap gap-1.5 mt-2">
                {selected.loyaltyRibbons.map((r) => (
                  <span key={r.rankId} className="rounded-full glass-chip pl-1.5 pr-2.5 py-1 text-xs font-semibold inline-flex items-center gap-1.5" title={`${r.name} — conquistada em ${new Date(r.earnedAt).toLocaleDateString("pt-BR")}`}>
                    <RibbonImage rankId={r.rankId} name={r.name} height={24} />
                    {r.name}
                  </span>
                ))}
                {selected.devRibbon && (
                  <span className="rounded-full glass-chip pl-1.5 pr-2.5 py-1 text-xs font-semibold inline-flex items-center gap-1.5" title="Ribbon de Desenvolvedor — ribbon especial do cargo de dev">
                    <RibbonImage rankId="desenvolvedor" name="Ribbon de Desenvolvedor" height={24} />
                    Ribbon de Desenvolvedor
                  </span>
                )}
              </div>
              <p className="text-xs text-[var(--dim)] mt-1.5">
                No clube desde {new Date(selected.createdAt).toLocaleDateString("pt-BR")}
                {selected.loyaltyNext
                  ? ` · faltam ${selected.loyaltyNext.monthsRemaining} ${selected.loyaltyNext.monthsRemaining === 1 ? "mês" : "meses"} pra virar ${selected.loyaltyNext.title}`
                  : " · elo máximo de fidelidade alcançado"}
              </p>
            </div>

            {selected.favoritePokemonId != null && (
              <div className="flex items-center gap-3 mt-4 rounded-2xl glass-card px-3 py-2.5">
                <img
                  src={artworkUrl(selected.favoritePokemonId)}
                  alt={`Arte oficial de ${selected.favoritePokemonName}`}
                  className="w-16 h-16 object-contain shrink-0"
                  loading="lazy"
                />
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--accent)]">Pokémon parceiro</p>
                  <p className="font-display font-bold text-lg leading-tight">{selected.favoritePokemonName}</p>
                </div>
              </div>
            )}

            {selected.currentlyPlaying && (
              <p className="text-sm mt-4">
                <span className="font-semibold">🎮 Jogando agora: </span>
                {selected.currentlyPlaying}
              </p>
            )}

            {selected.completedGames.length > 0 && (
              <div className="mt-4">
                <h3 className="font-display font-bold">Jogos zerados</h3>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {selected.completedGames.map((g) => (
                    <span key={g.slug} className="rounded-full glass-chip px-2.5 py-1 text-xs font-semibold">🏁 {g.name}</span>
                  ))}
                </div>
              </div>
            )}

            {selected.pkvaultSaves.length > 0 && (
              <div className="mt-4">
                <h3 className="font-display font-bold">Saves no PKVault</h3>
                <ul className="flex flex-col gap-2 mt-2">
                  {selected.pkvaultSaves.map((s, i) => (
                    <li key={`${s.game}-${i}`} className="rounded-2xl glass-card px-3 py-2.5">
                      <p className="text-sm font-semibold">
                        🗄️ {s.game}
                        <span className="ml-2 text-xs font-normal text-[var(--dim)]">{s.hours}h jogadas</span>
                      </p>
                      {s.pokemon.length > 0 && (
                        <p className="text-xs text-[var(--dim)] mt-1">Pokémon: {s.pokemon.join(", ")}</p>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {(selected.switchCode || selected.dsCode || selected.homeId || selected.championsId || selected.tcgPocketId) ? (
              <div className="mt-4">
                <h3 className="font-display font-bold">Códigos de amigo</h3>
                <dl className="mt-2 flex flex-col gap-1.5">
                  {selected.switchCode && (
                    <div className="flex items-center gap-2 rounded-2xl glass-card px-3 py-2">
                      <dt className="text-xs font-semibold text-[var(--dim)] shrink-0">Nintendo Switch</dt>
                      <dd className="font-mono text-sm font-semibold ml-auto">{selected.switchCode}</dd>
                    </div>
                  )}
                  {selected.dsCode && (
                    <div className="flex items-center gap-2 rounded-2xl glass-card px-3 py-2">
                      <dt className="text-xs font-semibold text-[var(--dim)] shrink-0">Nintendo 3DS</dt>
                      <dd className="font-mono text-sm font-semibold ml-auto">{selected.dsCode}</dd>
                    </div>
                  )}
                  {selected.homeId && (
                    <div className="flex items-center gap-2 rounded-2xl glass-card px-3 py-2">
                      <dt className="text-xs font-semibold text-[var(--dim)] shrink-0">Pokémon HOME</dt>
                      <dd className="font-mono text-sm font-semibold ml-auto">{selected.homeId}</dd>
                    </div>
                  )}
                  {selected.championsId && (
                    <div className="flex items-center gap-2 rounded-2xl glass-card px-3 py-2">
                      <dt className="text-xs font-semibold text-[var(--dim)] shrink-0">Pokémon Champions</dt>
                      <dd className="font-mono text-sm font-semibold ml-auto">{selected.championsId}</dd>
                    </div>
                  )}
                  {selected.tcgPocketId && (
                    <div className="flex items-center gap-2 rounded-2xl glass-card px-3 py-2">
                      <dt className="text-xs font-semibold text-[var(--dim)] shrink-0">Pokémon TCG Pocket</dt>
                      <dd className="font-mono text-sm font-semibold ml-auto">{selected.tcgPocketId}</dd>
                    </div>
                  )}
                </dl>
              </div>
            ) : (
              <p className="text-xs text-[var(--dim)] mt-4">Este treinador ainda não cadastrou códigos de amigo.</p>
            )}

            {!selected.currentlyPlaying && selected.completedGames.length === 0 && selected.pkvaultSaves.length === 0 && selected.favoritePokemonId == null && (
              <p className="text-xs text-[var(--dim)] mt-3">Este treinador ainda não montou a vitrine do perfil.</p>
            )}
          </div>
        </div>,
        document.body,
      )}
    </section>
  );
}

export function HomeView({ go, token, meId }: { go: (tab: TabId) => void; token: string; meId: number }) {
  const cards: { tab: TabId; icon: string; title: string; desc: string }[] = [
    { tab: "times", icon: "🏆", title: "Criação de Time — Pokémon Champions", desc: "Monte seu time competitivo do Champions só com o elenco do jogo: os 270 Pokémon jogáveis e suas Megas, os 522 golpes e os 173 itens, Stat Points e análise de fraquezas, cobertura e velocidade." },
    { tab: "pokedex", icon: "📖", title: "Pokédex", desc: "Busque qualquer Pokémon e veja tipos, status, habilidades, fraquezas, golpes e onde encontrar: 1.351 entradas por geração." },
    { tab: "trocas", icon: "🔄", title: "Trocas", desc: "Quadro de trocas sem chat: anuncie o Pokémon que você quer e o que tem pra oferecer, e combine pelos códigos de amigo (HOME, Switch, Champions, 3DS, TCG Pocket). O quadro ainda mostra quem combina com as suas ofertas." },
    { tab: "cartas", icon: "🃏", title: "Cartas TCG Pocket", desc: "O catálogo completo do Pokémon TCG Pocket por coleção, com a foto oficial de cada carta — e a repartição de trocas de cartas nas Trocas, seguindo as regras do jogo: mesma raridade, quantas cópias você tem e o que combina com você." },
    { tab: "detonados", icon: "🧭", title: "Detonados", desc: "Passo a passo de cada jogo, do Red ao Violet: roteiros completos de 36 jogos." },
    { tab: "nuzlocke", icon: "🎲", title: "Nuzlocke", desc: "Conheça os 12 desafios e sorteie o seu — cada variante com o randomizador próprio, e o Monotype já com o tipo sorteado." },
    { tab: "competitivo", icon: "🎯", title: "Competitivo", desc: "Monte seu primeiro time e entenda IVs, EVs, naturezas e o formato oficial (VGC e Champions)." },
    { tab: "tipos", icon: "⚔️", title: "Tipos & Fraquezas", desc: "A tabela dos 18 tipos: quem bate forte em quem, quem apanha de quem e as imunidades." },
    { tab: "ataques", icon: "💥", title: "Ataques & Itens", desc: "Ataques-chave do competitivo e onde achar HMs, TMs e itens especiais em cada jogo." },
    { tab: "mapas", icon: "🗺️", title: "Mapas & Regiões", desc: "As regiões do mundo Pokémon, com o mapa completo de cada uma no Pokéarth do Serebii." },
    { tab: "jogos", icon: "🎮", title: "Jogos", desc: "Os 40 jogos da série principal por geração, com capa, console, ano e região." },
    { tab: "noticias", icon: "📰", title: "Notícias", desc: "Só Pokémon, derivados, fangames e rom hacks — atualizadas a cada 6 horas, pra rolar e ler." },
    { tab: "jogar", icon: "✅", title: "Onde Jogar Legalmente", desc: "Os jeitos oficiais de jogar cada geração, do Game Boy ao Switch 2." },
    { tab: "pkvault", icon: "🗄️", title: "PKVault", desc: "Cuide dos seus saves e Pokémon no PKVault oficial, que abre em nova guia." },
    { tab: "ajuda", icon: "❓", title: "Ajuda — emulador ⇄ console original", desc: "Como trocar entre emulador e console original (e o contrário) e os melhores emuladores pra celular e PC." },
  ];
  return (
    <div>
      <TrainersStories token={token} meId={meId} />
      <div className="glass-hero text-white rounded-[28px] p-5">
        <div className="relative z-[1] flex items-center gap-4">
          <img src={logoUrl} alt="Logo do PK Trainer Club" className="w-20 h-20 rounded-2xl shrink-0 glass-logo" />
          <div>
            <h2 className="font-display font-bold text-2xl leading-tight">Comece a jogar. Aprenda a competir. Tudo num lugar só.</h2>
            <p className="text-sm text-[#b9c9e4] mt-1">Pokédex, detonados, desafios e competitivo — o guia completo pra quem está começando e pra quem quer competir.</p>
          </div>
        </div>
        <dl className="relative z-[1] grid grid-cols-3 gap-3 mt-4 text-center">
          <div>
            <dt className="sr-only">Pokémon e formas na Pokédex</dt>
            <dd className="font-display font-bold text-xl">1.351</dd>
            <dd className="text-[11px] text-[#b9c9e4] leading-tight">Pokémon e formas na Pokédex</dd>
          </div>
          <div>
            <dt className="sr-only">Jogos catalogados por geração</dt>
            <dd className="font-display font-bold text-xl">40</dd>
            <dd className="text-[11px] text-[#b9c9e4] leading-tight">jogos catalogados por geração</dd>
          </div>
          <div>
            <dt className="sr-only">Gerações completas de conteúdo</dt>
            <dd className="font-display font-bold text-xl">9</dd>
            <dd className="text-[11px] text-[#b9c9e4] leading-tight">gerações completas de conteúdo</dd>
          </div>
        </dl>
      </div>

      <h3 className="font-display font-bold text-xl mt-6">O que você quer fazer?</h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
        {cards.map((c) => (
          <button
            key={c.tab}
            type="button"
            onClick={() => go(c.tab)}
            aria-label={`Abrir ${c.title}`}
            className="text-left glass-card rounded-[22px] p-4"
          >
            <span className="text-2xl" aria-hidden>{c.icon}</span>
            <p className="font-display font-bold text-lg mt-1">{c.title}</p>
            <p className="text-sm text-[var(--dim)]">{c.desc}</p>
          </button>
        ))}
      </div>
    </div>
  );
}

export function LegacySection({ html, label }: { html: string; label: string }) {
  return (
    <section aria-label={label} className="legacy glass-card rounded-[22px] p-4 sm:p-6">
      <div dangerouslySetInnerHTML={{ __html: html }} />
    </section>
  );
}

export function PkVaultView() {
  const [showPc, setShowPc] = useState(false);
  return (
    <div className="flex flex-col gap-4">
      <section className="glass-card rounded-[22px] p-5">
        <p className="text-xs font-bold uppercase tracking-wide text-[var(--accent)]">Ferramenta externa</p>
        <h2 className="font-display font-bold text-2xl mt-1">PKVault — seus saves e Pokémon num cofre só</h2>
        <p className="text-sm mt-2">
          O PKVault é a versão web oficial de um projeto gratuito e de código aberto de{" "}
          <strong>Chnapy</strong>, baseado no PKHeX, licença GPLv3: abra seus saves, organize bancos e boxes e
          gerencie seus Pokémon. Ele abre no site oficial dele, numa nova guia.
        </p>
        <h3 className="font-display font-bold mt-4">Abrir o PKVault</h3>
        <p className="text-sm text-[var(--dim)] mt-1">
          Toque no botão pra abrir o PKVault em nova guia. Os arquivos de save que você abrir lá são lidos no seu
          próprio aparelho, pelo seu navegador — o PK Trainer Club não recebe nem guarda seus saves.
        </p>
        <div className="flex flex-wrap gap-2 mt-3">
          <a
            href="https://pkvault-demo.chnapy.dev"
            target="_blank"
            rel="noreferrer"
            className="rounded-xl glass-primary font-display font-bold px-5 py-3"
          >
            Abrir o PKVault em nova guia →
          </a>
          <button
            type="button"
            aria-expanded={showPc}
            onClick={() => setShowPc((v) => !v)}
            className="rounded-xl glass-chip font-display font-bold px-5 py-3"
          >
            Já tenho o PKVault no PC
          </button>
        </div>
        {showPc && (
          <div className="mt-4 glass-card rounded-2xl p-4">
            <h4 className="font-display font-bold">Usar o PKVault que já está no seu PC</h4>
            <p className="text-sm mt-1">
              Por segurança, o navegador <strong>não deixa um site abrir um programa do PC sozinho</strong> — então
              este botão não abre o PKVault direto. É só seguir estes passos, sem baixar nada de novo:
            </p>
            <ol className="list-decimal pl-5 mt-2 flex flex-col gap-1.5 text-sm">
              <li><strong>Abra o PKVault no seu PC:</strong> procure por PKVault no menu Iniciar do Windows ou pelo ícone dele na área de trabalho e abra o programa normalmente.</li>
              <li><strong>Abra o seu save dentro dele:</strong> no PKVault, use a opção de abrir save e escolha o arquivo do seu jogo, no seu PC — da 1ª geração ao Pokémon Legends: Z-A.</li>
              <li><strong>Continue usando o clube:</strong> deixe esta aba aberta pra consultar a Pokédex e os detonados enquanto organiza suas boxes.</li>
            </ol>
            <p className="text-sm mt-3">
              Não achou o programa? Veja as{" "}
              <a href="https://chnapy.github.io/PKVault/" target="_blank" rel="noreferrer" className="text-[var(--accent)] underline">
                versões oficiais pra PC
              </a>{" "}
              ou use a{" "}
              <a href="https://pkvault-demo.chnapy.dev" target="_blank" rel="noreferrer" className="text-[var(--accent)] underline">
                versão web
              </a>
              . Código-fonte no{" "}
              <a href="https://github.com/Chnapy/PKVault" target="_blank" rel="noreferrer" className="text-[var(--accent)] underline">
                GitHub do Chnapy
              </a>
              .
            </p>
          </div>
        )}
      </section>
    </div>
  );
}

const EMULATOR_DOWNLOADS: { name: string; consoles: string; platforms: string; url: string; note: string }[] = [
  { name: "mGBA", consoles: "Game Boy, Game Boy Color e Game Boy Advance", platforms: "Windows, Mac, Linux e consoles com homebrew", url: "https://mgba.io/downloads.html", note: "O mais leve e preciso pros Pokémon de GBA (FireRed, Emerald, LeafGreen…)." },
  { name: "melonDS", consoles: "Nintendo DS", platforms: "Windows, Mac e Linux", url: "https://melonds.kuribo64.net/downloads.php", note: "O melhor pros Pokémon de DS (Diamond, Pearl, Platinum, Black, White…) e com Wi-Fi local." },
  { name: "Azahar", consoles: "Nintendo 3DS", platforms: "Windows, Mac, Linux e Android", url: "https://azahar-emu.org/pages/download.html", note: "Sucessor do Citra e do Lime3DS: roda X, Y, Omega Ruby, Alpha Sapphire, Sun, Moon, Ultra Sun e Ultra Moon." },
  { name: "Dolphin", consoles: "GameCube e Wii", platforms: "Windows, Mac, Linux e Android", url: "https://dolphin-emu.org/download/", note: "Pros Pokémon de mesa do GameCube (Colosseum e XD) e do Wii." },
  { name: "DeSmuME", consoles: "Nintendo DS", platforms: "Windows, Mac e Linux", url: "https://desmume.org/download/", note: "Clássico do DS, simples de configurar; alternativa ao melonDS." },
  { name: "RetroArch", consoles: "Vários consoles num app só (por núcleos)", platforms: "Windows, Mac, Linux, Android, iOS e consoles", url: "https://www.retroarch.com/index.php?page=platforms", note: "Um app pra quase tudo: GB, GBA, DS e mais, cada sistema é um “núcleo” que você baixa dentro dele." },
];

/** Downloads de emuladores: só links pras páginas OFICIAIS de cada projeto
 * (testados ao vivo). Nenhum binário e nenhuma ROM ficam no clube — o
 * download acontece no site de cada emulador. */
export function EmulatorDownloadsView() {
  return (
    <section aria-label="Downloads de emuladores nos sites oficiais" className="glass-card rounded-[22px] p-4 sm:p-6 mt-4">
      <p className="text-xs font-bold uppercase tracking-wide text-[var(--accent)]">Downloads</p>
      <h2 className="font-display font-bold text-2xl mt-1">Emuladores — baixar nos sites oficiais</h2>
      <p className="text-sm mt-2">
        Emulador é um programa legal: ele só imita o console. O que não pode é baixar ROM de jogo que você não tem —
        o jeito certo é jogar os seus próprios jogos (ou os dumps deles), como explicado no guia acima. Por segurança,
        baixe <strong>só dos sites oficiais</strong> abaixo: nada de instalador de site desconhecido.
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">
        {EMULATOR_DOWNLOADS.map((e) => (
          <article key={e.name} className="rounded-2xl glass-card p-4 flex flex-col">
            <h3 className="font-display font-bold text-lg leading-tight">{e.name}</h3>
            <p className="text-xs font-semibold text-[var(--accent)] mt-0.5">{e.consoles}</p>
            <p className="text-xs text-[var(--dim)]">{e.platforms}</p>
            <p className="text-sm mt-2 flex-1">{e.note}</p>
            <a
              href={e.url}
              target="_blank"
              rel="noreferrer"
              aria-label={`Baixar o ${e.name} no site oficial (abre em nova guia)`}
              className="mt-3 rounded-xl glass-primary font-display font-bold px-4 py-2.5 text-center text-sm"
            >
              Baixar no site oficial →
            </a>
          </article>
        ))}
      </div>
      <p className="text-xs text-[var(--dim)] mt-4">
        Links conferidos e funcionando. Se um site oficial mudar de endereço, avise pelo clube que a gente atualiza a lista.
      </p>
    </section>
  );
}

export { SECTIONS };
