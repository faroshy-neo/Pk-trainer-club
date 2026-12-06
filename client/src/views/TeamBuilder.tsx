import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import itemsData from "../data/champions-items.json";
import movesData from "../data/champions-moves.json";
import rosterData from "../data/champions-roster.json";
import { api, artworkUrl, prettyName, spriteUrl, STAT_PT, TYPE_PT } from "../lib";

// ---------- Dados do Pokémon Champions (Serebii, conferido em dez/2026) ----------
// Elenco jogável, Mega Evoluções, itens seguráveis e golpes utilizáveis do
// Pokémon Champions. Atributos e habilidades vêm da PokéAPI.

type AbilityRef = { name: string; hidden: boolean };
type RosterMon = {
  dex: number;
  name: string;
  form: string;
  types: string[];
  pokeId: number;
  pokeSlug: string;
  stats: Record<string, number> | null;
  abilities: AbilityRef[];
};
type MegaForm = {
  name: string;
  types: string[];
  pokeId: number | null;
  stats: Record<string, number> | null;
  abilities: AbilityRef[];
  stoneSprite: string;
};
type ChampItem = { name: string; effect: string; source: string; cat: string };
type ChampMove = {
  name: string;
  slug: string;
  type: string;
  cat: string;
  pp: number | null;
  power: number | null;
  acc: number | null;
  effect: string;
};

const ROSTER = (rosterData as unknown as { roster: RosterMon[]; megas: Record<string, MegaForm[]> }).roster;
const MEGAS = (rosterData as unknown as { roster: RosterMon[]; megas: Record<string, MegaForm[]> }).megas;
const ITEMS = itemsData as unknown as ChampItem[];
const MOVES = movesData as unknown as ChampMove[];
const MOVE_BY_SLUG = new Map(MOVES.map((m) => [m.slug, m]));
const MEGA_COUNT = Object.values(MEGAS).reduce((acc, v) => acc + v.length, 0);
const STONES = ITEMS.filter((i) => i.cat === "mega");

const ALL_TYPES = Object.keys(TYPE_PT);
const STAT_KEYS = ["hp", "attack", "defense", "special-attack", "special-defense", "speed"] as const;
type StatKey = (typeof STAT_KEYS)[number];
const SP_MAX_STAT = 32;
const SP_MAX_TOTAL = 66;

// Tabela de tipos: atacante -> defensor -> multiplicador (só o que foge de ×1).
const CHART: Record<string, Record<string, number>> = {
  normal: { rock: 0.5, ghost: 0, steel: 0.5 },
  fire: { fire: 0.5, water: 0.5, grass: 2, ice: 2, bug: 2, rock: 0.5, dragon: 0.5, steel: 2 },
  water: { fire: 2, water: 0.5, grass: 0.5, ground: 2, rock: 2, dragon: 0.5 },
  electric: { water: 2, electric: 0.5, grass: 0.5, ground: 0, flying: 2, dragon: 0.5 },
  grass: { fire: 0.5, water: 2, grass: 0.5, poison: 0.5, ground: 2, flying: 0.5, bug: 0.5, rock: 2, dragon: 0.5, steel: 0.5 },
  ice: { fire: 0.5, water: 0.5, grass: 2, ice: 0.5, ground: 2, flying: 2, dragon: 2, steel: 0.5 },
  fighting: { normal: 2, ice: 2, poison: 0.5, flying: 0.5, psychic: 0.5, bug: 0.5, rock: 2, ghost: 0, dark: 2, steel: 2, fairy: 0.5 },
  poison: { grass: 2, poison: 0.5, ground: 0.5, rock: 0.5, ghost: 0.5, steel: 0, fairy: 2 },
  ground: { fire: 2, electric: 2, grass: 0.5, poison: 2, flying: 0, bug: 0.5, rock: 2, steel: 2 },
  flying: { electric: 0.5, grass: 2, fighting: 2, bug: 2, rock: 0.5, steel: 0.5 },
  psychic: { fighting: 2, poison: 2, psychic: 0.5, dark: 0, steel: 0.5 },
  bug: { fire: 0.5, grass: 2, fighting: 0.5, poison: 0.5, flying: 0.5, psychic: 2, ghost: 0.5, dark: 2, steel: 0.5, fairy: 0.5 },
  rock: { fire: 2, ice: 2, fighting: 0.5, ground: 0.5, flying: 2, bug: 2, steel: 0.5 },
  ghost: { normal: 0, psychic: 2, ghost: 2, dark: 0.5 },
  dragon: { dragon: 2, steel: 0.5, fairy: 0 },
  dark: { fighting: 0.5, psychic: 2, ghost: 2, dark: 0.5, fairy: 0.5 },
  steel: { fire: 0.5, water: 0.5, electric: 0.5, ice: 2, rock: 2, steel: 0.5, fairy: 2 },
  fairy: { fire: 0.5, fighting: 2, poison: 0.5, dragon: 2, dark: 2, steel: 0.5 },
};

function effectiveness(defTypes: string[]): { type: string; mult: number }[] {
  return ALL_TYPES.map((atk) => {
    let mult = 1;
    for (const def of defTypes) mult *= CHART[atk]?.[def] ?? 1;
    return { type: atk, mult };
  });
}

function moveEffectiveness(moveType: string, defType: string): number {
  return CHART[moveType]?.[defType] ?? 1;
}

// ---------- Naturezas ----------
type Nature = { name: string; up: StatKey | null; down: StatKey | null };
const NATURES: Nature[] = [
  { name: "Hardy", up: null, down: null },
  { name: "Lonely", up: "attack", down: "defense" },
  { name: "Brave", up: "attack", down: "speed" },
  { name: "Adamant", up: "attack", down: "special-attack" },
  { name: "Naughty", up: "attack", down: "special-defense" },
  { name: "Bold", up: "defense", down: "attack" },
  { name: "Docile", up: null, down: null },
  { name: "Relaxed", up: "defense", down: "speed" },
  { name: "Impish", up: "defense", down: "special-attack" },
  { name: "Lax", up: "defense", down: "special-defense" },
  { name: "Timid", up: "speed", down: "attack" },
  { name: "Hasty", up: "speed", down: "defense" },
  { name: "Serious", up: null, down: null },
  { name: "Jolly", up: "speed", down: "special-attack" },
  { name: "Naive", up: "speed", down: "special-defense" },
  { name: "Modest", up: "special-attack", down: "attack" },
  { name: "Mild", up: "special-attack", down: "defense" },
  { name: "Quiet", up: "special-attack", down: "speed" },
  { name: "Bashful", up: null, down: null },
  { name: "Rash", up: "special-attack", down: "special-defense" },
  { name: "Calm", up: "special-defense", down: "attack" },
  { name: "Gentle", up: "special-defense", down: "defense" },
  { name: "Sassy", up: "special-defense", down: "speed" },
  { name: "Careful", up: "special-defense", down: "special-attack" },
  { name: "Quirky", up: null, down: null },
];
const NATURE_BY_NAME = new Map(NATURES.map((n) => [n.name, n]));

// ---------- Time ----------
export type Member = {
  pokeSlug: string;
  mega: string;
  ability: string;
  nature: string;
  item: string;
  moves: string[];
  sp: Record<string, number>;
};
type Team = { id: string; name: string; members: (Member | null)[] };

const STORAGE_KEY = "pkc_champions_teams_v1";

function emptyMember(mon: RosterMon): Member {
  return {
    pokeSlug: mon.pokeSlug,
    mega: "",
    ability: mon.abilities[0]?.name ?? "",
    nature: "Serious",
    item: "",
    moves: [],
    sp: {},
  };
}

function newTeam(name: string): Team {
  return { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, name, members: [null, null, null, null, null, null] };
}

function loadTeams(): { teams: Team[]; activeId: string } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { teams: Team[]; activeId: string };
      if (Array.isArray(parsed.teams) && parsed.teams.length > 0) return parsed;
    }
  } catch { /* ignore */ }
  const t = newTeam("Meu time 1");
  return { teams: [t], activeId: t.id };
}

function monOf(member: Member | null): RosterMon | null {
  if (!member) return null;
  return ROSTER.find((r) => r.pokeSlug === member.pokeSlug) ?? null;
}
function megaOf(member: Member | null, mon: RosterMon | null): MegaForm | null {
  if (!member || !mon || !member.mega) return null;
  const baseSlug = mon.pokeSlug.split("-")[0] ?? "";
  // megas estão indexadas pelo slug da espécie no Serebii (ex.: "charizard")
  const candidates = [mon.pokeSlug, baseSlug, mon.name.toLowerCase().replace(/[^a-z]+/g, "-")];
  for (const c of candidates) {
    const list = MEGAS[c];
    const found = list?.find((m) => m.name === member.mega);
    if (found) return found;
  }
  return null;
}
function megasFor(mon: RosterMon): MegaForm[] {
  const baseSlug = mon.name.toLowerCase().replace(/[^a-z]+/g, "-").replace(/^-|-$/g, "");
  return MEGAS[baseSlug] ?? MEGAS[mon.pokeSlug] ?? [];
}
function displayName(mon: RosterMon): string {
  return mon.form ? `${mon.name} ${mon.form}` : mon.name;
}
function effectiveTypes(member: Member, mon: RosterMon): string[] {
  return megaOf(member, mon)?.types ?? mon.types;
}
function effectiveStats(member: Member, mon: RosterMon): Record<string, number> | null {
  const mega = megaOf(member, mon);
  return mega?.stats ?? mon.stats;
}
function effectiveAbilities(member: Member, mon: RosterMon): AbilityRef[] {
  const mega = megaOf(member, mon);
  return mega?.abilities && mega.abilities.length > 0 ? mega.abilities : mon.abilities;
}
function stoneFor(megaName: string, mon: RosterMon): string {
  const hit = STONES.find((s) => s.effect.includes(megaName)) ?? STONES.find((s) => s.effect.includes(`allows ${mon.name} to Mega Evolve`));
  return hit?.name ?? "";
}

/** Atributos finais no nível 50 do Champions: HP = base + SP + 75; demais = ⌊(base + SP + 20) × natureza⌋. */
function finalStats(member: Member, mon: RosterMon): Record<string, number> | null {
  const base = effectiveStats(member, mon);
  if (!base) return null;
  const nature = NATURE_BY_NAME.get(member.nature);
  const out: Record<string, number> = {};
  for (const k of STAT_KEYS) {
    const b = base[k] ?? 0;
    const sp = member.sp[k] ?? 0;
    if (k === "hp") out[k] = b + sp + 75;
    else {
      const mult = nature?.up === k ? 1.1 : nature?.down === k ? 0.9 : 1;
      out[k] = Math.floor((b + sp + 20) * mult);
    }
  }
  return out;
}
function finalSpeed(member: Member, mon: RosterMon): number | null {
  const fs = finalStats(member, mon);
  if (!fs) return null;
  const base = fs["speed"] ?? 0;
  return member.item === "Choice Scarf" ? Math.floor(base * 1.5) : base;
}
function spTotal(member: Member): number {
  return STAT_KEYS.reduce((acc, k) => acc + (member.sp[k] ?? 0), 0);
}
function typePt(t: string): string {
  return TYPE_PT[t] ?? prettyName(t);
}
function TypeChips({ types }: { types: string[] }) {
  return (
    <span className="inline-flex flex-wrap gap-1">
      {types.map((t) => (
        <span key={t} className="rounded-full bg-[var(--accent-soft)] text-[var(--accent)] font-semibold text-[11px] px-2 py-0.5">{typePt(t)}</span>
      ))}
    </span>
  );
}

// ---------- Análise do time ----------
function analyzeTeam(team: Team) {
  const filled = team.members
    .map((m) => ({ member: m, mon: m ? monOf(m) : null }))
    .filter((x): x is { member: Member; mon: RosterMon } => !!x.member && !!x.mon);
  const defRows = ALL_TYPES.map((atk) => {
    let weak = 0, resist = 0, immune = 0;
    for (const { member, mon } of filled) {
      const mult = effectiveness(effectiveTypes(member, mon)).find((e) => e.type === atk)?.mult ?? 1;
      if (mult > 1) weak++;
      else if (mult === 0) immune++;
      else if (mult < 1) resist++;
    }
    return { type: atk, weak, resist, immune };
  });
  const covered = new Set<string>();
  for (const { member } of filled) {
    for (const slug of member.moves) {
      const mv = MOVE_BY_SLUG.get(slug);
      if (!mv || mv.cat === "status" || !mv.power) continue;
      for (const def of ALL_TYPES) if (moveEffectiveness(mv.type, def) > 1) covered.add(def);
    }
  }
  const uncovered = ALL_TYPES.filter((t) => !covered.has(t));
  const tips: string[] = [];
  for (const r of defRows) {
    if (filled.length >= 4 && r.weak >= 3) tips.push(`⚠️ ${r.weak} Pokémon do time são fracos a ${typePt(r.type)}. Um atacante de ${typePt(r.type)} pode derrubar meio time — considere um Pokémon que resista a esse tipo.`);
    else if (filled.length >= 4 && r.weak >= 2 && r.resist === 0 && r.immune === 0) tips.push(`Ninguém do time resiste a ${typePt(r.type)} e ${r.weak} são fracos a ele. Vale trocar alguém por um tipo que segure ${typePt(r.type)}.`);
  }
  if (filled.length >= 4 && uncovered.length > 0 && uncovered.length <= 8) {
    tips.push(`Seus golpes de dano não acertam super eficaz em: ${uncovered.map(typePt).join(", ")}. Um golpe de cobertura desses tipos ajuda contra Pokémon que o resto do time não derruba.`);
  }
  const megaStones = filled.filter(({ member }) => STONES.some((s) => s.name === member.item)).length;
  if (megaStones > 1) tips.push("Só um Pokémon Mega Evolui por batalha. Com mais de uma Mega Stone no time, as outras viram peso morto — troque as pedras extras por itens úteis.");
  const itemCounts = new Map<string, number>();
  for (const { member } of filled) if (member.item) itemCounts.set(member.item, (itemCounts.get(member.item) ?? 0) + 1);
  for (const [item, n] of itemCounts) if (n > 1) tips.push(`${item} está repetido em ${n} Pokémon. Variar os itens costuma render mais: cada item tem um papel (sobreviver, curar, acelerar…).`);
  const attackers = filled.filter(({ member, mon }) => {
    const st = effectiveStats(member, mon);
    return st && Math.max(st["attack"] ?? 0, st["special-attack"] ?? 0) >= 100;
  });
  if (filled.length >= 4 && attackers.length <= 2) tips.push("O time tem poucos atacantes fortes. Misture pelo menos um atacante físico e um especial pra não travar num Pokémon de defesa alta.");
  const hasStatus = filled.some(({ member }) => member.moves.some((s) => MOVE_BY_SLUG.get(s)?.cat === "status"));
  if (filled.length >= 4 && !hasStatus) tips.push("Nenhum golpe de suporte/status no time. Golpes como Stealth Rock, Will-O-Wisp, Thunder Wave ou um golpe de aumento (Swords Dance, Nasty Plot) viram partidas.");
  if (filled.length > 0 && filled.length < 6) tips.push(`Faltam ${6 - filled.length} Pokémon pra fechar o time de 6 do Champions.`);
  return { filled, defRows, uncovered, tips };
}

// ---------- Exportar / importar (formato texto estilo Showdown) ----------
function exportTeam(team: Team): string {
  const lines: string[] = [];
  for (const m of team.members) {
    const mon = monOf(m);
    if (!m || !mon) continue;
    const mega = megaOf(m, mon);
    const name = mega ? mega.name.replace(/^Mega /, "") + " (Mega)" : displayName(mon);
    lines.push(`${name}${m.item ? ` @ ${m.item}` : ""}`);
    if (m.ability) lines.push(`Habilidade: ${prettyName(m.ability)}`);
    lines.push(`Natureza: ${m.nature}`);
    const spParts = STAT_KEYS.filter((k) => (m.sp[k] ?? 0) > 0).map((k) => `${m.sp[k]} ${STAT_PT[k] ?? k}`);
    if (spParts.length) lines.push(`Stat Points: ${spParts.join(" / ")} (total ${spTotal(m)}/66)`);
    for (const slug of m.moves) {
      const mv = MOVE_BY_SLUG.get(slug);
      if (mv) lines.push(`- ${mv.name}`);
    }
    lines.push("");
  }
  return lines.join("\n").trim();
}

function importTeam(text: string): (Member | null)[] {
  const members: (Member | null)[] = [null, null, null, null, null, null];
  const blocks = text.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  let slot = 0;
  for (const block of blocks) {
    if (slot >= 6) break;
    const blockLines = block.split("\n").map((l) => l.trim()).filter(Boolean);
    const first = blockLines[0] ?? "";
    const namePart = (first.split("@")[0] ?? "").trim().toLowerCase();
    const itemPart = (first.split("@")[1] ?? "").trim();
    const mon = ROSTER.find((r) => {
      const dn = displayName(r).toLowerCase();
      return namePart === dn || namePart === r.name.toLowerCase() || namePart.replace(/-alola$/, " de alola") === dn || namePart.replace(/-hisui$/, " de hisui") === dn || namePart.replace(/-galar$/, " de galar") === dn;
    });
    if (!mon) continue;
    const member = emptyMember(mon);
    const item = ITEMS.find((i) => i.name.toLowerCase() === itemPart.toLowerCase());
    if (item) member.item = item.name;
    for (const line of blockLines.slice(1)) {
      if (line.startsWith("-")) {
        const mvName = line.slice(1).trim().toLowerCase();
        const mv = MOVES.find((x) => x.name.toLowerCase() === mvName);
        if (mv && member.moves.length < 4) member.moves.push(mv.slug);
      } else if (/stat points|^evs?\s*:/i.test(line)) {
        // Linha que o próprio exportar gera ("Stat Points: 32 Ataque /
        // 32 Velocidade / 2 HP (total 66/66)"): sem ler ela, exportar e
        // importar de volta perdia todo o treino do Pokémon.
        const body = (line.split(":")[1] ?? "").replace(/\(total[^)]*\)/i, "");
        const labelToKey: Record<string, StatKey> = {
          hp: "hp",
          ataque: "attack", attack: "attack", atk: "attack",
          defesa: "defense", defense: "defense", def: "defense",
          "atq. esp.": "special-attack", "special attack": "special-attack", spa: "special-attack",
          "def. esp.": "special-defense", "special defense": "special-defense", spd: "special-defense",
          velocidade: "speed", speed: "speed", spe: "speed",
        };
        for (const part of body.split("/")) {
          const m = /(\d+)\s+(.+)/.exec(part.trim());
          if (!m) continue;
          const key = labelToKey[(m[2] ?? "").trim().toLowerCase()];
          if (key) member.sp[key] = Math.min(SP_MAX_STAT, Number(m[1]));
        }
        if (spTotal(member) > SP_MAX_TOTAL) member.sp = {};
      } else if (/nature/i.test(line)) {
        const nat = NATURES.find((n) => line.toLowerCase().includes(n.name.toLowerCase()));
        if (nat) member.nature = nat.name;
      } else if (/habilidade|ability/i.test(line)) {
        const ab = line.split(":")[1]?.trim().toLowerCase().replace(/\s+/g, "-") ?? "";
        if (mon.abilities.some((a) => a.name === ab)) member.ability = ab;
      }
    }
    members[slot] = member;
    slot++;
  }
  return members;
}

// ---------- Tela principal ----------
export function TeamBuilderView() {
  const [store, setStore] = useState(loadTeams);
  const [editing, setEditing] = useState<number | null>(null);
  const [showGuide, setShowGuide] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [importText, setImportText] = useState("");
  const [exportText, setExportText] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(store)); } catch { /* ignore */ }
  }, [store]);

  const team = store.teams.find((t) => t.id === store.activeId) ?? store.teams[0];
  if (!team) return null;
  const analysis = analyzeTeam(team);

  function updateTeam(next: Team) {
    setStore((s) => ({ ...s, teams: s.teams.map((t) => (t.id === next.id ? next : t)) }));
  }
  function setMember(idx: number, member: Member | null) {
    if (!team) return;
    const members = [...team.members];
    members[idx] = member;
    updateTeam({ ...team, members });
  }
  function addTeam() {
    const t = newTeam(`Meu time ${store.teams.length + 1}`);
    setStore((s) => ({ teams: [...s.teams, t], activeId: t.id }));
  }
  function deleteTeam() {
    if (store.teams.length <= 1 || !team) return;
    const teams = store.teams.filter((t) => t.id !== team.id);
    setStore({ teams, activeId: teams[0]?.id ?? "" });
  }
  async function copyExport() {
    if (!team) return;
    const text = exportTeam(team);
    setExportText(text);
    try {
      await navigator.clipboard.writeText(text);
      setNotice("Time copiado! É só colar onde quiser.");
    } catch {
      setNotice("O time está no quadro abaixo — selecione e copie.");
    }
  }
  function doImport() {
    if (!team) return;
    const members = importTeam(importText);
    const count = members.filter(Boolean).length;
    if (count === 0) {
      setNotice("Não reconheci nenhum Pokémon do Champions nesse texto. Confira os nomes (em inglês, como no jogo).");
      return;
    }
    updateTeam({ ...team, members });
    setShowImport(false);
    setNotice(`Time importado: ${count} Pokémon reconhecidos. Confira golpes, itens e Stat Points de cada um.`);
  }

  return (
    <div>
      <section className="glass-hero rounded-[28px] p-5">
        <h2 className="font-display font-bold text-2xl leading-tight relative z-[1]">Monte seu time do Pokémon Champions</h2>
        <p className="text-sm text-[#dbe4f3] mt-1 relative z-[1]">
          Todos os {ROSTER.length} Pokémon jogáveis do Champions (com as {MEGA_COUNT} Mega Evoluções), os {MOVES.length} golpes e os {ITEMS.length} itens do jogo — com fraquezas do time, cobertura e dicas pra quem está começando no competitivo.
        </p>
        <p className="text-xs text-[#b9c9e4] mt-2 relative z-[1]">
          Elenco, golpes e itens conferidos no Serebii (dez/2026); atributos e habilidades da PokéAPI. Seus times ficam salvos neste aparelho.
        </p>
      </section>

      {/* Seletor de times */}
      <div className="flex gap-2 overflow-x-auto pb-1 mt-4" role="tablist" aria-label="Seus times">
        {store.teams.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={t.id === team.id}
            onClick={() => setStore((s) => ({ ...s, activeId: t.id }))}
            className={`shrink-0 rounded-full px-4 py-2 font-display font-bold text-sm ${t.id === team.id ? "glass-primary" : "glass-chip"}`}
          >
            {t.name}
          </button>
        ))}
        <button type="button" onClick={addTeam} className="shrink-0 rounded-full px-4 py-2 font-display font-bold text-sm glass-chip" aria-label="Criar um novo time">
          + Novo time
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-2 mt-2">
        <label htmlFor="team-name" className="sr-only">Nome do time</label>
        <input
          id="team-name"
          type="text"
          value={team.name}
          maxLength={40}
          onChange={(e) => updateTeam({ ...team, name: e.target.value })}
          className="rounded-xl glass-input px-3 py-1.5 text-sm font-semibold flex-1 min-w-[10rem]"
        />
        {store.teams.length > 1 && (
          <button type="button" onClick={deleteTeam} className="rounded-xl glass-chip px-3 py-1.5 text-sm font-semibold text-red-600">Apagar time</button>
        )}
        <button type="button" onClick={() => void copyExport()} className="rounded-xl glass-chip px-3 py-1.5 text-sm font-semibold">📋 Copiar time</button>
        <button type="button" onClick={() => setShowImport((v) => !v)} aria-expanded={showImport} className="rounded-xl glass-chip px-3 py-1.5 text-sm font-semibold">📥 Importar</button>
      </div>
      {notice && <p role="status" className="text-sm bg-[var(--accent-soft)] text-[var(--accent)] rounded-xl px-3 py-2 mt-2">{notice}</p>}
      {exportText && (
        <label className="block mt-2">
          <span className="sr-only">Time em texto pra copiar</span>
          <textarea readOnly value={exportText} rows={8} className="w-full rounded-2xl glass-input px-3 py-2 text-xs font-mono" onFocus={(e) => e.target.select()} />
        </label>
      )}
      {showImport && (
        <div className="glass-card rounded-[22px] p-4 mt-2">
          <label htmlFor="team-import" className="font-display font-bold text-sm">Colar um time em texto</label>
          <p className="text-xs text-[var(--dim)] mt-1">Formato estilo Showdown: uma linha com o nome do Pokémon (em inglês) e o item, e os golpes começando com “-”. Habilidade e natureza também são lidos quando aparecem.</p>
          <textarea
            id="team-import"
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            rows={7}
            placeholder={"Garchomp @ Leftovers\n- Earthquake\n- Dragon Claw\n- Swords Dance\n- Fire Fang"}
            className="w-full rounded-2xl glass-input px-3 py-2 text-xs font-mono mt-2"
          />
          <button type="button" onClick={doImport} className="mt-2 rounded-xl glass-primary font-display font-bold px-4 py-2 text-sm">Importar pra este time</button>
        </div>
      )}

      {/* Slots do time */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-4">
        {team.members.map((m, idx) => {
          const mon = monOf(m);
          const mega = m && mon ? megaOf(m, mon) : null;
          const fs = m && mon ? finalStats(m, mon) : null;
          return (
            <article key={idx} className="glass-card rounded-[22px] p-4">
              <p className="text-[11px] font-bold text-[var(--dim)]">POKÉMON {idx + 1} DE 6</p>
              {m && mon ? (
                <>
                  <div className="flex items-center gap-3 mt-1">
                    <img
                      src={artworkUrl(mega?.pokeId ?? mon.pokeId)}
                      alt={`Arte oficial de ${mega?.name ?? displayName(mon)}`}
                      loading="lazy"
                      className="w-20 h-20 object-contain shrink-0"
                      onError={(ev) => { ev.currentTarget.src = spriteUrl(mega?.pokeId ?? mon.pokeId); }}
                    />
                    <div className="min-w-0">
                      <p className="font-display font-bold leading-tight">{mega?.name ?? displayName(mon)}</p>
                      <TypeChips types={effectiveTypes(m, mon)} />
                      {fs && <p className="text-xs text-[var(--dim)] mt-1">Vel. final: <strong className="text-[var(--text)]">{finalSpeed(m, mon)}</strong>{m.item === "Choice Scarf" ? " (com Scarf)" : ""} · SP {spTotal(m)}/66</p>}
                    </div>
                  </div>
                  <dl className="text-xs mt-2 flex flex-col gap-1">
                    <div className="flex gap-1.5"><dt className="text-[var(--dim)] shrink-0">Habilidade:</dt><dd className="font-semibold">{m.ability ? prettyName(m.ability) : "—"}</dd></div>
                    <div className="flex gap-1.5"><dt className="text-[var(--dim)] shrink-0">Natureza:</dt><dd className="font-semibold">{m.nature}</dd></div>
                    <div className="flex gap-1.5"><dt className="text-[var(--dim)] shrink-0">Item:</dt><dd className="font-semibold">{m.item || "—"}</dd></div>
                    <div className="flex gap-1.5"><dt className="text-[var(--dim)] shrink-0">Golpes:</dt><dd className="font-semibold">{m.moves.filter(Boolean).length ? m.moves.filter(Boolean).map((s) => MOVE_BY_SLUG.get(s)?.name ?? prettyName(s)).join(" · ") : "—"}</dd></div>
                  </dl>
                  <div className="flex gap-2 mt-3">
                    <button type="button" onClick={() => setEditing(idx)} className="flex-1 rounded-xl glass-primary font-display font-bold py-2 text-sm">Editar</button>
                    <button type="button" onClick={() => setMember(idx, null)} aria-label={`Remover ${displayName(mon)} do time`} className="rounded-xl glass-chip px-3 py-2 text-sm font-semibold text-red-600">Remover</button>
                  </div>
                </>
              ) : (
                <button type="button" onClick={() => setEditing(idx)} className="w-full mt-2 rounded-2xl border-2 border-dashed border-[var(--border)] py-8 font-display font-bold text-[var(--dim)]">
                  + Adicionar Pokémon
                </button>
              )}
            </article>
          );
        })}
      </div>

      {/* Análise */}
      {analysis.filled.length > 0 && (
        <section className="glass-card rounded-[22px] p-4 sm:p-5 mt-4" aria-label="Análise do time">
          <h3 className="font-display font-bold text-xl">Análise do time</h3>
          <p className="text-xs text-[var(--dim)]">Como o time inteiro se sai contra cada tipo de golpe — somando os tipos de todo mundo (Mega conta com os tipos da Mega).</p>

          <h4 className="font-display font-bold mt-4">Defesa do time por tipo de golpe</h4>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-2">
            {analysis.defRows.map((r) => (
              <div key={r.type} className={`rounded-2xl px-3 py-2 text-xs ${r.weak >= 3 ? "bg-red-500/15" : r.weak === 0 ? "bg-emerald-500/10" : "glass-chip"}`}>
                <p className="font-bold">{typePt(r.type)}</p>
                <p className="text-[var(--dim)] mt-0.5">
                  {r.weak} fraco{r.weak !== 1 ? "s" : ""} · {r.resist} resiste{r.resist !== 1 ? "m" : ""}{r.immune ? ` · ${r.immune} imune${r.immune !== 1 ? "s" : ""}` : ""}
                </p>
              </div>
            ))}
          </div>

          <h4 className="font-display font-bold mt-4">Cobertura ofensiva</h4>
          <p className="text-xs text-[var(--dim)]">Tipos que os golpes de dano do time acertam super eficaz (×2 ou mais contra o tipo puro):</p>
          <div className="flex flex-wrap gap-1.5 mt-2">
            {ALL_TYPES.map((t) => (
              <span key={t} className={`rounded-full font-semibold text-[11px] px-2 py-0.5 ${analysis.uncovered.includes(t) ? "bg-[var(--surface2)] text-[var(--dim)]" : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"}`}>
                {typePt(t)}{analysis.uncovered.includes(t) ? " ✗" : " ✓"}
              </span>
            ))}
          </div>

          <h4 className="font-display font-bold mt-4">Ordem de velocidade</h4>
          <ol className="mt-2 flex flex-col gap-1.5">
            {analysis.filled
              .map(({ member, mon }, i) => ({ member, mon, speed: finalSpeed(member, mon) ?? 0, key: `${member.pokeSlug}-${member.mega}-${i}` }))
              .sort((a, b) => b.speed - a.speed)
              .map(({ member, mon, speed, key }) => (
                <li key={key} className="flex items-center gap-2 text-sm">
                  <img src={spriteUrl(megaOf(member, mon)?.pokeId ?? mon.pokeId)} alt="" className="w-8 h-8 object-contain" onError={(ev) => { ev.currentTarget.style.visibility = "hidden"; }} />
                  <span className="font-semibold">{megaOf(member, mon)?.name ?? displayName(mon)}</span>
                  <span className="ml-auto font-bold">{speed}</span>
                </li>
              ))}
          </ol>

          {analysis.tips.length > 0 && (
            <>
              <h4 className="font-display font-bold mt-4">Dicas pra melhorar o time</h4>
              <ul className="mt-2 flex flex-col gap-2">
                {analysis.tips.map((tip) => (
                  <li key={tip} className="text-sm rounded-2xl bg-[var(--accent-soft)] px-3 py-2">{tip}</li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}

      {/* Guia do iniciante */}
      <section className="glass-card rounded-[22px] p-4 sm:p-5 mt-4">
        <button type="button" onClick={() => setShowGuide((v) => !v)} aria-expanded={showGuide} className="w-full flex items-center text-left">
          <h3 className="font-display font-bold text-xl">Novo no competitivo? Comece por aqui</h3>
          <span aria-hidden className="ml-auto text-[var(--dim)]">{showGuide ? "▲" : "▼"}</span>
        </button>
        {showGuide && (
          <div className="mt-3 flex flex-col gap-4 text-sm">
            <div>
              <h4 className="font-display font-bold">O que é o Pokémon Champions?</h4>
              <p className="text-[var(--dim)] mt-1">É o jogo só de batalhas da franquia: você monta um time de 6 Pokémon, leva parte dele pra batalha ranqueada e enfrenta outros treinadores. Não tem captura nem exploração — é montar o time e lutar. Por isso nem todos os Pokémon existem nele: o elenco atual tem {ROSTER.length} Pokémon jogáveis (formas regionais incluídas) e {MEGA_COUNT} Mega Evoluções.</p>
            </div>
            <div>
              <h4 className="font-display font-bold">Stat Points (SP): o treino simplificado</h4>
              <p className="text-[var(--dim)] mt-1">Esqueça IV e EV dos jogos principais. No Champions todo Pokémon já nasce “perfeito” (sem IV pra caçar) e o treino é distribuir <strong>66 Stat Points</strong>: no máximo <strong>32 num mesmo atributo</strong>, e cada ponto vale +1 naquele atributo. O clássico é 32 no ataque que o Pokémon usa + 32 em Velocidade + 2 onde sobrar. As batalhas são no nível 50, e os números que você vê aqui no editor já são os finais nesse nível.</p>
            </div>
            <div>
              <h4 className="font-display font-bold">Natureza, habilidade e item</h4>
              <p className="text-[var(--dim)] mt-1">A <strong>natureza</strong> aumenta um atributo em 10% e diminui outro em 10% — atacante físico gosta de Adamant ou Jolly; atacante especial, de Modest ou Timid. A <strong>habilidade</strong> muda a luta (Intimidate baixa o Ataque de quem entra, por exemplo). O <strong>item</strong> dá o toque final: Leftovers cura todo turno, Focus Sash salva de um nocaute, Choice Scarf acelera — e a Mega Stone é o item que liga a Mega Evolução (só uma por batalha!).</p>
            </div>
            <div>
              <h4 className="font-display font-bold">Fraquezas: a conta que decide o time</h4>
              <p className="text-[var(--dim)] mt-1">Cada tipo de golpe acerta alguns tipos com dano dobrado. Um Pokémon de dois tipos pode tomar ×4 (Garchomp, Dragão/Terra, toma ×4 de Gelo!). Monte o time olhando a análise acima: se muita gente é fraca ao mesmo tipo, um só atacante adversário varre o time. O equilíbrio é ter, pra cada tipo perigoso, alguém que resista ou seja imune.</p>
            </div>
            <div>
              <h4 className="font-display font-bold">Um time equilibrado tem papéis</h4>
              <p className="text-[var(--dim)] mt-1">Pense em funções, não só em força: um atacante físico, um especial, um Pokémon rápido pra “limpar” no fim, um tanque que aguenta e troca, alguém com golpe de suporte (Stealth Rock, status, aumento de atributo) e a sua Mega. Com os 6 papéis cobertos, o time funciona contra quase tudo.</p>
            </div>
          </div>
        )}
      </section>

      <p className="text-[11px] text-[var(--dim)] mt-4">
        Fontes: elenco, Mega Evoluções, golpes e itens do Pokémon Champions — Serebii (páginas Available Pokémon, Useable Moves e Items do Champions); sistema de Stat Points — Bulbapedia (Stat point); atributos-base e habilidades — PokéAPI. A lista de golpes de cada Pokémon aqui é o cruzamento dos golpes que ele aprende (PokéAPI) com os {MOVES.length} golpes que existem no Champions.
      </p>

      {editing != null && team && (
        <MemberEditor
          key={`${team.id}-${editing}`}
          initial={team.members[editing] ?? null}
          onClose={() => setEditing(null)}
          onSave={(member) => { setMember(editing, member); setEditing(null); }}
          onRemove={() => { setMember(editing, null); setEditing(null); }}
        />
      )}
    </div>
  );
}

// ---------- Editor de um Pokémon do time ----------
const REGION_ADJ: Record<string, string> = { "de Alola": "Alolan", "de Hisui": "Hisuian", "de Galar": "Galarian", "de Paldea": "Paldean" };
function megasAvailable(mon: RosterMon): MegaForm[] {
  const all = megasFor(mon);
  const adj = Object.entries(REGION_ADJ).find(([k]) => mon.form.includes(k))?.[1];
  if (!adj) return all;
  return all.filter((mg) => {
    const stone = stoneFor(mg.name, mon);
    const item = ITEMS.find((i) => i.name === stone);
    return !(item?.effect.includes(`no effect on ${adj} ${mon.name}`) ?? false);
  });
}

function MemberEditor({
  initial,
  onClose,
  onSave,
  onRemove,
}: {
  initial: Member | null;
  onClose: () => void;
  onSave: (m: Member) => void;
  onRemove: () => void;
}) {
  const [draft, setDraft] = useState<Member | null>(initial);
  const [picking, setPicking] = useState(!initial);
  const [pokeSearch, setPokeSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [itemSearch, setItemSearch] = useState("");
  const [moveSlot, setMoveSlot] = useState<number | null>(null);
  const [moveSearch, setMoveSearch] = useState("");

  const mon = draft ? monOf(draft) : null;
  const detail = useQuery({
    queryKey: ["pokemon", mon?.pokeId],
    queryFn: () => api.getPokemon({ id: mon?.pokeId ?? 0 }),
    enabled: !!mon,
    staleTime: 1000 * 60 * 30,
  });
  const legalMoves = useMemo(() => {
    const names = detail.data?.moves.map((m) => m.name) ?? [];
    const seen = new Set<string>();
    const out: ChampMove[] = [];
    for (const n of names) {
      const mv = MOVE_BY_SLUG.get(n);
      if (mv && !seen.has(mv.slug)) { seen.add(mv.slug); out.push(mv); }
    }
    return out.sort((a, b) => a.name.localeCompare(b.name));
  }, [detail.data]);
  const movePool = detail.isError ? MOVES : legalMoves;

  useEffect(() => {
    function onKey(ev: KeyboardEvent) { if (ev.key === "Escape") onClose(); }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const filteredRoster = useMemo(() => {
    const q = pokeSearch.trim().toLowerCase();
    return ROSTER.filter((r) => {
      if (typeFilter && !r.types.includes(typeFilter)) return false;
      if (!q) return true;
      return r.name.toLowerCase().includes(q) || displayName(r).toLowerCase().includes(q) || String(r.dex) === q;
    });
  }, [pokeSearch, typeFilter]);

  const megaList = mon ? megasAvailable(mon) : [];
  const mega = draft && mon ? megaOf(draft, mon) : null;
  const abilities = draft && mon ? effectiveAbilities(draft, mon) : [];
  const fs = draft && mon ? finalStats(draft, mon) : null;
  const total = draft ? spTotal(draft) : 0;
  const itemOptions = useMemo(() => {
    const q = itemSearch.trim().toLowerCase();
    return ITEMS.filter((i) => !q || i.name.toLowerCase().includes(q));
  }, [itemSearch]);

  function pickMon(r: RosterMon) {
    setDraft(emptyMember(r));
    setPicking(false);
    setMoveSlot(null);
  }
  function pickMega(name: string) {
    if (!draft || !mon) return;
    const next = { ...draft, mega: name };
    if (!name && !mon.abilities.some((a) => a.name === next.ability)) {
      // Sem Mega, a habilidade tem que ser uma do Pokémon base: a
      // habilidade da Mega (ex.: Pixilate) não existe fora dela.
      next.ability = mon.abilities[0]?.name ?? "";
    }
    if (name) {
      const mg = megaList.find((x) => x.name === name);
      if (mg) {
        const stone = stoneFor(mg.name, mon);
        if (stone) next.item = stone;
        const ab = mg.abilities[0];
        if (ab) next.ability = ab.name;
      }
    }
    setDraft(next);
  }
  function setSp(stat: StatKey, value: number) {
    if (!draft) return;
    const v = Math.min(SP_MAX_STAT, Math.max(0, Math.floor(value) || 0));
    const next = { ...draft, sp: { ...draft.sp, [stat]: v } };
    if (spTotal(next) > SP_MAX_TOTAL) return;
    setDraft(next);
  }
  function pickMove(slug: string) {
    if (!draft || moveSlot == null) return;
    const moves = [0, 1, 2, 3].map((i) => draft.moves[i] ?? "");
    // Um Pokémon não repete o mesmo golpe em dois slots no jogo:
    // escolher um golpe já usado move ele pro slot atual.
    const existing = moves.indexOf(slug);
    if (existing >= 0 && existing !== moveSlot) moves[existing] = "";
    moves[moveSlot] = slug;
    setDraft({ ...draft, moves });
    setMoveSlot(null);
    setMoveSearch("");
  }

  return (
    <div className="fixed inset-0 z-40 glass-scrim flex items-end sm:items-center justify-center" role="dialog" aria-modal="true" aria-label="Editar Pokémon do time">
      <button type="button" aria-label="Fechar o editor" onClick={onClose} className="absolute inset-0 cursor-default" tabIndex={-1} />
      <div className="glass-panel relative w-full sm:max-w-2xl max-h-[92dvh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] p-4 sm:p-5 pb-safe">
        <div className="flex items-start gap-2">
          <h2 className="font-display font-bold text-xl">{mon ? `Editar ${mega?.name ?? displayName(mon)}` : "Escolher Pokémon do Champions"}</h2>
          <button type="button" onClick={onClose} aria-label="Fechar o editor" className="ml-auto text-[var(--dim)] px-2 text-lg shrink-0">✕</button>
        </div>

        {(picking || !mon) && (
          <div className="mt-3">
            <label htmlFor="champ-search" className="sr-only">Buscar Pokémon do Champions por nome ou número</label>
            <input
              id="champ-search"
              type="search"
              value={pokeSearch}
              onChange={(e) => setPokeSearch(e.target.value)}
              placeholder="Buscar por nome (inglês) ou número…"
              className="w-full rounded-2xl glass-input px-4 py-2.5"
            />
            <div className="flex gap-1.5 overflow-x-auto pb-1 mt-2" role="group" aria-label="Filtrar por tipo">
              <button type="button" onClick={() => setTypeFilter("")} aria-pressed={typeFilter === ""} className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${typeFilter === "" ? "glass-primary" : "glass-chip"}`}>Todos</button>
              {ALL_TYPES.map((t) => (
                <button key={t} type="button" onClick={() => setTypeFilter(t)} aria-pressed={typeFilter === t} className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${typeFilter === t ? "glass-primary" : "glass-chip"}`}>{typePt(t)}</button>
              ))}
            </div>
            <p className="text-xs text-[var(--dim)] mt-2">{filteredRoster.length} de {ROSTER.length} Pokémon do Champions</p>
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 mt-2">
              {filteredRoster.map((r) => (
                <button
                  key={r.pokeSlug}
                  type="button"
                  onClick={() => pickMon(r)}
                  aria-label={`Escolher ${displayName(r)}`}
                  className={`glass-card rounded-2xl p-2 text-center ${draft?.pokeSlug === r.pokeSlug ? "ring-2 ring-[var(--accent)]" : ""}`}
                >
                  <img src={artworkUrl(r.pokeId)} alt={`Arte oficial de ${displayName(r)}`} loading="lazy" className="w-16 h-16 object-contain mx-auto" onError={(ev) => { ev.currentTarget.src = spriteUrl(r.pokeId); }} />
                  <span className="block text-[11px] text-[var(--dim)]">Nº {r.dex}</span>
                  <span className="block font-display font-bold text-xs leading-tight">{displayName(r)}</span>
                  <span className="block text-[10px] text-[var(--dim)]">{r.types.map(typePt).join(" / ")}</span>
                </button>
              ))}
            </div>
            {filteredRoster.length === 0 && <p className="text-sm text-[var(--dim)] mt-3">Nenhum Pokémon do Champions com essa busca. Lembre: o nome é o do jogo, em inglês (ex.: “Garchomp”).</p>}
          </div>
        )}

        {!picking && draft && mon && (
          <div className="mt-3">
            <div className="flex items-center gap-3">
              <img src={artworkUrl(mega?.pokeId ?? mon.pokeId)} alt={`Arte oficial de ${mega?.name ?? displayName(mon)}`} className="w-24 h-24 object-contain" onError={(ev) => { ev.currentTarget.src = spriteUrl(mega?.pokeId ?? mon.pokeId); }} />
              <div>
                <p className="font-display font-bold text-lg leading-tight">{mega?.name ?? displayName(mon)}</p>
                <TypeChips types={effectiveTypes(draft, mon)} />
                <div className="mt-1.5">
                  <button type="button" onClick={() => setPicking(true)} className="rounded-full glass-chip px-3 py-1 text-xs font-semibold">Trocar Pokémon</button>
                </div>
              </div>
            </div>

            {/* Fraquezas do Pokémon */}
            {(() => {
              const eff = effectiveness(effectiveTypes(draft, mon));
              const weak = eff.filter((e) => e.mult > 1);
              const resist = eff.filter((e) => e.mult > 0 && e.mult < 1);
              const immune = eff.filter((e) => e.mult === 0);
              return (
                <div className="mt-3 text-xs flex flex-col gap-1.5">
                  {weak.length > 0 && <p><strong>Fraquezas:</strong> {weak.map((e) => `${typePt(e.type)} ×${e.mult.toLocaleString("pt-BR")}`).join(", ")}</p>}
                  {resist.length > 0 && <p><strong>Resistências:</strong> {resist.map((e) => `${typePt(e.type)} ×${e.mult.toLocaleString("pt-BR")}`).join(", ")}</p>}
                  {immune.length > 0 && <p><strong>Imunidades:</strong> {immune.map((e) => typePt(e.type)).join(", ")}</p>}
                </div>
              );
            })()}

            {megaList.length > 0 && (
              <fieldset className="mt-4">
                <legend className="font-display font-bold">Mega Evolução</legend>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  <button type="button" onClick={() => pickMega("")} aria-pressed={!draft.mega} className={`rounded-full px-3 py-1.5 text-xs font-semibold ${!draft.mega ? "glass-primary" : "glass-chip"}`}>Sem Mega</button>
                  {megaList.map((mg) => (
                    <button key={mg.name} type="button" onClick={() => pickMega(mg.name)} aria-pressed={draft.mega === mg.name} className={`rounded-full px-3 py-1.5 text-xs font-semibold ${draft.mega === mg.name ? "glass-primary" : "glass-chip"}`}>
                      {mg.name} ({mg.types.map(typePt).join("/")})
                    </button>
                  ))}
                </div>
                {draft.mega && <p className="text-xs text-[var(--dim)] mt-1.5">A Mega Stone correspondente já foi colocada no item — é ela que liga a Mega na batalha (uma Mega por batalha).</p>}
              </fieldset>
            )}

            <fieldset className="mt-4">
              <legend className="font-display font-bold">Habilidade</legend>
              <div className="flex flex-wrap gap-1.5 mt-2">
                {abilities.map((a) => (
                  <button key={a.name} type="button" onClick={() => setDraft({ ...draft, ability: a.name })} aria-pressed={draft.ability === a.name} className={`rounded-full px-3 py-1.5 text-xs font-semibold ${draft.ability === a.name ? "glass-primary" : "glass-chip"}`}>
                    {prettyName(a.name)}{a.hidden ? " (oculta)" : ""}
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset className="mt-4">
              <legend className="font-display font-bold">Natureza</legend>
              <label htmlFor="nature-select" className="sr-only">Natureza do Pokémon</label>
              <select
                id="nature-select"
                value={draft.nature}
                onChange={(e) => setDraft({ ...draft, nature: e.target.value })}
                className="w-full rounded-2xl glass-input px-3 py-2.5 mt-2 text-sm"
              >
                {NATURES.map((n) => (
                  <option key={n.name} value={n.name}>
                    {n.name}{n.up && n.down ? ` (+${STAT_PT[n.up]}, −${STAT_PT[n.down]})` : " (neutra)"}
                  </option>
                ))}
              </select>
            </fieldset>

            <fieldset className="mt-4">
              <legend className="font-display font-bold">Item segurado ({ITEMS.length} do Champions)</legend>
              <label htmlFor="item-search" className="sr-only">Buscar item do Champions</label>
              <input
                id="item-search"
                type="search"
                value={itemSearch}
                onChange={(e) => setItemSearch(e.target.value)}
                placeholder="Buscar item (ex.: Leftovers, Focus Sash)…"
                className="w-full rounded-2xl glass-input px-3 py-2 mt-2 text-sm"
              />
              <label htmlFor="item-select" className="sr-only">Item do Pokémon</label>
              <select
                id="item-select"
                value={draft.item}
                onChange={(e) => setDraft({ ...draft, item: e.target.value })}
                className="w-full rounded-2xl glass-input px-3 py-2.5 mt-2 text-sm"
              >
                <option value="">Sem item</option>
                {itemOptions.map((i) => (
                  <option key={i.name} value={i.name}>{i.name}{i.cat === "mega" ? " (Mega Stone)" : i.cat === "berry" ? " (Berry)" : ""}</option>
                ))}
              </select>
              {draft.item && (() => {
                const it = ITEMS.find((i) => i.name === draft.item);
                return it ? <p className="text-xs text-[var(--dim)] mt-1.5"><strong>Efeito (Serebii):</strong> {it.effect} <span className="whitespace-nowrap">· {it.source}</span></p> : null;
              })()}
            </fieldset>

            <fieldset className="mt-4">
              <legend className="font-display font-bold">Golpes (até 4)</legend>
              <p className="text-xs text-[var(--dim)] mt-1">
                {detail.isPending ? "Carregando os golpes dele na PokéAPI…" : detail.isError ? "A PokéAPI não respondeu — a lista mostra todos os golpes do Champions; confira no jogo se ele aprende o golpe escolhido." : `${legalMoves.length} golpes que ele aprende e que existem no Champions.`}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2">
                {[0, 1, 2, 3].map((i) => {
                  const slug = draft.moves[i] ?? "";
                  const mv = slug ? MOVE_BY_SLUG.get(slug) : undefined;
                  return (
                    <button key={i} type="button" onClick={() => { setMoveSlot(i); setMoveSearch(""); }} aria-label={`Escolher o golpe ${i + 1}`} className="rounded-2xl glass-card px-3 py-2.5 text-left">
                      <span className="block text-[11px] font-bold text-[var(--dim)]">GOLPE {i + 1}</span>
                      {mv ? (
                        <span className="block text-sm font-semibold mt-0.5">{mv.name} <span className="text-[var(--dim)] font-normal">· {typePt(mv.type)}{mv.power ? ` · poder ${mv.power}` : " · status"}</span></span>
                      ) : (
                        <span className="block text-sm text-[var(--dim)] mt-0.5">+ Escolher golpe</span>
                      )}
                    </button>
                  );
                })}
              </div>
              {moveSlot != null && (
                <div className="mt-3 glass-card rounded-2xl p-3">
                  <label htmlFor="move-search" className="sr-only">Buscar golpe</label>
                  <input
                    id="move-search"
                    type="search"
                    value={moveSearch}
                    onChange={(e) => setMoveSearch(e.target.value)}
                    placeholder="Buscar golpe (ex.: Earthquake)…"
                    className="w-full rounded-xl glass-input px-3 py-2 text-sm"
                  />
                  <div className="max-h-64 overflow-y-auto mt-2 flex flex-col">
                    {movePool
                      .filter((mv) => !moveSearch || mv.name.toLowerCase().includes(moveSearch.trim().toLowerCase()))
                      .slice(0, 80)
                      .map((mv) => (
                        <button key={mv.slug} type="button" onClick={() => pickMove(mv.slug)} className="text-left px-2 py-2 rounded-lg hover:bg-[var(--surface2)] text-sm">
                          <span className="font-semibold">{mv.name}</span>
                          <span className="text-[var(--dim)]"> · {typePt(mv.type)} · {mv.cat === "status" ? "Status" : mv.cat === "physical" ? "Físico" : "Especial"}{mv.power ? ` · poder ${mv.power}` : ""}{mv.acc ? ` · precisão ${mv.acc}` : ""}</span>
                          {mv.effect && <span className="block text-xs text-[var(--dim)]">{mv.effect}</span>}
                        </button>
                      ))}
                    {movePool.length === 0 && <p className="text-sm text-[var(--dim)] px-2 py-2">Carregando…</p>}
                  </div>
                  <button type="button" onClick={() => setMoveSlot(null)} className="mt-2 text-sm font-semibold text-[var(--accent)]">Cancelar</button>
                  {draft.moves[moveSlot] && (
                    <button
                      type="button"
                      onClick={() => { const moves = [...draft.moves]; moves[moveSlot] = ""; setDraft({ ...draft, moves }); setMoveSlot(null); }}
                      className="mt-2 ml-3 text-sm font-semibold text-red-600"
                    >
                      Limpar este golpe
                    </button>
                  )}
                </div>
              )}
            </fieldset>

            <fieldset className="mt-4">
              <legend className="font-display font-bold">Stat Points — {total}/66</legend>
              <p className="text-xs text-[var(--dim)] mt-1">No Champions não tem IV nem EV: são 66 pontos no total, até 32 por atributo, e cada ponto é +1 no atributo final (nível 50).</p>
              <div className="flex flex-col gap-2 mt-2">
                {STAT_KEYS.map((k) => (
                  <div key={k} className="flex items-center gap-2 text-sm">
                    <span className="w-20 shrink-0">{STAT_PT[k] ?? k}</span>
                    <button type="button" aria-label={`Diminuir Stat Points de ${STAT_PT[k] ?? k}`} onClick={() => setSp(k, (draft.sp[k] ?? 0) - 1)} className="w-8 h-8 rounded-full glass-chip font-bold shrink-0">−</button>
                    <input
                      type="number"
                      aria-label={`Stat Points de ${STAT_PT[k] ?? k}`}
                      min={0}
                      max={32}
                      value={draft.sp[k] ?? 0}
                      onChange={(e) => setSp(k, Number(e.target.value))}
                      className="w-16 rounded-lg glass-input px-2 py-1 text-center"
                    />
                    <button type="button" aria-label={`Aumentar Stat Points de ${STAT_PT[k] ?? k}`} onClick={() => setSp(k, (draft.sp[k] ?? 0) + 1)} className="w-8 h-8 rounded-full glass-chip font-bold shrink-0">+</button>
                    <span className="ml-auto text-xs text-[var(--dim)]">base {(effectiveStats(draft, mon)?.[k] ?? 0)} → <strong className="text-[var(--text)] text-sm">{fs?.[k] ?? "—"}</strong></span>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5 mt-3">
                <button
                  type="button"
                  className="rounded-full glass-chip px-3 py-1.5 text-xs font-semibold"
                  onClick={() => {
                    const st = effectiveStats(draft, mon);
                    if (!st) return;
                    const atkKey: StatKey = (st["attack"] ?? 0) >= (st["special-attack"] ?? 0) ? "attack" : "special-attack";
                    setDraft({ ...draft, sp: { [atkKey]: 32, speed: 32, hp: 2 } });
                  }}
                >
                  Sugestão rápida: atacante veloz (32 ataque / 32 vel. / 2 HP)
                </button>
                <button type="button" className="rounded-full glass-chip px-3 py-1.5 text-xs font-semibold" onClick={() => setDraft({ ...draft, sp: {} })}>Zerar pontos</button>
              </div>
            </fieldset>

            <div className="flex gap-2 mt-5">
              <button type="button" onClick={() => onSave(draft)} className="flex-1 rounded-xl glass-primary font-display font-bold py-3">Salvar no time</button>
              {initial && <button type="button" onClick={onRemove} className="rounded-xl glass-chip px-4 py-3 font-display font-bold text-red-600">Remover</button>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
