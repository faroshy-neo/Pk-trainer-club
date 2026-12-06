import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import logoUrl from "./assets/logo.jpg";
import { Avatar } from "./components/Avatar";
import { api, getToken, setToken, type PublicUser } from "./lib";
import { AuthScreen } from "./views/Auth";
import { GamesView } from "./views/Games";
import { CompetitiveGuideView, MapsView, MovesItemsView, TypesView } from "./views/Guides";
import { NewsView } from "./views/News";
import { NuzlockeView } from "./views/Nuzlocke";
import { PokedexView } from "./views/Pokedex";
import { ProfilePanel, RotomButton, RotomPanel, type FontMode, type LangMode, type ThemeMode } from "./views/Rotom";
import { EmulatorDownloadsView, HomeView, LegacySection, PkVaultView, SECTIONS, type TabId } from "./views/Static";
import { TeamBuilderView } from "./views/TeamBuilder";
import { TcgPocketView } from "./views/TcgPocket";
import { TradesView, type CardTradePrefill } from "./views/Trades";
import { WalksView } from "./views/Walks";

const LABELS: Record<TabId, { pt: string; en: string; icon: string }> = {
  inicio: { pt: "Início", en: "Home", icon: "🏠" },
  times: { pt: "Criação de Time", en: "Team Builder", icon: "🏆" },
  pokedex: { pt: "Pokédex", en: "Pokédex", icon: "📖" },
  trocas: { pt: "Trocas", en: "Trades", icon: "🔄" },
  cartas: { pt: "Cartas TCG Pocket", en: "TCG Pocket Cards", icon: "🃏" },
  nuzlocke: { pt: "Nuzlocke", en: "Nuzlocke", icon: "🎲" },
  tipos: { pt: "Tipos & Fraquezas", en: "Types & Weaknesses", icon: "⚔️" },
  ataques: { pt: "Ataques & Itens", en: "Moves & Items", icon: "💥" },
  mapas: { pt: "Mapas", en: "Maps", icon: "🧭" },
  detonados: { pt: "Detonados", en: "Walkthroughs", icon: "🗺️" },
  competitivo: { pt: "Competitivo", en: "Competitive", icon: "🎯" },
  noticias: { pt: "Notícias", en: "News", icon: "📰" },
  jogar: { pt: "Onde Jogar", en: "Where to Play", icon: "✅" },
  jogos: { pt: "Jogos", en: "Games", icon: "🎮" },
  pkvault: { pt: "PKVault", en: "PKVault", icon: "🗄️" },
  ajuda: { pt: "Ajuda", en: "Help", icon: "🛟" },
};

const ALL_TABS = Object.keys(LABELS) as TabId[];
const BOTTOM_TABS: TabId[] = ["inicio", "pokedex", "detonados", "jogos"];

function loadSetting<T extends string>(key: string, fallback: T): T {
  try {
    return (localStorage.getItem(key) as T) || fallback;
  } catch {
    return fallback;
  }
}

export function App() {
  const queryClient = useQueryClient();
  const [token, setTokenState] = useState<string>(() => getToken());
  const [tab, setTab] = useState<TabId>("inicio");
  const [moreOpen, setMoreOpen] = useState(false);
  const [rotomOpen, setRotomOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [walkFocus, setWalkFocus] = useState("");
  const [cardPrefill, setCardPrefill] = useState<CardTradePrefill>(null);
  const [theme, setTheme] = useState<ThemeMode>(() => loadSetting("pkc_theme", "auto"));
  const [font, setFont] = useState<FontMode>(() => loadSetting("pkc_font", "normal"));
  const [lang, setLang] = useState<LangMode>(() => loadSetting("pkc_lang", "pt"));

  useEffect(() => { try { localStorage.setItem("pkc_theme", theme); } catch { /* ignore */ } }, [theme]);
  useEffect(() => { try { localStorage.setItem("pkc_font", font); } catch { /* ignore */ } }, [font]);
  useEffect(() => { try { localStorage.setItem("pkc_lang", lang); } catch { /* ignore */ } }, [lang]);

  const me = useQuery({
    queryKey: ["me", token],
    queryFn: () => api.me({ token }),
    enabled: token.length > 0,
  });
  const user: PublicUser | null = me.data?.user ?? null;

  // Presença: avisa o servidor que este treinador está online ao abrir o
  // app e a cada minuto enquanto ele estiver aberto (o servidor considera
  // online quem apareceu nos últimos 5 minutos).
  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    const ping = () => {
      void api.touchPresence({ token }).catch(() => { /* presença é best-effort */ });
    };
    ping();
    const id = window.setInterval(() => { if (!cancelled) ping(); }, 60_000);
    return () => { cancelled = true; window.clearInterval(id); };
  }, [token]);

  const logout = useMutation({
    mutationFn: async () => await api.logout({ token }),
    onSettled: () => {
      setToken("");
      setTokenState("");
      setRotomOpen(false);
      setProfileOpen(false);
      queryClient.clear();
    },
  });

  if (!token) {
    return (
      <div className="pk-root" data-theme={theme === "auto" ? undefined : theme} data-font={font}>
        <AuthScreen
          onAuthed={(u) => {
            setTokenState(getToken());
            queryClient.setQueryData(["me", getToken()], { user: u });
          }}
        />
      </div>
    );
  }

  if (me.isPending) {
    return (
      <div className="pk-root flex items-center justify-center min-h-[100dvh]" data-theme={theme === "auto" ? undefined : theme}>
        <p className="text-[var(--dim)]">Abrindo o clube…</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="pk-root" data-theme={theme === "auto" ? undefined : theme} data-font={font}>
        <AuthScreen
          onAuthed={(u) => {
            setTokenState(getToken());
            queryClient.setQueryData(["me", getToken()], { user: u });
          }}
        />
      </div>
    );
  }

  const label = (t: TabId) => LABELS[t][lang];

  function go(t: TabId) {
    setTab(t);
    setMoreOpen(false);
    window.scrollTo({ top: 0 });
  }

  return (
    <div className="pk-root" data-theme={theme === "auto" ? undefined : theme} data-font={font}>
      <header className="sticky top-0 z-30 glass-nav text-white pt-safe">
        <div className="max-w-5xl mx-auto flex items-center gap-3 px-4 py-2.5">
          <img src={logoUrl} alt="" className="w-9 h-9 rounded-[10px] glass-logo" />
          <p className="font-display font-bold leading-none">
            PK Trainer Club
            <span className="block text-[11px] font-sans font-normal text-[#b9c9e4]">Pokédex, detonados e mais</span>
          </p>
          <nav aria-label="Navegação principal" className="hidden lg:flex items-center gap-1 ml-4 flex-wrap">
            {ALL_TABS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => go(t)}
                aria-current={tab === t ? "page" : undefined}
                className={`rounded-full px-3 py-1.5 text-sm font-semibold ${tab === t ? "glass-primary" : "text-[#dbe4f3] hover:bg-white/10"}`}
              >
                {label(t)}
              </button>
            ))}
          </nav>
          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            aria-label={`Conta de ${user.username}: abrir a edição de conta, a vitrine do perfil e a acessibilidade`}
            aria-haspopup="dialog"
            aria-expanded={profileOpen}
            className="ml-auto flex items-center gap-2 rounded-full glass-chip-on-dark pl-1 pr-2.5 py-1"
          >
            <Avatar user={user} size={30} />
            <span className="text-sm font-semibold max-w-[9rem] truncate">{user.username}</span>
            <span aria-hidden className="text-[10px] text-[#b9c9e4]">▾</span>
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 pb-28 lg:pb-16 pt-4">
        <h1 className="font-display font-bold text-2xl mb-3">
          <span aria-hidden>{LABELS[tab].icon} </span>
          {label(tab)}
        </h1>

        {tab === "inicio" && <HomeView go={go} token={token} meId={user.id} />}
        {tab === "times" && <TeamBuilderView />}
        {tab === "pokedex" && <PokedexView />}
        {tab === "trocas" && (
          <TradesView
            token={token}
            me={user}
            cardPrefill={cardPrefill}
            onCardPrefillHandled={() => setCardPrefill(null)}
          />
        )}
        {tab === "cartas" && (
          <TcgPocketView
            onAnnounce={(side, card) => {
              setCardPrefill({ side, card });
              go("trocas");
            }}
          />
        )}
        {tab === "detonados" && (
          <WalksView focusSlug={walkFocus} onFocusHandled={() => setWalkFocus("")} />
        )}
        {tab === "nuzlocke" && <NuzlockeView />}
        {tab === "tipos" && <TypesView />}
        {tab === "ataques" && <MovesItemsView />}
        {tab === "mapas" && <MapsView />}
        {tab === "competitivo" && <CompetitiveGuideView />}
        {tab === "jogos" && (
          <GamesView
            onOpenWalk={(slug) => {
              setWalkFocus(slug);
              go("detonados");
            }}
          />
        )}
        {tab === "noticias" && <NewsView />}
        {tab === "jogar" && <LegacySection html={SECTIONS.jogar} label="Onde jogar Pokémon legalmente" />}
        {tab === "pkvault" && <PkVaultView />}
        {tab === "ajuda" && (
          <>
            <LegacySection html={SECTIONS.ajuda} label="Ajuda com emuladores e consoles" />
            <EmulatorDownloadsView />
          </>
        )}

        <footer className="mt-10 border-t border-[var(--border)] pt-4">
          <p className="text-xs text-[var(--dim)] leading-relaxed">
            <strong>PK Trainer Club</strong> é um site de fãs, <strong>sem fins comerciais</strong> e{" "}
            <strong>sem afiliação</strong> com Nintendo, Creatures Inc., GAME FREAK inc. ou The Pokémon Company.
            Pokémon, os nomes dos personagens e dos jogos, os sprites e as artes são{" "}
            <strong>marcas e direitos autorais de Nintendo, Creatures Inc., GAME FREAK inc. e The Pokémon Company</strong>{" "}
            — todos os direitos pertencem aos seus respectivos donos. As imagens, os sprites oficiais e os mapas
            usados neste site têm como fonte o <strong>Serebii.net</strong>, com crédito, no mesmo espírito de site
            de fãs do Serebii. Notícias apenas com título e link pra fonte original; dados detalhados da Pokédex via
            PokéAPI.
          </p>
        </footer>
      </main>

      {/* Barra inferior (celular) */}
      <nav aria-label="Navegação principal" className="lg:hidden fixed bottom-0 inset-x-0 z-30 glass-nav glass-nav-bottom text-white pb-safe">
        <div className="grid grid-cols-5">
          {BOTTOM_TABS.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => go(t)}
              aria-current={tab === t ? "page" : undefined}
              className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold ${tab === t ? "text-[#ffb37a]" : "text-[#dbe4f3]"}`}
            >
              <span className="text-xl" aria-hidden>{LABELS[t].icon}</span>
              {label(t)}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-haspopup="dialog"
            className="flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold text-[#dbe4f3]"
          >
            <span className="text-xl" aria-hidden>☰</span>
            {lang === "pt" ? "Mais" : "More"}
          </button>
        </div>
      </nav>

      {moreOpen && (
        <div
          className="fixed inset-0 z-40 glass-scrim flex items-end"
          role="dialog"
          aria-modal="true"
          aria-label={lang === "pt" ? "Todas as abas" : "All tabs"}
          onClick={(e) => { if (e.target === e.currentTarget) setMoreOpen(false); }}
        >
          <div className="glass-panel w-full rounded-t-[28px] p-5 pb-safe max-h-[80dvh] overflow-y-auto">
            <div className="flex items-center">
              <p className="font-display font-bold text-lg">{lang === "pt" ? "Todas as abas" : "All tabs"}</p>
              <button type="button" onClick={() => setMoreOpen(false)} aria-label={lang === "pt" ? "Fechar" : "Close"} className="ml-auto text-[var(--dim)] px-2 text-xl">✕</button>
            </div>
            <div className="grid grid-cols-3 gap-2 mt-3">
              {ALL_TABS.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => go(t)}
                  className={`rounded-2xl border p-3 flex flex-col items-center gap-1 text-sm font-semibold glass-card ${tab === t ? "ring-2 ring-[var(--accent)]" : ""}`}
                >
                  <span className="text-2xl" aria-hidden>{LABELS[t].icon}</span>
                  {label(t)}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      <RotomButton onClick={() => setRotomOpen(true)} expanded={rotomOpen} />
      <RotomPanel
        open={rotomOpen}
        onClose={() => setRotomOpen(false)}
        navTabs={ALL_TABS.map((t) => ({ id: t, label: label(t), icon: LABELS[t].icon }))}
        currentTab={tab}
        onNavigate={(t) => {
          go(t);
          setRotomOpen(false);
        }}
      />
      <ProfilePanel
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        token={token}
        user={user}
        onUserUpdated={(u) => queryClient.setQueryData(["me", token], { user: u })}
        onLogout={() => logout.mutate()}
        theme={theme}
        setTheme={setTheme}
        font={font}
        setFont={setFont}
        lang={lang}
        setLang={setLang}
      />
    </div>
  );
}
