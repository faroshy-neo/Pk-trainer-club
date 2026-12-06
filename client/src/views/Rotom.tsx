import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import rotomUrl from "../assets/rotom.png";
import { Avatar, RoleBadge } from "../components/Avatar";
import { LoyaltyCard, LoyaltyLine } from "../components/Loyalty";
import { ClubRules, ReportForm } from "../components/Report";
import gamesData from "../data/games.json";
import { api, artworkUrl, AVATAR_CHOICES, FIELDS, formatDsCodeInput, formatSwitchCodeInput, formatTcgPocketInput, hasProhibitedTerm, isValidDsCode, isValidSwitchCode, isValidTcgPocketId, prettyName, PROHIBITED_USERNAME_MSG, processPhoto, TYPE_PT, type PublicUser } from "../lib";
import type { TabId } from "./Static";

const GAME_CATALOG = gamesData as { slug: string; name: string; gen: number }[];

export type ThemeMode = "auto" | "light" | "dark";
export type FontMode = "normal" | "large";
export type LangMode = "pt" | "en";

// ---------- Botão flutuante do Rotom: abre SÓ as funções do app ----------
// Botão móvel/arrastável: segurar e arrastar move o Rotom pra qualquer
// canto da tela (a posição fica salva no aparelho); tocar sem arrastar
// abre o menu. Assim ele nunca fica preso em cima da barra inferior
// (botão "Mais") ou de outro botão.

const ROTOM_POS_KEY = "pkc_rotom_pos";
const ROTOM_SIZE = 56;
export const ROTOM_RESET_EVENT = "pkc-rotom-reset";

type RotomPos = { x: number; y: number };

function loadRotomPos(): RotomPos | null {
  try {
    const raw = localStorage.getItem(ROTOM_POS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RotomPos;
    if (typeof parsed.x === "number" && typeof parsed.y === "number") return parsed;
  } catch { /* ignore */ }
  return null;
}

function clampRotomPos(pos: RotomPos): RotomPos {
  const maxX = Math.max(8, window.innerWidth - ROTOM_SIZE - 8);
  const maxY = Math.max(8, window.innerHeight - ROTOM_SIZE - 8);
  return {
    x: Math.min(Math.max(8, pos.x), maxX),
    y: Math.min(Math.max(8, pos.y), maxY),
  };
}

export function resetRotomPosition() {
  try { localStorage.removeItem(ROTOM_POS_KEY); } catch { /* ignore */ }
  window.dispatchEvent(new Event(ROTOM_RESET_EVENT));
}

export function RotomButton({ onClick, expanded }: { onClick: () => void; expanded?: boolean }) {
  const [pos, setPos] = useState<RotomPos | null>(() => loadRotomPos());
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef<{ pointerId: number; startX: number; startY: number; origin: RotomPos; moved: boolean } | null>(null);
  const suppressClickRef = useRef(false);
  const btnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onReset = () => setPos(null);
    window.addEventListener(ROTOM_RESET_EVENT, onReset);
    return () => window.removeEventListener(ROTOM_RESET_EVENT, onReset);
  }, []);

  useEffect(() => {
    const onResize = () => setPos((cur) => (cur ? clampRotomPos(cur) : cur));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  function handlePointerDown(ev: ReactPointerEvent<HTMLButtonElement>) {
    if (ev.button !== undefined && ev.button !== 0) return;
    const rect = btnRef.current?.getBoundingClientRect();
    const origin = pos ?? (rect ? { x: rect.left, y: rect.top } : { x: window.innerWidth - ROTOM_SIZE - 16, y: window.innerHeight - ROTOM_SIZE - 110 });
    dragRef.current = { pointerId: ev.pointerId, startX: ev.clientX, startY: ev.clientY, origin, moved: false };
    try { btnRef.current?.setPointerCapture(ev.pointerId); } catch { /* ignore */ }
  }

  function handlePointerMove(ev: ReactPointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== ev.pointerId) return;
    const dx = ev.clientX - drag.startX;
    const dy = ev.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < 7) return;
    if (!drag.moved) {
      drag.moved = true;
      setDragging(true);
    }
    ev.preventDefault();
    setPos(clampRotomPos({ x: drag.origin.x + dx, y: drag.origin.y + dy }));
  }

  function finishDrag(ev: ReactPointerEvent<HTMLButtonElement>, cancelled = false) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== ev.pointerId) return;
    dragRef.current = null;
    setDragging(false);
    if (drag.moved) {
      suppressClickRef.current = true;
      window.setTimeout(() => { suppressClickRef.current = false; }, 350);
      if (!cancelled) {
        setPos((cur) => {
          if (cur) {
            try { localStorage.setItem(ROTOM_POS_KEY, JSON.stringify(cur)); } catch { /* ignore */ }
          }
          return cur;
        });
      }
    }
  }

  function handleClick() {
    if (suppressClickRef.current) return;
    onClick();
  }

  const style = pos
    ? { left: pos.x, top: pos.y, right: "auto" as const, bottom: "auto" as const, touchAction: "none" as const }
    : { touchAction: "none" as const };

  return (
    <button
      ref={btnRef}
      type="button"
      onClick={handleClick}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(e) => finishDrag(e)}
      onPointerCancel={(e) => finishDrag(e, true)}
      aria-label="Abrir o menu do Rotom: funções do app. Botão móvel: segure e arraste para mover o Rotom pela tela"
      title="Toque para abrir • Segure e arraste para mover"
      aria-haspopup="dialog"
      aria-expanded={expanded ?? false}
      aria-grabbed={dragging}
      data-dragging={dragging || undefined}
      style={style}
      className={`fixed z-40 w-14 h-14 rounded-full glass-orb flex items-center justify-center select-none touch-none ${pos ? "" : "right-4 bottom-[calc(6.5rem+env(safe-area-inset-bottom))] lg:bottom-6"} ${dragging ? "cursor-grabbing scale-110 opacity-90" : "cursor-grab"}`}
    >
      <img src={rotomUrl} alt="" draggable={false} className="w-9 h-9 object-contain pointer-events-none" />
      <span aria-hidden className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-white text-[10px] leading-5 text-center shadow pointer-events-none">↔</span>
    </button>
  );
}

function PanelShell({
  label,
  onClose,
  children,
}: {
  label: string;
  onClose: () => void;
  children: ReactNode;
}) {
  // Esc fecha e tocar no véu (fora do painel) também — igual aos demais
  // painéis do app (Pokédex e editor de time já faziam isso).
  useEffect(() => {
    function onKey(ev: KeyboardEvent) {
      if (ev.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center glass-scrim p-0 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={label}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="glass-panel w-full max-w-md max-h-[88dvh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] p-5 pt-3 sm:pt-5 pb-safe">
        <div aria-hidden className="mx-auto h-1 w-10 rounded-full bg-[var(--border)] mb-4 sm:hidden" />
        {children}
      </div>
    </div>
  );
}

// ---------- Painel do Rotom: só as funcionalidades do aplicativo ----------

type RotomProps = {
  open: boolean;
  onClose: () => void;
  navTabs: { id: TabId; label: string; icon: string }[];
  currentTab: TabId;
  onNavigate: (tab: TabId) => void;
};

export function RotomPanel(p: RotomProps) {
  if (!p.open) return null;
  return (
    <PanelShell label="Menu do Rotom: funções do app" onClose={p.onClose}>
      <div className="flex items-center gap-3">
        <span className="w-12 h-12 rounded-full glass-chip flex items-center justify-center shrink-0 overflow-hidden">
          <img src={rotomUrl} alt="" className="w-9 h-9 object-contain" />
        </span>
        <div className="min-w-0">
          <p className="font-display font-bold text-lg leading-tight">Rotom</p>
          <p className="text-xs text-[var(--dim)] leading-tight">Funções do aplicativo</p>
        </div>
        <button type="button" onClick={p.onClose} aria-label="Fechar o menu do Rotom" className="ml-auto text-[var(--dim)] px-2 text-xl shrink-0">✕</button>
      </div>

      <div className="flex items-center gap-2.5 mt-4 rounded-2xl glass-card px-3 py-2.5">
        <img src={rotomUrl} alt="" className="w-8 h-8 object-contain shrink-0" />
        <p className="text-sm leading-snug">
          <strong>Bzzzt!</strong>{" "}
          <span className="text-[var(--dim)]">Toque numa função pra ir direto pra ela:</span>
        </p>
      </div>

      <p className="text-xs text-[var(--dim)] mt-3">
        Dica: o botão do Rotom é móvel — segure e arraste ele pra outro canto se ele estiver na frente de alguma coisa.
      </p>

      <div className="grid grid-cols-3 gap-2 mt-3">
        {p.navTabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => p.onNavigate(t.id)}
            aria-current={p.currentTab === t.id ? "page" : undefined}
            aria-label={`Abrir ${t.label}${p.currentTab === t.id ? " (você está aqui)" : ""}`}
            className={`rounded-[20px] p-3 flex flex-col items-center gap-1 text-sm font-semibold glass-card ${p.currentTab === t.id ? "ring-2 ring-[var(--accent)]" : ""}`}
          >
            <span className="text-2xl" aria-hidden>{t.icon}</span>
            {t.label}
            {p.currentTab === t.id && <span className="text-[11px] font-normal text-[var(--accent)]">Você está aqui</span>}
          </button>
        ))}
      </div>
    </PanelShell>
  );
}

// ---------- Painel do perfil: edição de conta e acessibilidade ----------

type ProfileProps = {
  open: boolean;
  onClose: () => void;
  token: string;
  user: PublicUser;
  onUserUpdated: (user: PublicUser) => void;
  onLogout: () => void;
  theme: ThemeMode;
  setTheme: (t: ThemeMode) => void;
  font: FontMode;
  setFont: (f: FontMode) => void;
  lang: LangMode;
  setLang: (l: LangMode) => void;
};

type SaveDraft = { game: string; hours: string; pokemon: string };

export function ProfilePanel(p: ProfileProps) {
  const queryClient = useQueryClient();
  const [section, setSection] = useState<"conta" | "perfil" | "acessibilidade">("conta");
  const [newUsername, setNewUsername] = useState(p.user.username);
  const [switchCode, setSwitchCode] = useState(p.user.switchCode);
  const [dsCode, setDsCode] = useState(p.user.dsCode);
  const [homeId, setHomeId] = useState(p.user.homeId);
  const [championsId, setChampionsId] = useState(p.user.championsId);
  const [tcgPocketId, setTcgPocketId] = useState(p.user.tcgPocketId);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  // Vitrine do perfil (aba Perfil)
  const [playing, setPlaying] = useState(p.user.currentlyPlaying);
  const [completed, setCompleted] = useState<string[]>(p.user.completedGames.map((g) => g.slug));
  const [saves, setSaves] = useState<SaveDraft[]>(
    p.user.pkvaultSaves.map((s) => ({ game: s.game, hours: String(s.hours), pokemon: s.pokemon.join(", ") })),
  );
  const [fav, setFav] = useState<{ id: number; name: string } | null>(
    p.user.favoritePokemonId != null ? { id: p.user.favoritePokemonId, name: p.user.favoritePokemonName } : null,
  );
  const [favSearch, setFavSearch] = useState("");
  const [favType, setFavType] = useState(p.user.favoriteType);
  const [hideOnline, setHideOnline] = useState(p.user.presenceHidden);

  // Lista de espécies pra escolher o Pokémon parceiro (PokéAPI via servidor).
  const dexQueries = useQueries({
    queries: [1, 2, 3, 4, 5, 6, 7, 8, 9].map((gen) => ({
      queryKey: ["dex", gen],
      queryFn: () => api.getPokedex({ gen }),
      staleTime: 1000 * 60 * 60,
    })),
  });
  const dexEntries = dexQueries.flatMap((q) => q.data?.entries ?? []);
  const favResults = favSearch.trim()
    ? dexEntries
        .filter((e) => e.name.includes(favSearch.trim().toLowerCase().replace(/\s+/g, "-")))
        .slice(0, 8)
    : [];

  const update = useMutation({
    mutationFn: async (vars: {
      avatar?: string;
      photo?: { dataBase64: string; mimeType: string };
      changePass?: boolean;
      changeName?: boolean;
      changeCodes?: boolean;
      changeShowcase?: boolean;
    }) => {
      return await api.updateProfile({
        token: p.token,
        ...(vars.changeName ? { newUsername: newUsername.trim() } : {}),
        ...(vars.changeCodes ? { switchCode: switchCode.trim(), dsCode: dsCode.trim(), homeId: homeId.trim(), championsId: championsId.trim(), tcgPocketId: tcgPocketId.trim() } : {}),
        ...(vars.changeShowcase
          ? {
              currentlyPlaying: playing.trim(),
              completedGames: GAME_CATALOG.filter((g) => completed.includes(g.slug)).map((g) => ({ slug: g.slug, name: g.name })),
              pkvaultSaves: saves
                .filter((s) => s.game.trim())
                .map((s) => ({
                  game: s.game.trim(),
                  hours: Math.max(0, Math.min(100000, Number(s.hours) || 0)),
                  pokemon: s.pokemon.split(",").map((x) => x.trim()).filter(Boolean).slice(0, 60),
                })),
              favoritePokemonId: fav ? fav.id : null,
              favoritePokemonName: fav ? fav.name : "",
              favoriteType: favType,
              presenceHidden: hideOnline,
            }
          : {}),
        ...(vars.avatar ? { avatar: vars.avatar } : {}),
        ...(vars.photo ? { photoBase64: vars.photo.dataBase64, photoMime: vars.photo.mimeType } : {}),
        ...(vars.changePass ? { currentPassword, newPassword } : {}),
      });
    },
    onSuccess: (data) => {
      p.onUserUpdated(data.user);
      setNewUsername(data.user.username);
      setSwitchCode(data.user.switchCode);
      setDsCode(data.user.dsCode);
      setHomeId(data.user.homeId);
      setChampionsId(data.user.championsId);
      setTcgPocketId(data.user.tcgPocketId);
      setPlaying(data.user.currentlyPlaying);
      setCompleted(data.user.completedGames.map((g) => g.slug));
      setSaves(data.user.pkvaultSaves.map((s) => ({ game: s.game, hours: String(s.hours), pokemon: s.pokemon.join(", ") })));
      setFav(data.user.favoritePokemonId != null ? { id: data.user.favoritePokemonId, name: data.user.favoritePokemonName } : null);
      setFavType(data.user.favoriteType);
      setHideOnline(data.user.presenceHidden);
      setMsg("Pronto! Suas alterações foram salvas.");
      setError("");
      setCurrentPassword("");
      setNewPassword("");
    },
    onError: (e) => {
      setError(e instanceof Error ? e.message : "Não foi possível salvar.");
      setMsg("");
    },
  });

  function submitShowcase(ev: FormEvent) {
    ev.preventDefault();
    for (const s of saves) {
      if (s.hours.trim() && (!Number.isFinite(Number(s.hours)) || Number(s.hours) < 0)) {
        setError("As horas de um save do PKVault precisam ser um número maior ou igual a zero.");
        setMsg("");
        return;
      }
    }
    update.mutate({ changeShowcase: true });
  }

  async function onPickPhoto(file: File | undefined) {
    if (!file) return;
    try {
      const photo = await processPhoto(file, 320);
      update.mutate({ photo });
    } catch {
      setError("Não foi possível usar essa foto. Tente outra.");
    }
  }

  const reports = useQuery({
    queryKey: ["reports", p.token],
    queryFn: () => api.listReports({ token: p.token }),
    enabled: p.open && p.user.role === "dev",
  });

  const resolve = useMutation({
    mutationFn: async (vars: { reportId: number; action: "marcar_resolvida" | "remover_foto" | "banir_conta" }) =>
      await api.resolveReport({ token: p.token, reportId: vars.reportId, action: vars.action }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["reports"] });
      setMsg("Denúncia resolvida.");
      setError("");
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Não foi possível resolver a denúncia."),
  });

  function submitName(ev: FormEvent) {
    ev.preventDefault();
    const name = newUsername.trim();
    if (name.length < 3) {
      setError("O nome de usuário precisa de pelo menos 3 caracteres.");
      return;
    }
    if (hasProhibitedTerm(name)) {
      setError(PROHIBITED_USERNAME_MSG);
      setMsg("");
      return;
    }
    if (name === p.user.username) {
      setError("Esse já é o seu nome atual. Escolha um nome diferente pra trocar.");
      return;
    }
    update.mutate({ changeName: true });
  }

  function submitCodes(ev: FormEvent) {
    ev.preventDefault();
    if (switchCode.trim() && !isValidSwitchCode(switchCode)) {
      setError("Código do Nintendo Switch incompleto. Use o formato SW-XXXX-XXXX-XXXX (12 números) ou deixe em branco pra remover.");
      setMsg("");
      return;
    }
    if (dsCode.trim() && !isValidDsCode(dsCode)) {
      setError("Código do 3DS incompleto. Use o formato XXXX-XXXX-XXXX (12 números) ou deixe em branco pra remover.");
      setMsg("");
      return;
    }
    if (tcgPocketId.trim() && !isValidTcgPocketId(tcgPocketId)) {
      setError("ID do Pokémon TCG Pocket incompleto. Use o formato XXXX-XXXX-XXXX-XXXX (16 números) ou deixe em branco pra remover.");
      setMsg("");
      return;
    }
    update.mutate({ changeCodes: true });
  }

  function submitPassword(ev: FormEvent) {
    ev.preventDefault();
    if (newPassword.length < 4) {
      setError("A nova senha precisa de pelo menos 4 caracteres.");
      return;
    }
    update.mutate({ changePass: true });
  }

  // Ao (re)abrir o painel, os campos voltam aos dados atuais da conta:
  // sem isso, o que foi digitado numa abertura anterior (ou um dado que
  // mudou por fora) ficava preso nos campos.
  useEffect(() => {
    if (!p.open) return;
    setNewUsername(p.user.username);
    setSwitchCode(p.user.switchCode);
    setDsCode(p.user.dsCode);
    setHomeId(p.user.homeId);
    setChampionsId(p.user.championsId);
    setTcgPocketId(p.user.tcgPocketId);
    setPlaying(p.user.currentlyPlaying);
    setCompleted(p.user.completedGames.map((g) => g.slug));
    setSaves(p.user.pkvaultSaves.map((s) => ({ game: s.game, hours: String(s.hours), pokemon: s.pokemon.join(", ") })));
    setFav(p.user.favoritePokemonId != null ? { id: p.user.favoritePokemonId, name: p.user.favoritePokemonName } : null);
    setFavSearch("");
    setFavType(p.user.favoriteType);
    setHideOnline(p.user.presenceHidden);
    setCurrentPassword("");
    setNewPassword("");
    setMsg("");
    setError("");
    setSection("conta");
    // Só na abertura do painel, de propósito: incluir p.user resetaria
    // os campos a cada atualização da conta, apagando digitação.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.open ]);

  if (!p.open) return null;

  const remaining = p.user.nameChangesRemaining;
  const nextDate = p.user.nameChangeNextAt
    ? new Date(p.user.nameChangeNextAt).toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" })
    : "";

  const tabBtn = (id: typeof section, label: string) => (
    <button
      type="button"
      aria-pressed={section === id}
      onClick={() => setSection(id)}
      className={`flex-1 rounded-full px-1 py-1.5 text-[12px] font-semibold whitespace-nowrap ${section === id ? "glass-seg-active" : "text-[var(--dim)]"}`}
    >
      {label}
    </button>
  );

  return (
    <PanelShell label="Minha conta: edição de conta, vitrine do perfil e acessibilidade" onClose={p.onClose}>
      <div className="flex items-center gap-3">
        <Avatar user={p.user} size={48} />
        <div className="min-w-0">
          <p className="font-display font-bold text-lg leading-tight truncate">
            {p.user.username}
            <RoleBadge role={p.user.role} />
          </p>
          <LoyaltyLine user={p.user} className="mt-0.5" />
          <p className="text-xs text-[var(--dim)] leading-tight mt-0.5">
            No clube desde {new Date(p.user.createdAt).toLocaleDateString("pt-BR")}
          </p>
        </div>
        <button type="button" onClick={p.onClose} aria-label="Fechar o painel da conta" className="ml-auto text-[var(--dim)] px-2 text-xl shrink-0">✕</button>
      </div>

      <div className="flex gap-1 mt-4 rounded-full glass-seg-track p-1" role="group" aria-label="Seções da conta">
        {tabBtn("conta", "Conta")}
        {tabBtn("perfil", "Perfil")}
        {tabBtn("acessibilidade", "Acessib.")}
      </div>

      {msg && <p role="status" className="text-sm bg-[var(--accent-soft)] text-[var(--accent)] rounded-xl px-3 py-2 mt-3">{msg}</p>}
      {error && <p role="alert" className="text-sm text-red-600 mt-3">{error}</p>}

      {section === "conta" && (
        <div className="mt-4">
          {p.user.role === "dev" && (
            <p className="text-xs text-[var(--dim)]">Conta de desenvolvedor do clube.</p>
          )}

          <h3 className="font-display font-bold mt-4">Trocar nome de usuário</h3>
          {remaining > 0 ? (
            <p className="text-xs text-[var(--dim)] mt-1">
              Você pode trocar de nome mais {remaining} {remaining === 1 ? "vez" : "vezes"} nos próximos 30 dias.
              O limite é de 2 trocas a cada 30 dias.
            </p>
          ) : (
            <p className="text-xs text-[var(--dim)] mt-1" role="status">
              Você já usou as 2 trocas de nome dos últimos 30 dias.
              {nextDate ? ` Você pode trocar de novo a partir de ${nextDate}.` : " Espere 30 dias pra trocar de novo."}
            </p>
          )}
          <form onSubmit={submitName} className="flex flex-col gap-2 mt-2">
            <label htmlFor="profile-username" className="text-sm font-semibold">Nome de usuário</label>
            <input
              id="profile-username"
              {...FIELDS.updateProfile.newUsername}
              type="text"
              aria-label="Novo nome de usuário"
              autoComplete="username"
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
              disabled={remaining <= 0}
              className="rounded-2xl glass-input px-4 py-2 disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={update.isPending || remaining <= 0}
              className="rounded-2xl glass-primary font-display font-bold py-2.5 disabled:opacity-60"
            >
              Salvar novo nome
            </button>
          </form>

          <h3 className="font-display font-bold mt-5">Códigos de amigo</h3>
          <p className="text-xs text-[var(--dim)] mt-1">
            Pra outros treinadores te adicionarem, trocarem Pokémon e jogarem junto com você.
          </p>
          {(p.user.switchCode || p.user.dsCode || p.user.homeId || p.user.championsId || p.user.tcgPocketId) ? (
            <dl className="mt-2 flex flex-col gap-1.5">
              {p.user.switchCode && (
                <div className="flex items-center gap-2 rounded-2xl glass-card px-3 py-2">
                  <dt className="text-xs font-semibold text-[var(--dim)] shrink-0">Nintendo Switch</dt>
                  <dd className="font-mono text-sm font-semibold ml-auto">{p.user.switchCode}</dd>
                </div>
              )}
              {p.user.dsCode && (
                <div className="flex items-center gap-2 rounded-2xl glass-card px-3 py-2">
                  <dt className="text-xs font-semibold text-[var(--dim)] shrink-0">Nintendo 3DS</dt>
                  <dd className="font-mono text-sm font-semibold ml-auto">{p.user.dsCode}</dd>
                </div>
              )}
              {p.user.homeId && (
                <div className="flex items-center gap-2 rounded-2xl glass-card px-3 py-2">
                  <dt className="text-xs font-semibold text-[var(--dim)] shrink-0">Pokémon HOME</dt>
                  <dd className="font-mono text-sm font-semibold ml-auto">{p.user.homeId}</dd>
                </div>
              )}
              {p.user.championsId && (
                <div className="flex items-center gap-2 rounded-2xl glass-card px-3 py-2">
                  <dt className="text-xs font-semibold text-[var(--dim)] shrink-0">Pokémon Champions</dt>
                  <dd className="font-mono text-sm font-semibold ml-auto">{p.user.championsId}</dd>
                </div>
              )}
              {p.user.tcgPocketId && (
                <div className="flex items-center gap-2 rounded-2xl glass-card px-3 py-2">
                  <dt className="text-xs font-semibold text-[var(--dim)] shrink-0">Pokémon TCG Pocket</dt>
                  <dd className="font-mono text-sm font-semibold ml-auto">{p.user.tcgPocketId}</dd>
                </div>
              )}
            </dl>
          ) : (
            <p className="text-xs text-[var(--dim)] mt-1">Você ainda não cadastrou nenhum código de amigo.</p>
          )}
          <p role="note" className="text-xs bg-[var(--accent-soft)] text-[var(--text)] rounded-xl px-3 py-2 mt-2">
            ⚠️ Código público: quem ver seu perfil pode te adicionar como amigo nesses jogos. Só mantenha os códigos se você quiser receber pedidos de amizade.
          </p>
          <form onSubmit={submitCodes} className="flex flex-col gap-2 mt-3">
            <label htmlFor="profile-switch-code" className="text-sm font-semibold">Código do Nintendo Switch</label>
            <input
              id="profile-switch-code"
              {...FIELDS.updateProfile.switchCode}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              aria-label="Código de amigo do Nintendo Switch"
              value={switchCode}
              onChange={(e) => setSwitchCode(formatSwitchCodeInput(e.target.value))}
              placeholder="SW-XXXX-XXXX-XXXX"
              className="rounded-2xl glass-input px-4 py-2"
            />
            <label htmlFor="profile-ds-code" className="text-sm font-semibold">Código do Nintendo 3DS</label>
            <input
              id="profile-ds-code"
              {...FIELDS.updateProfile.dsCode}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              aria-label="Código de amigo do Nintendo 3DS"
              value={dsCode}
              onChange={(e) => setDsCode(formatDsCodeInput(e.target.value))}
              placeholder="XXXX-XXXX-XXXX"
              className="rounded-2xl glass-input px-4 py-2"
            />
            <label htmlFor="profile-home-id" className="text-sm font-semibold">ID de amigo do Pokémon HOME</label>
            <input
              id="profile-home-id"
              {...FIELDS.updateProfile.homeId}
              type="text"
              autoComplete="off"
              aria-label="ID de amigo do Pokémon HOME"
              value={homeId}
              onChange={(e) => setHomeId(e.target.value)}
              placeholder="Seu ID de amigo do HOME"
              className="rounded-2xl glass-input px-4 py-2"
            />
            <label htmlFor="profile-champions-id" className="text-sm font-semibold">ID de amigo do Pokémon Champions</label>
            <input
              id="profile-champions-id"
              {...FIELDS.updateProfile.championsId}
              type="text"
              autoComplete="off"
              aria-label="ID de amigo do Pokémon Champions"
              value={championsId}
              onChange={(e) => setChampionsId(e.target.value)}
              placeholder="Seu ID de amigo do Champions"
              className="rounded-2xl glass-input px-4 py-2"
            />
            <label htmlFor="profile-tcg-pocket-id" className="text-sm font-semibold">ID de amigo do Pokémon TCG Pocket</label>
            <input
              id="profile-tcg-pocket-id"
              {...FIELDS.updateProfile.tcgPocketId}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              aria-label="ID de amigo do Pokémon TCG Pocket"
              value={tcgPocketId}
              onChange={(e) => setTcgPocketId(formatTcgPocketInput(e.target.value))}
              placeholder="XXXX-XXXX-XXXX-XXXX"
              className="rounded-2xl glass-input px-4 py-2"
            />
            <p className="text-xs text-[var(--dim)]">Deixe um campo em branco e salve pra remover aquele código do seu perfil.</p>
            <button type="submit" disabled={update.isPending} className="rounded-2xl glass-primary font-display font-bold py-2.5 disabled:opacity-60">
              Salvar códigos de amigo
            </button>
          </form>

          <h3 className="font-display font-bold mt-5">Trocar foto de perfil</h3>
          <p className="text-xs text-[var(--dim)] mt-1">
            🚫 Foto com nudez ou qualquer conteúdo ofensivo é totalmente proibida: a nova foto passa pela mesma análise da criação e é recusada se quebrar as regras.
          </p>
          <div className="flex flex-wrap gap-1.5 mt-2">
            {AVATAR_CHOICES.map((a) => (
              <button
                key={a}
                type="button"
                aria-label={`Usar avatar ${a}`}
                onClick={() => update.mutate({ avatar: a })}
                className="w-10 h-10 rounded-full glass-chip text-xl flex items-center justify-center"
              >
                {a}
              </button>
            ))}
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="rounded-full glass-chip px-4 text-sm font-semibold"
            >
              📷 Enviar foto
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              aria-label="Enviar nova foto de perfil"
              className="hidden"
              onChange={(e) => void onPickPhoto(e.target.files?.[0])}
            />
          </div>

          <h3 className="font-display font-bold mt-5">Trocar a senha</h3>
          <form onSubmit={submitPassword} className="flex flex-col gap-2 mt-2">
            <label htmlFor="profile-current-pass" className="text-sm font-semibold">Senha atual</label>
            <input
              id="profile-current-pass"
              type="password"
              aria-label="Senha atual"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="rounded-2xl glass-input px-4 py-2"
            />
            <label htmlFor="profile-new-pass" className="text-sm font-semibold">Nova senha</label>
            <input
              id="profile-new-pass"
              {...FIELDS.updateProfile.newPassword}
              type="password"
              aria-label="Nova senha"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="rounded-2xl glass-input px-4 py-2"
            />
            <button type="submit" disabled={update.isPending} className="rounded-2xl glass-primary font-display font-bold py-2.5 disabled:opacity-60">
              Salvar nova senha
            </button>
          </form>

          <h3 className="font-display font-bold mt-6">Regras e denúncias</h3>
          <div className="mt-2">
            <ClubRules />
          </div>
          <div className="mt-3">
            <ReportForm token={p.token} />
          </div>

          {p.user.role === "dev" && (
            <div className="mt-5">
              <h3 className="font-display font-bold">Denúncias recebidas (Dev)</h3>
              {reports.isPending ? (
                <p className="text-xs text-[var(--dim)] mt-1">Carregando denúncias…</p>
              ) : reports.data && reports.data.reports.length > 0 ? (
                <ul className="mt-2 flex flex-col gap-2">
                  {reports.data.reports.map((r) => (
                    <li key={r.id} className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5">
                      <p className="text-sm font-semibold">
                        @{r.targetUsername}
                        <span className="ml-2 text-[11px] font-normal text-[var(--dim)]">
                          {r.contentType === "foto_perfil" ? "Foto de perfil" : r.contentType === "nome_usuario" ? "Nome de usuário" : "Outro"} • {r.reason.replaceAll("_", " ")} • {r.status}
                        </span>
                      </p>
                      {r.details && <p className="text-xs text-[var(--dim)] mt-0.5">{r.details}</p>}
                      <p className="text-[11px] text-[var(--dim)]">{new Date(r.createdAt).toLocaleString("pt-BR")}</p>
                      {r.status === "pendente" && (
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          <button type="button" disabled={resolve.isPending} onClick={() => resolve.mutate({ reportId: r.id, action: "marcar_resolvida" })} className="rounded-full border border-[var(--border)] px-2.5 py-1 text-xs font-semibold disabled:opacity-60">Marcar resolvida</button>
                          <button type="button" disabled={resolve.isPending} onClick={() => resolve.mutate({ reportId: r.id, action: "remover_foto" })} className="rounded-full border border-[var(--border)] px-2.5 py-1 text-xs font-semibold disabled:opacity-60">Remover a foto</button>
                          <button type="button" disabled={resolve.isPending} onClick={() => resolve.mutate({ reportId: r.id, action: "banir_conta" })} className="rounded-full bg-red-600 text-white px-2.5 py-1 text-xs font-semibold disabled:opacity-60">Banir a conta</button>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-[var(--dim)] mt-1">Nenhuma denúncia recebida por enquanto.</p>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={p.onLogout}
            className="mt-5 w-full rounded-2xl glass-card text-red-600 font-display font-bold py-2.5"
          >
            Sair da conta
          </button>
        </div>
      )}

      {section === "perfil" && (
        <form onSubmit={submitShowcase} className="mt-4">
          <p className="text-xs text-[var(--dim)]">
            Sua vitrine aparece pra todo mundo na bolinha do seu perfil, na Início — igual à página de perfil da Steam.
          </p>

          <div className="mt-4">
            <LoyaltyCard user={p.user} />
          </div>

          <h3 className="font-display font-bold mt-5">Meu tipo preferido</h3>
          <p className="text-xs text-[var(--dim)] mt-1">
            É o tipo que entra no seu título quando você virar Mestre, aos 18 meses de clube: “Mestre do tipo …”. Escolha já o seu e salve a vitrine.
          </p>
          <div className="grid grid-cols-3 gap-1.5 mt-2" role="group" aria-label="Escolher o meu tipo preferido">
            {Object.entries(TYPE_PT).map(([slug, name]) => (
              <button
                key={slug}
                type="button"
                aria-pressed={favType === slug}
                aria-label={`Escolher ${name} como meu tipo preferido`}
                onClick={() => setFavType((cur) => (cur === slug ? "" : slug))}
                className={`rounded-xl px-2 py-2 text-xs font-bold ${favType === slug ? "glass-primary" : "glass-chip"}`}
              >
                {name}
              </button>
            ))}
          </div>
          {favType ? (
            <p className="text-xs text-[var(--dim)] mt-1.5" role="status">
              Tipo preferido: <strong className="text-[var(--text)]">{TYPE_PT[favType] ?? favType}</strong>
              {p.user.loyaltyRankId === "mestre"
                ? " — já aparece no seu título de Mestre, abaixo do seu nome."
                : " — vai aparecer no seu título quando você virar Mestre."}{" "}
              Toque no tipo de novo pra limpar.
            </p>
          ) : (
            <p className="text-xs text-[var(--dim)] mt-1.5">Nenhum tipo escolhido: por enquanto, o título final fica “Mestre Pokémon”.</p>
          )}

          <h3 className="font-display font-bold mt-5">Aparecer online</h3>
          <label className="flex items-center gap-3 mt-2 rounded-2xl glass-card px-3 py-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={hideOnline}
              onChange={(e) => setHideOnline(e.target.checked)}
              className="w-5 h-5 shrink-0"
              aria-label="Não mostrar quando eu estiver online"
            />
            <span className="text-sm">
              <strong>Não mostrar que estou online</strong>
              <span className="block text-xs text-[var(--dim)]">Sua bolinha fica amarela 🟡 em vez de verde, mesmo com o app aberto.</span>
            </span>
          </label>

          <h3 className="font-display font-bold mt-5">Jogo que estou jogando</h3>
          <label htmlFor="profile-playing" className="sr-only">Jogo que você está jogando agora</label>
          <input
            id="profile-playing"
            {...FIELDS.updateProfile.currentlyPlaying}
            type="text"
            list="pkc-game-names"
            value={playing}
            onChange={(e) => setPlaying(e.target.value)}
            placeholder="Ex.: Pokémon Legends: Z-A"
            className="rounded-2xl glass-input px-4 py-2 mt-2 w-full"
          />
          <datalist id="pkc-game-names">
            {GAME_CATALOG.map((g) => <option key={g.slug} value={g.name} />)}
          </datalist>

          <h3 className="font-display font-bold mt-5">Pokémon parceiro</h3>
          {fav ? (
            <div className="flex items-center gap-3 mt-2 rounded-2xl glass-card px-3 py-2.5">
              <img src={artworkUrl(fav.id)} alt={`Arte oficial de ${fav.name}`} className="w-14 h-14 object-contain shrink-0" />
              <p className="font-display font-bold">{fav.name}</p>
              <button
                type="button"
                onClick={() => setFav(null)}
                aria-label="Remover o Pokémon parceiro"
                className="ml-auto rounded-full glass-chip px-3 py-1.5 text-xs font-semibold"
              >
                Remover
              </button>
            </div>
          ) : (
            <p className="text-xs text-[var(--dim)] mt-1">Nenhum parceiro escolhido ainda. Busque abaixo e toque num Pokémon pra escolher.</p>
          )}
          <label htmlFor="profile-fav-search" className="sr-only">Buscar Pokémon parceiro</label>
          <input
            id="profile-fav-search"
            type="search"
            value={favSearch}
            onChange={(e) => setFavSearch(e.target.value)}
            placeholder="Buscar Pokémon… (ex.: pikachu, charizard)"
            className="rounded-2xl glass-input px-4 py-2 mt-2 w-full"
          />
          {favSearch.trim() && (
            <div className="flex flex-col gap-1.5 mt-2">
              {favResults.length > 0 ? favResults.map((e) => (
                <button
                  key={e.id}
                  type="button"
                  onClick={() => { setFav({ id: e.id, name: prettyName(e.name) }); setFavSearch(""); }}
                  aria-label={`Escolher ${prettyName(e.name)} como Pokémon parceiro`}
                  className="flex items-center gap-3 rounded-2xl glass-card px-3 py-2 text-left"
                >
                  <img src={artworkUrl(e.id)} alt="" className="w-10 h-10 object-contain shrink-0" loading="lazy" />
                  <span className="text-sm font-semibold">{prettyName(e.name)}</span>
                  <span className="ml-auto text-xs text-[var(--dim)]">Nº {e.id}</span>
                </button>
              )) : (
                <p className="text-xs text-[var(--dim)]">
                  {dexQueries.some((q) => q.isPending) ? "Carregando a Pokédex…" : "Nenhum Pokémon encontrado com essa busca."}
                </p>
              )}
            </div>
          )}

          <h3 className="font-display font-bold mt-5">Jogos que já zerei</h3>
          <p className="text-xs text-[var(--dim)] mt-1">Marque os jogos da lista que você já zerou.</p>
          <div className="grid grid-cols-2 gap-1.5 mt-2 max-h-56 overflow-y-auto pr-1">
            {GAME_CATALOG.map((g) => (
              <label key={g.slug} className="flex items-center gap-2 rounded-xl glass-chip px-2.5 py-2 cursor-pointer text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={completed.includes(g.slug)}
                  onChange={(e) => setCompleted((cur) => (e.target.checked ? [...cur, g.slug] : cur.filter((s) => s !== g.slug)))}
                  className="w-4 h-4 shrink-0"
                  aria-label={`Marcar ${g.name} como zerado`}
                />
                <span className="leading-tight">{g.name}</span>
              </label>
            ))}
          </div>

          <h3 className="font-display font-bold mt-5">Meus saves no PKVault</h3>
          <p className="text-xs text-[var(--dim)] mt-1">
            Se você usa o PKVault, conte aqui as horas de cada save e os Pokémon que você tem nele.
          </p>
          <div className="flex flex-col gap-3 mt-2">
            {saves.map((s, i) => (
              <fieldset key={i} className="rounded-2xl glass-card p-3">
                <legend className="text-xs font-bold px-1">Save {i + 1}</legend>
                <label htmlFor={`save-game-${i}`} className="text-xs font-semibold">Jogo do save</label>
                <input
                  id={`save-game-${i}`}
                  type="text"
                  list="pkc-game-names"
                  maxLength={80}
                  value={s.game}
                  onChange={(e) => setSaves((cur) => cur.map((x, j) => (j === i ? { ...x, game: e.target.value } : x)))}
                  placeholder="Ex.: Pokémon Scarlet"
                  className="rounded-xl glass-input px-3 py-2 mt-1 w-full"
                />
                <label htmlFor={`save-hours-${i}`} className="text-xs font-semibold block mt-2">Horas jogadas</label>
                <input
                  id={`save-hours-${i}`}
                  type="number"
                  min={0}
                  max={100000}
                  step="any"
                  inputMode="decimal"
                  value={s.hours}
                  onChange={(e) => setSaves((cur) => cur.map((x, j) => (j === i ? { ...x, hours: e.target.value } : x)))}
                  placeholder="0"
                  className="rounded-xl glass-input px-3 py-2 mt-1 w-full"
                />
                <label htmlFor={`save-pokemon-${i}`} className="text-xs font-semibold block mt-2">Pokémon que você tem (separados por vírgula)</label>
                <input
                  id={`save-pokemon-${i}`}
                  type="text"
                  value={s.pokemon}
                  onChange={(e) => setSaves((cur) => cur.map((x, j) => (j === i ? { ...x, pokemon: e.target.value } : x)))}
                  placeholder="Ex.: Pikachu, Charizard, Lucario"
                  className="rounded-xl glass-input px-3 py-2 mt-1 w-full"
                />
                <button
                  type="button"
                  onClick={() => setSaves((cur) => cur.filter((_, j) => j !== i))}
                  aria-label={`Remover o save ${i + 1}`}
                  className="mt-2 rounded-full glass-chip px-3 py-1.5 text-xs font-semibold text-red-600"
                >
                  Remover este save
                </button>
              </fieldset>
            ))}
            <button
              type="button"
              onClick={() => setSaves((cur) => [...cur, { game: "", hours: "", pokemon: "" }])}
              disabled={saves.length >= 30}
              className="rounded-2xl glass-chip font-display font-bold py-2.5 disabled:opacity-60"
            >
              + Adicionar um save
            </button>
          </div>

          <button type="submit" disabled={update.isPending} className="rounded-2xl glass-primary font-display font-bold py-2.5 disabled:opacity-60 mt-5 w-full">
            Salvar minha vitrine
          </button>
        </form>
      )}

      {section === "acessibilidade" && (
        <div className="mt-4 flex flex-col gap-4">
          <fieldset>
            <legend className="text-sm font-semibold">Tema</legend>
            <div className="flex gap-2 mt-2">
              {([
                ["auto", "Automático"],
                ["light", "Claro"],
                ["dark", "Escuro"],
              ] as [ThemeMode, string][]).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={p.theme === mode}
                  onClick={() => p.setTheme(mode)}
                  className={`flex-1 rounded-full px-2 py-2 text-sm font-semibold ${p.theme === mode ? "glass-primary" : "glass-chip"}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="text-sm font-semibold">Tamanho do texto</legend>
            <div className="flex gap-2 mt-2">
              {([
                ["normal", "Normal"],
                ["large", "Grande"],
              ] as [FontMode, string][]).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={p.font === mode}
                  onClick={() => p.setFont(mode)}
                  className={`flex-1 rounded-full px-2 py-2 text-sm font-semibold ${p.font === mode ? "glass-primary" : "glass-chip"}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="text-sm font-semibold">Idioma da navegação</legend>
            <div className="flex gap-2 mt-2">
              {([
                ["pt", "Português"],
                ["en", "English"],
              ] as [LangMode, string][]).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={p.lang === mode}
                  onClick={() => p.setLang(mode)}
                  className={`flex-1 rounded-full px-2 py-2 text-sm font-semibold ${p.lang === mode ? "glass-primary" : "glass-chip"}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="text-xs text-[var(--dim)] mt-2">O idioma muda os botões de navegação; o conteúdo do clube segue em português.</p>
          </fieldset>
          <fieldset>
            <legend className="text-sm font-semibold">Botão do Rotom</legend>
            <p className="text-xs text-[var(--dim)] mt-1">
              O botão do Rotom é móvel: segure e arraste ele pra qualquer canto da tela, pra não ficar em cima da barra inferior nem de outro botão. A posição fica salva neste aparelho.
            </p>
            <button
              type="button"
              onClick={() => { resetRotomPosition(); setMsg("Pronto! O botão do Rotom voltou pro canto padrão."); setError(""); }}
              className="mt-2 w-full rounded-2xl glass-chip font-display font-bold py-2.5"
            >
              Voltar o Rotom pro canto padrão
            </button>
          </fieldset>
        </div>
      )}
    </PanelShell>
  );
}
