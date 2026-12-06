import { useQueries } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import bankData from "../data/species-bank.json";
import nuzData from "../data/nuzlocke.json";
import { api, artworkUrl, prettyName, spriteUrl } from "../lib";

// Nuzlocke completo, igual ao site final: sorteio do desafio, randomizador
// Monotype próprio e um randomizador pra cada variante (Clássico, Hardcore,
// Wonderlocke, Egglocke, Soul Link, Wedlocke, Randomizer, Cagelocke,
// Apocalocke, Littlelocke e Chesslocke). Os sorteios usam o banco embutido
// de espécies do site final (fonte: PokéAPI): tipos, forma base, bebê,
// lendário/mítico e gênero das 1.025 espécies da Pokédex Nacional — os
// nomes vêm da PokéAPI pelo servidor, como no resto do app.

type RzGame = { id: string; name: string; max: number; sg: number };
const DATA = nuzData as { rzGames: RzGame[]; hcRules: string[]; randItems: string[]; regions: string[][] };
const HC_RULES = DATA.hcRules;
const RAND_ITEMS = DATA.randItems;

const TYPES = [
  "Normal", "Fogo", "Água", "Elétrico", "Planta", "Gelo", "Lutador", "Veneno",
  "Terrestre", "Voador", "Psíquico", "Inseto", "Pedra", "Fantasma", "Dragão",
  "Sombrio", "Aço", "Fada",
];

const BANK = bankData as { types: string[]; base: string; baby: string; leg: string; gender: string };

function spTypes(id: number): string[] {
  const code = BANK.types[id - 1];
  if (!code) return [];
  return [...code].map((ch) => TYPES[ch.charCodeAt(0) - 65] ?? "").filter(Boolean);
}
function spIsBase(id: number): boolean { return BANK.base.charAt(id - 1) === "1"; }
function spIsBaby(id: number): boolean { return BANK.baby.charAt(id - 1) === "1"; }
function spLeg(id: number): string { return BANK.leg.charAt(id - 1); }
function spCanMale(id: number): boolean { const d = BANK.gender.charCodeAt(id - 1) - 48; return d >= 1 && d <= 8; }
function spCanFemale(id: number): boolean { const d = BANK.gender.charCodeAt(id - 1) - 48; return d >= 2 && d <= 9; }

const STARTERS: Record<number, number[]> = {
  1: [1, 4, 7], 2: [152, 155, 158], 3: [252, 255, 258], 4: [387, 390, 393],
  5: [495, 498, 501], 6: [650, 653, 656], 7: [722, 725, 728], 8: [810, 813, 816], 9: [906, 909, 912],
};

const CLASSIC_RULES = [
  "Só pode capturar o primeiro Pokémon de cada rota ou área. Se ele fugir ou desmaiar, perdeu o encontro.",
  "Pokémon que desmaia em batalha está fora pra sempre: solte-o ou guarde numa box separada (a famosa box do cemitério).",
  "Dê apelido a todos os Pokémon capturados — o apego faz parte do desafio.",
  "Se o time inteiro desmaiar (blackout/whiteout), o desafio acabou: game over.",
];

const NUZ: { name: string; desc: string }[] = [
  { name: "Clássico", desc: "As duas regras originais: capture só o primeiro encontro de cada rota e quem desmaiar está fora pra sempre. Apelide todo mundo — dói mais quando perde, e é esse o ponto." },
  { name: "Hardcore", desc: "Clássico + sem usar itens de cura em batalha, modo de batalha em “Set” e teto de nível: ninguém pode passar do nível do ás do próximo líder de ginásio." },
  { name: "Monotype", desc: "O time inteiro de um único tipo. O sorteio já escolhe o tipo por você — monte estratégia em volta da fraqueza compartilhada do time." },
  { name: "Wonderlocke", desc: "Todo Pokémon capturado é trocado na hora via Wonder Trade / Surprise Trade. Você joga com o que o destino (e a internet) mandar." },
  { name: "Egglocke", desc: "Capturas viram ovos: cada Pokémon do time nasce de um ovo preparado por amigos ou pela comunidade. Caixa cheia de surpresas." },
  { name: "Soul Link", desc: "Pra jogar em dupla: os encontros da mesma rota nas duas cópias ficam “ligados”. Se um cai, o parceiro dele no outro jogo cai junto. Nenhum par pode repetir tipo principal." },
  { name: "Wedlocke", desc: "O time anda em casais fixos: pares de macho e fêmea que só podem ser trocados um pelo outro em batalha. Se um do casal cai, o outro luta sozinho até o fim da batalha." },
  { name: "Randomizer", desc: "Um programa embaralha encontros, itens, TMs e times dos treinadores (com cópia do seu próprio jogo). Lendário na Rota 1? Pode acontecer." },
  { name: "Cagelocke", desc: "Competitivo entre dois jogadores: após cada ginásio, os times se enfrentam numa “gaiola”. Quem perde um Pokémon na gaiola, perde ele na campanha também." },
  { name: "Apocalocke", desc: "Um cenário de desastre (inundação, era do gelo, zumbis…) limita quais tipos podem ser usados — só os “sobreviventes” daquele cenário entram no time." },
  { name: "Littlelocke", desc: "Só vale a primeira forma de cada linha evolutiva: nada de evoluir. Pikachu sim, Raichu não." },
  { name: "Chesslocke", desc: "Cada Pokémon do time é uma peça de xadrez (rei, rainha, torre…) com regras próprias de captura e uso. Perdeu o rei, acabou a campanha." },
];

// ---------- helpers de sorteio ----------

type NameOf = (id: number) => string;

function pick<T>(arr: readonly T[]): T | undefined {
  return arr[Math.floor(Math.random() * arr.length)];
}
function pickNew(pool: number[], used: number[]): number | null {
  const free = pool.filter((id) => !used.includes(id));
  return free.length ? (pick(free) ?? null) : null;
}
function poolOf(game: RzGame, filter?: (id: number) => boolean): number[] {
  const out: number[] = [];
  for (let id = 1; id <= game.max; id++) if (!filter || filter(id)) out.push(id);
  return out;
}
function emptyTeam(): (number | null)[] {
  return [null, null, null, null, null, null];
}
function drawIntoTeam(
  team: (number | null)[],
  pool: number[],
): { team: (number | null)[]; id: number | null; err: string } {
  const idx = team.indexOf(null);
  if (idx < 0) return { team, id: null, err: "O time já está completo, com 6 Pokémon. Limpe pra recomeçar." };
  const used = team.filter((x): x is number => x != null);
  const id = pickNew(pool, used);
  if (id == null) return { team, id: null, err: "Não há mais Pokémon diferentes disponíveis neste filtro, neste jogo." };
  const next = [...team];
  next[idx] = id;
  return { team: next, id, err: "" };
}

// ---------- peças visuais ----------

function TypeChips({ id }: { id: number }) {
  return (
    <span className="inline-flex flex-wrap gap-1 justify-center">
      {spTypes(id).map((t) => (
        <span key={t} className="rounded-full bg-[var(--accent-soft)] text-[var(--accent)] text-[10px] font-bold px-2 py-0.5">{t}</span>
      ))}
    </span>
  );
}

function Badges({ id }: { id: number }) {
  const leg = spLeg(id);
  return (
    <span className="inline-flex flex-wrap gap-1 justify-center">
      {leg === "L" && <span className="rounded-full bg-red-600 text-white text-[10px] font-bold px-2 py-0.5">Lendário</span>}
      {leg === "M" && <span className="rounded-full bg-red-600 text-white text-[10px] font-bold px-2 py-0.5">Mítico</span>}
      {spIsBaby(id) && <span className="rounded-full glass-chip text-[10px] font-bold px-2 py-0.5">Bebê</span>}
      {spIsBase(id) && <span className="rounded-full glass-chip text-[10px] font-bold px-2 py-0.5">Forma base</span>}
    </span>
  );
}

function PokeMini({ id, label, nameOf }: { id: number; label?: string; nameOf: NameOf }) {
  const name = nameOf(id);
  return (
    <div className="text-center">
      <img
        src={artworkUrl(id)}
        alt={`Arte oficial de ${name}`}
        loading="lazy"
        className="w-full h-20 object-contain"
        onError={(e) => {
          const el = e.currentTarget;
          if (el.src.includes("official-artwork")) el.src = spriteUrl(id);
        }}
      />
      <p className="text-xs font-bold mt-1 leading-tight">{name}</p>
      <p className="text-[11px] text-[var(--dim)]">
        Nº {String(id).padStart(4, "0")}{label ? ` · ${label}` : ""}
      </p>
      <div className="mt-1"><TypeChips id={id} /></div>
      {(spLeg(id) || spIsBaby(id) || spIsBase(id)) && <div className="mt-1"><Badges id={id} /></div>}
    </div>
  );
}

function TeamSlots({ team, nameOf }: { team: (number | null)[]; nameOf: NameOf }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-3">
      {team.map((id, i) =>
        id == null ? (
          <div key={i} className="rounded-2xl border border-dashed border-[var(--border)] p-3 text-center text-xs text-[var(--dim)] flex items-center justify-center min-h-[7rem]">
            Slot {i + 1} — vazio
          </div>
        ) : (
          <div key={i} className="glass-card rounded-2xl p-2">
            <PokeMini id={id} nameOf={nameOf} />
          </div>
        ),
      )}
    </div>
  );
}

function PairSlots({ a, b, labelA, labelB, nameOf }: { a: number; b: number; labelA: string; labelB: string; nameOf: NameOf }) {
  return (
    <div className="flex items-stretch gap-2 mt-2">
      <div className="glass-card rounded-2xl p-2 flex-1"><PokeMini id={a} label={labelA} nameOf={nameOf} /></div>
      <div className="self-center font-display font-bold text-xl text-[var(--accent)]">+</div>
      <div className="glass-card rounded-2xl p-2 flex-1"><PokeMini id={b} label={labelB} nameOf={nameOf} /></div>
    </div>
  );
}

function BtnRow({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-wrap gap-2 mt-3">{children}</div>;
}
function PrimaryBtn({ onClick, children, label }: { onClick: () => void; children: React.ReactNode; label: string }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className="rounded-xl glass-primary font-display font-bold px-4 py-2.5 text-sm">
      {children}
    </button>
  );
}
function DarkBtn({ onClick, children, label }: { onClick: () => void; children: React.ReactNode; label: string }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className="rounded-xl glass-card font-display font-bold px-4 py-2.5 text-sm">
      {children}
    </button>
  );
}
function GhostBtn({ onClick, children, label }: { onClick: () => void; children: React.ReactNode; label: string }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className="rounded-xl glass-chip font-display font-bold px-4 py-2.5 text-sm">
      {children}
    </button>
  );
}
function Msg({ text }: { text: string }) {
  if (!text) return null;
  return <p role="status" className="text-sm mt-3 bg-[var(--accent-soft)] text-[var(--text)] rounded-xl px-3 py-2">{text}</p>;
}

type PanelProps = { game: RzGame; nameOf: NameOf };

// ---------- Randomizador de cada variante ----------

function ClassicoPanel({ game, nameOf }: PanelProps) {
  const [starter, setStarter] = useState<number | null>(null);
  const [team, setTeam] = useState<(number | null)[]>(emptyTeam);
  const [msg, setMsg] = useState("");
  return (
    <div>
      <h3 className="font-display font-bold text-lg">Clássico — inicial e encontros da rota</h3>
      <p className="text-sm text-[var(--dim)] mt-1">
        O randomizador do Clássico sorteia o seu <strong>inicial</strong> (um dos 3 do jogo escolhido) e os{" "}
        <strong>encontros de rota</strong> que vão ocupando os slots do time — sempre o primeiro encontro, como manda a regra.
      </p>
      <BtnRow>
        <PrimaryBtn label="Sortear o inicial do Clássico" onClick={() => {
          const s = pick(STARTERS[game.sg] ?? [1, 4, 7]);
          if (s != null) { setStarter(s); setMsg(`Seu inicial é ${nameOf(s)}!`); }
        }}>Sortear meu inicial</PrimaryBtn>
        <DarkBtn label="Sortear encontro da rota pro próximo slot" onClick={() => {
          const r = drawIntoTeam(team, poolOf(game));
          setTeam(r.team);
          setMsg(r.id != null ? `O primeiro encontro da rota foi ${nameOf(r.id)} — capturou, é seu.` : r.err);
        }}>Sortear encontro da rota pro próximo slot</DarkBtn>
        <GhostBtn label="Limpar o randomizador do Clássico" onClick={() => { setStarter(null); setTeam(emptyTeam()); setMsg("Tudo limpo. Bora começar outra run."); }}>Limpar</GhostBtn>
      </BtnRow>
      <Msg text={msg} />
      {starter != null && (
        <>
          <p className="text-sm font-semibold mt-3">Seu inicial:</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-2">
            <div className="glass-card rounded-2xl p-2"><PokeMini id={starter} label="Inicial" nameOf={nameOf} /></div>
          </div>
        </>
      )}
      <p className="text-sm font-semibold mt-3">Encontros capturados:</p>
      <TeamSlots team={team} nameOf={nameOf} />
      <h4 className="font-display font-bold mt-5">As regras do Clássico</h4>
      <ol className="list-decimal pl-5 mt-2 flex flex-col gap-1.5 text-sm">
        {CLASSIC_RULES.map((r) => <li key={r}>{r}</li>)}
      </ol>
    </div>
  );
}

function HardcorePanel({ game, nameOf }: PanelProps) {
  const [starter, setStarter] = useState<number | null>(null);
  const [extra, setExtra] = useState("");
  const [team, setTeam] = useState<(number | null)[]>(emptyTeam);
  const [msg, setMsg] = useState("");
  return (
    <div>
      <h3 className="font-display font-bold text-lg">Hardcore — inicial, regra extra e encontros</h3>
      <p className="text-sm text-[var(--dim)] mt-1">
        Além do inicial e dos encontros, o Hardcore sorteia uma <strong>regra extra</strong> pra apimentar a run —
        somada às regras fixas do Hardcore (sem itens em batalha, modo Set e teto de nível).
      </p>
      <BtnRow>
        <PrimaryBtn label="Sortear o inicial do Hardcore" onClick={() => {
          const s = pick(STARTERS[game.sg] ?? [1, 4, 7]);
          if (s != null) { setStarter(s); setMsg(`Seu inicial é ${nameOf(s)}!`); }
        }}>Sortear meu inicial</PrimaryBtn>
        <DarkBtn label="Sortear a regra extra do Hardcore" onClick={() => {
          let r = pick(HC_RULES) ?? "";
          if (r === extra) r = pick(HC_RULES) ?? r;
          setExtra(r);
          setMsg("Regra extra sorteada. Boa sorte — você vai precisar.");
        }}>Sortear regra extra</DarkBtn>
        <DarkBtn label="Sortear encontro pro próximo slot do Hardcore" onClick={() => {
          const r = drawIntoTeam(team, poolOf(game));
          setTeam(r.team);
          setMsg(r.id != null ? `Encontro da rota: ${nameOf(r.id)}.` : r.err);
        }}>Sortear encontro pro próximo slot</DarkBtn>
        <GhostBtn label="Limpar o randomizador do Hardcore" onClick={() => { setStarter(null); setExtra(""); setTeam(emptyTeam()); setMsg("Tudo limpo."); }}>Limpar</GhostBtn>
      </BtnRow>
      <Msg text={msg} />
      {starter != null && (
        <>
          <p className="text-sm font-semibold mt-3">Seu inicial:</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-2">
            <div className="glass-card rounded-2xl p-2"><PokeMini id={starter} label="Inicial" nameOf={nameOf} /></div>
          </div>
        </>
      )}
      {extra && (
        <p className="text-sm mt-3 rounded-xl bg-[var(--accent-soft)] px-3 py-2"><strong>Regra extra da run:</strong> {extra}</p>
      )}
      <p className="text-sm font-semibold mt-3">Encontros capturados:</p>
      <TeamSlots team={team} nameOf={nameOf} />
    </div>
  );
}

function MonotypeTabPanel() {
  return (
    <div>
      <h3 className="font-display font-bold text-lg">Monotype — randomizador próprio, na seção logo acima</h3>
      <p className="text-sm text-[var(--dim)] mt-1">
        O Monotype tem o randomizador completo dele na seção anterior: o sorteio do <strong>tipo</strong> e o sorteio
        de <strong>Pokémon daquele tipo</strong>, entre as espécies da geração do jogo escolhido, slot por slot.
      </p>
      <BtnRow>
        <PrimaryBtn label="Ir pro randomizador Monotype" onClick={() => {
          document.getElementById("nuz-mono-card")?.scrollIntoView({ behavior: "smooth", block: "center" });
        }}>Ir pro randomizador Monotype</PrimaryBtn>
      </BtnRow>
    </div>
  );
}

const WONDER_OTS = ["Ash", "Misty", "Brock", "Serena", "Lillie", "Hop", "Nemona", "Arven", "Blue", "Dawn", "Cynthia", "Leon"];

function WonderPanel({ game, nameOf }: PanelProps) {
  const [list, setList] = useState<{ id: number; level: number; ot: string }[]>([]);
  const [msg, setMsg] = useState("");
  const last = list[list.length - 1];
  return (
    <div>
      <h3 className="font-display font-bold text-lg">Wonderlocke — o que chegou na Wonder Trade</h3>
      <p className="text-sm text-[var(--dim)] mt-1">
        Capturou, trocou: cada sorteio simula o Pokémon que um treinador desconhecido te mandou pela Wonder Trade /
        Surprise Trade, com o nível e o treinador original (OT) dele.
      </p>
      <BtnRow>
        <PrimaryBtn label="Trocar e ver o que chegou na Wonder Trade" onClick={() => {
          const id = pick(poolOf(game));
          if (id == null) return;
          const e = { id, level: 1 + Math.floor(Math.random() * 50), ot: pick(WONDER_OTS) ?? "Ash" };
          setList((cur) => [...cur, e]);
          setMsg(`Chegou um ${nameOf(e.id)} nível ${e.level}, do treinador ${e.ot}. É com ele que você joga.`);
        }}>Trocar e ver o que chegou</PrimaryBtn>
        <GhostBtn label="Limpar a caixa da Wonder Trade" onClick={() => { setList([]); setMsg("Caixa esvaziada."); }}>Limpar a caixa</GhostBtn>
      </BtnRow>
      <Msg text={msg} />
      {last ? (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-3">
            <div className="glass-card rounded-2xl p-2">
              <PokeMini id={last.id} label={`Chegou agora · Nv. ${last.level}`} nameOf={nameOf} />
              <p className="text-[11px] text-[var(--dim)] text-center">OT: {last.ot}</p>
            </div>
          </div>
          <div className="flex flex-col gap-2 mt-3">
            {[...list].reverse().map((x, i) => (
              <div key={`${x.id}-${list.length - i}`} className="glass-card rounded-2xl px-3 py-2 flex items-center gap-3">
                <img src={artworkUrl(x.id)} alt={`Arte oficial de ${nameOf(x.id)}`} loading="lazy" className="w-12 h-12 object-contain shrink-0"
                  onError={(e) => { const el = e.currentTarget; if (el.src.includes("official-artwork")) el.src = spriteUrl(x.id); }} />
                <p className="text-sm">
                  <strong>{nameOf(x.id)}</strong> <span className="text-[var(--dim)]">Nº {String(x.id).padStart(4, "0")}</span>
                  <span className="block"><TypeChips id={x.id} /></span>
                  <span className="text-[var(--dim)] text-xs">Troca nº {list.length - i} · Nível {x.level} · OT: {x.ot}</span>
                </p>
              </div>
            ))}
          </div>
        </>
      ) : (
        <p className="text-sm text-[var(--dim)] mt-3">Nenhuma troca ainda. Captura qualquer Pokémon e sorteia o que chega no lugar dele.</p>
      )}
    </div>
  );
}

function EggPanel({ game, nameOf }: PanelProps) {
  const [team, setTeam] = useState<(number | null)[]>(emptyTeam);
  const [hatched, setHatched] = useState(0);
  const [msg, setMsg] = useState("");
  const pool = useMemo(() => poolOf(game, (id) => spIsBase(id)), [game]);
  const babies = pool.filter((id) => spIsBaby(id)).length;
  return (
    <div>
      <h3 className="font-display font-bold text-lg">Egglocke — chocar o próximo ovo</h3>
      <p className="text-sm text-[var(--dim)] mt-1">
        Cada ovo choca uma <strong>primeira forma</strong> entre as espécies da geração do jogo — neste recorte são{" "}
        <strong>{pool.length} espécies</strong> possíveis, incluindo <strong>{babies} Pokémon bebês</strong> (Pichu,
        Togepi, Wynaut e cia.).
      </p>
      <BtnRow>
        <PrimaryBtn label="Chocar um ovo pro próximo slot" onClick={() => {
          const r = drawIntoTeam(team, pool);
          setTeam(r.team);
          if (r.id != null) {
            const n = hatched + 1;
            setHatched(n);
            setMsg(`O ovo nº ${n} chocou: nasceu um ${nameOf(r.id)}${spIsBaby(r.id) ? " — um Pokémon bebê!" : "!"}`);
          } else setMsg(r.err);
        }}>Chocar um ovo pro próximo slot</PrimaryBtn>
        <GhostBtn label="Limpar o time do Egglocke" onClick={() => { setTeam(emptyTeam()); setHatched(0); setMsg("Time limpo."); }}>Limpar o time</GhostBtn>
      </BtnRow>
      <Msg text={msg} />
      <TeamSlots team={team} nameOf={nameOf} />
    </div>
  );
}

function SoulPanel({ game, nameOf }: PanelProps) {
  const [pairs, setPairs] = useState<[number, number][]>([]);
  const [usedPrim, setUsedPrim] = useState<string[]>([]);
  const [msg, setMsg] = useState("");
  return (
    <div>
      <h3 className="font-display font-bold text-lg">Soul Link — o par ligado da rota</h3>
      <p className="text-sm text-[var(--dim)] mt-1">
        Pra jogar em dupla: cada sorteio gera o <strong>par da próxima rota</strong> — um Pokémon pra cada jogador,
        ligados. Pela regra do Soul Link, os <strong>tipos principais do par são diferentes</strong> e{" "}
        <strong>não se repetem</strong> com os pares que já estão no time. Se um cair, o parceiro cai junto.
      </p>
      <BtnRow>
        <PrimaryBtn label="Sortear o par da próxima rota do Soul Link" onClick={() => {
          const prim = (id: number) => spTypes(id)[0] ?? "";
          const pool1 = poolOf(game, (id) => !usedPrim.includes(prim(id)));
          if (pool1.length < 2) { setMsg("Não há tipos principais novos suficientes neste jogo pra formar outro par sem repetir. Recomecem ou troquem de jogo."); return; }
          const a = pick(pool1);
          if (a == null) return;
          const pool2 = pool1.filter((id) => id !== a && prim(id) !== prim(a));
          if (!pool2.length) { setMsg("Não foi possível fechar o par desta rota sem repetir tipo principal. Tente de novo."); return; }
          const b = pick(pool2);
          if (b == null) return;
          setPairs((cur) => [...cur, [a, b]]);
          setUsedPrim((cur) => [...cur, prim(a), prim(b)]);
          setMsg(`Rota ${pairs.length + 1}: ${nameOf(a)} (Jogador 1) ligado a ${nameOf(b)} (Jogador 2). Um cai, o outro cai junto.`);
        }}>Sortear o par da próxima rota</PrimaryBtn>
        <GhostBtn label="Recomeçar os pares do Soul Link" onClick={() => { setPairs([]); setUsedPrim([]); setMsg("Pares apagados."); }}>Recomeçar os pares</GhostBtn>
      </BtnRow>
      <Msg text={msg} />
      {pairs.length > 0 ? (
        pairs.map((pr, i) => (
          <div key={i}>
            <p className="text-sm font-semibold mt-3">Rota {i + 1}</p>
            <PairSlots a={pr[0]} b={pr[1]} labelA="Jogador 1" labelB="Jogador 2" nameOf={nameOf} />
          </div>
        ))
      ) : (
        <p className="text-sm text-[var(--dim)] mt-3">Nenhum par ainda. Sorteiem o encontro da primeira rota.</p>
      )}
    </div>
  );
}

function WedPanel({ game, nameOf }: PanelProps) {
  const [couples, setCouples] = useState<[number, number][]>([]);
  const [msg, setMsg] = useState("");
  return (
    <div>
      <h3 className="font-display font-bold text-lg">Wedlocke — sortear o casal</h3>
      <p className="text-sm text-[var(--dim)] mt-1">
        O time anda em <strong>casais fixos</strong>: um macho e uma fêmea que só podem ser trocados um pelo outro em
        batalha. Cada sorteio forma um casal novo, de espécies que podem ser daquele gênero de verdade — o time
        completo tem <strong>3 casais (6 Pokémon)</strong>.
      </p>
      <BtnRow>
        <PrimaryBtn label="Sortear um casal do Wedlocke" onClick={() => {
          if (couples.length >= 3) { setMsg("O time já tem os 3 casais completos. Separe os casais pra recomeçar."); return; }
          const used = couples.flatMap((cp) => [cp[0], cp[1]]);
          const a = pickNew(poolOf(game, (id) => spCanMale(id)), used);
          if (a == null) { setMsg("Não há machos novos disponíveis neste jogo."); return; }
          const b = pickNew(poolOf(game, (id) => spCanFemale(id)), [...used, a]);
          if (b == null) { setMsg("Não há fêmeas novas disponíveis neste jogo."); return; }
          setCouples((cur) => [...cur, [a, b]]);
          setMsg(`Casal ${couples.length + 1} formado: ${nameOf(a)} ♂ e ${nameOf(b)} ♀. Um pelo outro, até o fim.`);
        }}>Sortear um casal</PrimaryBtn>
        <GhostBtn label="Separar todos os casais do Wedlocke" onClick={() => { setCouples([]); setMsg("Casais separados."); }}>Separar todos os casais</GhostBtn>
      </BtnRow>
      <Msg text={msg} />
      {couples.length > 0 ? (
        couples.map((cp, i) => (
          <div key={i}>
            <p className="text-sm font-semibold mt-3">Casal {i + 1}</p>
            <PairSlots a={cp[0]} b={cp[1]} labelA="♂ Macho" labelB="♀ Fêmea" nameOf={nameOf} />
          </div>
        ))
      ) : (
        <p className="text-sm text-[var(--dim)] mt-3">Nenhum casal ainda. Sorteiem o primeiro casal do time.</p>
      )}
    </div>
  );
}

function RandomizerPanel({ game, nameOf }: PanelProps) {
  const [last, setLast] = useState<number | null>(null);
  const [item, setItem] = useState("");
  const [team, setTeam] = useState<(number | null)[]>(emptyTeam);
  const [msg, setMsg] = useState("");
  return (
    <div>
      <h3 className="font-display font-bold text-lg">Randomizer — encontro, item e time embaralhados</h3>
      <p className="text-sm text-[var(--dim)] mt-1">
        Aqui vale <strong>qualquer Pokémon que já existia na geração do jogo</strong> — inclusive lendário na Rota 1.
        Sorteie o encontro embaralhado, o item que você achou no chão e até um time inteiro randomizado.
      </p>
      <BtnRow>
        <PrimaryBtn label="Sortear encontro randomizado" onClick={() => {
          const id = pick(poolOf(game));
          if (id == null) return;
          setLast(id);
          const l = spLeg(id);
          setMsg(`Apareceu um ${nameOf(id)} selvagem!${l === "L" ? " Um LENDÁRIO na rota — isso é o Randomizer." : l === "M" ? " Um MÍTICO na rota — isso é o Randomizer." : ""}`);
        }}>Sortear encontro randomizado</PrimaryBtn>
        <DarkBtn label="Sortear item achado no Randomizer" onClick={() => {
          const it = pick(RAND_ITEMS) ?? "";
          setItem(it);
          setMsg(it === "Master Ball" ? "Você achou uma MASTER BALL no chão?! O randomizador foi generoso." : `Você achou: ${it}.`);
        }}>Sortear item achado</DarkBtn>
        <DarkBtn label="Randomizar o time completo" onClick={() => {
          const pool = poolOf(game);
          const used: number[] = [];
          const next = emptyTeam();
          for (let i = 0; i < 6; i++) {
            const id = pickNew(pool, used);
            if (id == null) break;
            next[i] = id;
            used.push(id);
          }
          setTeam(next);
          setMsg("Time inteiro randomizado. Que a sorte esteja com você.");
        }}>Randomizar o time completo (6)</DarkBtn>
        <GhostBtn label="Limpar o Randomizer" onClick={() => { setLast(null); setItem(""); setTeam(emptyTeam()); setMsg("Tudo limpo."); }}>Limpar</GhostBtn>
      </BtnRow>
      <Msg text={msg} />
      {last != null && (
        <>
          <p className="text-sm font-semibold mt-3">Último encontro randomizado:</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-2">
            <div className="glass-card rounded-2xl p-2"><PokeMini id={last} nameOf={nameOf} /></div>
          </div>
        </>
      )}
      {item && <p className="text-sm mt-3 rounded-xl bg-[var(--accent-soft)] px-3 py-2"><strong>Item achado no chão:</strong> {item}</p>}
      <p className="text-sm font-semibold mt-3">Time randomizado:</p>
      <TeamSlots team={team} nameOf={nameOf} />
    </div>
  );
}

const CAGE_PERKS = [
  "Pode segurar um item em batalha",
  "Pode usar TMs livremente",
  "Se vencer a gaiola, pode ser revivido uma única vez",
  "Pode trocar de natureza com o mentor da cidade",
  "Sobrevive à primeira derrota na gaiola (imunidade única)",
  "Pode aprender um golpe de tutor/ovo especial",
];

function CagePanel({ game, nameOf }: PanelProps) {
  const [rounds, setRounds] = useState<{ id: number; perk: string }[]>([]);
  const [msg, setMsg] = useState("");
  return (
    <div>
      <h3 className="font-display font-bold text-lg">Cagelocke — o lutador da gaiola</h3>
      <p className="text-sm text-[var(--dim)] mt-1">
        Depois de cada ginásio, os times se enfrentam na gaiola. Cada sorteio define o <strong>lutador da próxima
        gaiola</strong> e o <strong>benefício</strong> que ele ganha se vencer (item, TM, reviver…). Quem perde na
        gaiola, perde o Pokémon na campanha também.
      </p>
      <BtnRow>
        <PrimaryBtn label="Sortear o lutador da próxima gaiola" onClick={() => {
          const id = pick(poolOf(game));
          if (id == null) return;
          let perk = pick(CAGE_PERKS) ?? "";
          const lastRound = rounds[rounds.length - 1];
          if (lastRound && perk === lastRound.perk) perk = pick(CAGE_PERKS) ?? perk;
          setRounds((cur) => [...cur, { id, perk }]);
          setMsg(`${nameOf(id)} entra na gaiola ${rounds.length + 1}. Se vencer: ${perk.charAt(0).toLowerCase() + perk.slice(1)}.`);
        }}>Sortear o lutador da próxima gaiola</PrimaryBtn>
        <GhostBtn label="Zerar as gaiolas do Cagelocke" onClick={() => { setRounds([]); setMsg("Histórico de gaiolas zerado."); }}>Zerar as gaiolas</GhostBtn>
      </BtnRow>
      <Msg text={msg} />
      {rounds.length > 0 ? (
        <div className="flex flex-col gap-2 mt-3">
          {[...rounds].reverse().map((r, i) => {
            const n = rounds.length - i;
            return (
              <div key={`${r.id}-${n}`} className="glass-card rounded-2xl px-3 py-2 flex items-center gap-3">
                <img src={artworkUrl(r.id)} alt={`Arte oficial de ${nameOf(r.id)}`} loading="lazy" className="w-12 h-12 object-contain shrink-0"
                  onError={(e) => { const el = e.currentTarget; if (el.src.includes("official-artwork")) el.src = spriteUrl(r.id); }} />
                <p className="text-sm">
                  <strong>{nameOf(r.id)}</strong> <span className="text-[var(--dim)]">Nº {String(r.id).padStart(4, "0")}</span>
                  <span className="block"><TypeChips id={r.id} /></span>
                  <span className="text-[var(--dim)] text-xs">Gaiola {n} (após o ginásio {n}) · Benefício se vencer: {r.perk}</span>
                </p>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="text-sm text-[var(--dim)] mt-3">Nenhuma gaiola ainda. Vença o primeiro ginásio e sorteie o lutador.</p>
      )}
    </div>
  );
}

const APO_SCENARIOS: { name: string; desc: string; types: string[] }[] = [
  { name: "Inundação global", desc: "O mundo virou mar: só sobrevivem os tipos que nadam, voam ou aguentam a água.", types: ["Água", "Voador", "Gelo", "Planta"] },
  { name: "Era do gelo", desc: "Um inverno sem fim: só os tipos duros pro frio e pra briga continuam de pé.", types: ["Gelo", "Aço", "Terrestre", "Lutador", "Fogo"] },
  { name: "Apocalipse zumbi", desc: "Os mortos andam: sobrevivem os tipos sombrios, espectrais e venenosos — e quem bate neles.", types: ["Sombrio", "Fantasma", "Veneno", "Lutador", "Aço"] },
  { name: "Erupção vulcânica", desc: "A terra treme e cospe fogo: só os tipos de pedra, fogo e chão aguentam.", types: ["Fogo", "Pedra", "Terrestre", "Aço", "Dragão"] },
  { name: "Tempestade eterna", desc: "Raios sem parar: quem voa, conduz ou desafia a tempestade sobrevive.", types: ["Elétrico", "Voador", "Aço", "Dragão", "Água"] },
  { name: "Praga de insetos", desc: "Enxames cobrem o mundo: sobrevivem os insetos, os venenosos e os predadores deles.", types: ["Inseto", "Veneno", "Voador", "Planta", "Psíquico"] },
  { name: "Deserto sem fim", desc: "Só areia e sol: os tipos do chão, da pedra e da noite dominam o que restou.", types: ["Terrestre", "Pedra", "Fogo", "Planta", "Sombrio"] },
];

function ApocalipsePanel({ game, nameOf }: PanelProps) {
  const [scen, setScen] = useState<(typeof APO_SCENARIOS)[number] | null>(null);
  const [team, setTeam] = useState<(number | null)[]>(emptyTeam);
  const [msg, setMsg] = useState("");
  const pool = useMemo(() => {
    if (!scen) return [];
    return poolOf(game, (id) => spTypes(id).some((t) => scen.types.includes(t)));
  }, [game, scen]);
  return (
    <div>
      <h3 className="font-display font-bold text-lg">Apocalocke — o cenário e os sobreviventes</h3>
      <p className="text-sm text-[var(--dim)] mt-1">
        Primeiro o sorteio escolhe o <strong>desastre</strong> da sua run — cada cenário libera só alguns tipos.
        Depois, os sobreviventes são sorteados <strong>só entre os tipos permitidos</strong>, entre as espécies da
        geração do jogo.
      </p>
      <BtnRow>
        <PrimaryBtn label="Sortear o cenário do apocalipse" onClick={() => {
          const s = pick(APO_SCENARIOS);
          if (!s) return;
          setScen(s);
          setTeam(emptyTeam());
          setMsg(`O desastre é: ${s.name}. O time foi limpo — só sobreviventes do cenário entram agora.`);
        }}>Sortear o cenário do apocalipse</PrimaryBtn>
        <DarkBtn label="Sortear sobrevivente pro próximo slot" onClick={() => {
          if (!scen) { setMsg("Primeiro sorteie o cenário do apocalipse."); return; }
          const r = drawIntoTeam(team, pool);
          setTeam(r.team);
          setMsg(r.id != null ? `Sobrevivente encontrado: ${nameOf(r.id)} — tipo ${spTypes(r.id).join("/")}.` : r.err);
        }}>Sortear sobrevivente pro próximo slot</DarkBtn>
        <GhostBtn label="Limpar o time do Apocalocke" onClick={() => { setTeam(emptyTeam()); setMsg("Time limpo (o cenário continua o mesmo)."); }}>Limpar o time</GhostBtn>
      </BtnRow>
      <Msg text={msg} />
      {scen && (
        <div className="text-sm mt-3 rounded-xl bg-[var(--accent-soft)] px-3 py-2">
          <strong>{scen.name}</strong> — {scen.desc}
          <span className="flex flex-wrap items-center gap-1 mt-1.5">
            <span className="font-semibold mr-1">Tipos sobreviventes:</span>
            {scen.types.map((t) => (
              <span key={t} className="rounded-full bg-[var(--surface)] text-[var(--accent)] text-[10px] font-bold px-2 py-0.5">{t}</span>
            ))}
          </span>
          <span className="text-xs text-[var(--dim)]">{pool.length} espécies possíveis neste jogo.</span>
        </div>
      )}
      <p className="text-sm font-semibold mt-3">Os sobreviventes:</p>
      <TeamSlots team={team} nameOf={nameOf} />
    </div>
  );
}

function LittlePanel({ game, nameOf }: PanelProps) {
  const [team, setTeam] = useState<(number | null)[]>(emptyTeam);
  const [msg, setMsg] = useState("");
  const pool = useMemo(() => poolOf(game, (id) => spIsBase(id)), [game]);
  return (
    <div>
      <h3 className="font-display font-bold text-lg">Littlelocke — só primeiras formas</h3>
      <p className="text-sm text-[var(--dim)] mt-1">
        Nada de evoluir: o sorteio só puxa <strong>primeiras formas</strong> de cada linha evolutiva — neste jogo são{" "}
        <strong>{pool.length} espécies</strong> possíveis. Pikachu sim, Raichu não.
      </p>
      <BtnRow>
        <PrimaryBtn label="Sortear Pokémon pro próximo slot do Littlelocke" onClick={() => {
          const r = drawIntoTeam(team, pool);
          setTeam(r.team);
          setMsg(r.id != null ? `Veio um ${nameOf(r.id)} — pequenininho e sem evoluir, como manda o Littlelocke.` : r.err);
        }}>Sortear Pokémon pro próximo slot</PrimaryBtn>
        <GhostBtn label="Limpar o time do Littlelocke" onClick={() => { setTeam(emptyTeam()); setMsg("Time limpo."); }}>Limpar o time</GhostBtn>
      </BtnRow>
      <Msg text={msg} />
      <TeamSlots team={team} nameOf={nameOf} />
    </div>
  );
}

type ChessPiece = { k: string; n: string; rule: string; pool: (game: RzGame) => number[] };
const CHESS_PIECES: ChessPiece[] = [
  { k: "rei", n: "♔ Rei", rule: "O Rei é o seu inicial — sorteado entre os 3 iniciais do jogo. Se o Rei cair, a campanha acaba na hora: proteja ele a qualquer custo.", pool: (game) => [...(STARTERS[game.sg] ?? [1, 4, 7])] },
  { k: "rainha", n: "♕ Rainha", rule: "A Rainha é sempre fêmea e é a peça mais livre do tabuleiro: pode usar qualquer golpe, item e TM.", pool: (game) => poolOf(game, (id) => spCanFemale(id)) },
  { k: "torre", n: "♖ Torre", rule: "A Torre é a muralha do time: só Pokémon dos tipos Pedra, Aço ou Terrestre, feitos pra aguentar a linha de frente.", pool: (game) => poolOf(game, (id) => spTypes(id).some((t) => ["Pedra", "Aço", "Terrestre"].includes(t))) },
  { k: "bispo", n: "♗ Bispo", rule: "O Bispo ataca pelas diagonais: só Pokémon dos tipos Psíquico, Fada ou Fantasma.", pool: (game) => poolOf(game, (id) => spTypes(id).some((t) => ["Psíquico", "Fada", "Fantasma"].includes(t))) },
  { k: "cavalo", n: "♘ Cavalo", rule: "O Cavalo pula a linha inimiga: só Pokémon dos tipos Elétrico, Voador ou Sombrio — rápidos e imprevisíveis.", pool: (game) => poolOf(game, (id) => spTypes(id).some((t) => ["Elétrico", "Voador", "Sombrio"].includes(t))) },
  { k: "peao", n: "♙ Peão", rule: "O Peão é uma primeira forma e não pode evoluir enquanto for peão. Se sobreviver até o fim da campanha, ele é promovido e finalmente pode evoluir.", pool: (game) => poolOf(game, (id) => spIsBase(id)) },
];

function ChessPanel({ game, nameOf }: PanelProps) {
  const [board, setBoard] = useState<Record<string, number>>({});
  const [piece, setPiece] = useState("rei");
  const [msg, setMsg] = useState("");
  const cur = CHESS_PIECES.find((p) => p.k === piece) ?? CHESS_PIECES[0];
  return (
    <div>
      <h3 className="font-display font-bold text-lg">Chesslocke — sorteie peça por peça</h3>
      <p className="text-sm text-[var(--dim)] mt-1">
        Cada peça do tabuleiro tem o <strong>seu próprio randomizador</strong>, com o filtro da regra dela. Escolha a
        peça, leia a regra e sorteie o Pokémon dela — o tabuleiro monta o seu time de 6.
      </p>
      <div className="flex gap-2 overflow-x-auto pb-2 mt-3 -mx-1 px-1" role="tablist" aria-label="Peças do Chesslocke">
        {CHESS_PIECES.map((pc) => (
          <button
            key={pc.k}
            type="button"
            role="tab"
            aria-selected={piece === pc.k}
            aria-label={`Selecionar a peça ${pc.n}`}
            onClick={() => setPiece(pc.k)}
            className={`shrink-0 rounded-full px-3.5 py-2 font-display font-bold text-sm border ${piece === pc.k ? "glass-primary border-transparent" : "glass-chip"}`}
          >
            {pc.n}
          </button>
        ))}
      </div>
      {cur && <p className="text-sm mt-1"><strong>{cur.n}:</strong> {cur.rule}</p>}
      <BtnRow>
        <PrimaryBtn label="Sortear Pokémon pra peça selecionada do Chesslocke" onClick={() => {
          if (!cur) return;
          const used = Object.entries(board).filter(([k]) => k !== cur.k).map(([, v]) => v);
          const id = pickNew(cur.pool(game), used);
          if (id == null) { setMsg(`Não há Pokémon novo disponível pra peça ${cur.n} neste jogo (sem repetir o resto do tabuleiro).`); return; }
          setBoard((b) => ({ ...b, [cur.k]: id }));
          setMsg(`O ${cur.n} da sua run é ${nameOf(id)}!`);
        }}>Sortear Pokémon pra peça selecionada</PrimaryBtn>
        <GhostBtn label="Esvaziar o tabuleiro do Chesslocke" onClick={() => { setBoard({}); setMsg("Tabuleiro vazio. Nova partida, novas peças."); }}>Esvaziar o tabuleiro</GhostBtn>
      </BtnRow>
      <Msg text={msg} />
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-3">
        {CHESS_PIECES.map((q) => {
          const id = board[q.k];
          return id == null ? (
            <div key={q.k} className="rounded-2xl border border-dashed border-[var(--border)] p-3 text-center text-xs text-[var(--dim)] flex items-center justify-center min-h-[7rem]">
              {q.n} — vazio
            </div>
          ) : (
            <div key={q.k} className="glass-card rounded-2xl p-2">
              <PokeMini id={id} label={q.n} nameOf={nameOf} />
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------- Tela principal ----------

const RZ_TABS = [
  ["classico", "Clássico"], ["hardcore", "Hardcore"], ["monotype", "Monotype"], ["wonder", "Wonderlocke"],
  ["egg", "Egglocke"], ["soul", "Soul Link"], ["wed", "Wedlocke"], ["randomizer", "Randomizer"],
  ["cage", "Cagelocke"], ["apocalipse", "Apocalocke"], ["little", "Littlelocke"], ["chess", "Chesslocke"],
] as const;
type RzTab = (typeof RZ_TABS)[number][0];

export function NuzlockeView() {
  // Nomes das espécies (PokéAPI via servidor), pra mostrar nome em vez de
  // só número nos sorteios — mesmo padrão do seletor de parceiro do perfil.
  const dexQueries = useQueries({
    queries: [1, 2, 3, 4, 5, 6, 7, 8, 9].map((gen) => ({
      queryKey: ["dex", gen],
      queryFn: () => api.getPokedex({ gen }),
      staleTime: 1000 * 60 * 60,
    })),
  });
  const nameMap = useMemo(() => {
    const m = new Map<number, string>();
    for (const q of dexQueries) {
      for (const e of q.data?.entries ?? []) {
        if (e.id >= 1 && e.id <= 1025 && !m.has(e.id)) m.set(e.id, prettyName(e.name));
      }
    }
    return m;
  }, [dexQueries]);
  const namesLoading = dexQueries.some((q) => q.isPending);
  const nameOf: NameOf = (id) => nameMap.get(id) ?? `Pokémon nº ${id}`;

  const [gameId, setGameId] = useState(DATA.rzGames[2]?.id ?? "rse");
  const game = DATA.rzGames.find((g) => g.id === gameId) ?? DATA.rzGames[0] ?? { id: "rse", name: "Pokémon Ruby / Sapphire / Emerald", max: 386, sg: 3 };
  const [epoch, setEpoch] = useState(0);

  // Sorteio do desafio
  const [challenge, setChallenge] = useState<{ name: string; extra: string } | null>(null);

  // Monotype
  const [monoType, setMonoTypeState] = useState("");
  const [monoTeam, setMonoTeam] = useState<(number | null)[]>(emptyTeam);
  const [monoMsg, setMonoMsg] = useState("");
  const monoPool = useMemo(
    () => (monoType ? poolOf(game, (id) => spTypes(id).includes(monoType)) : []),
    [game, monoType],
  );

  function applyMonoType(t: string) {
    setMonoTypeState(t);
    setMonoTeam(emptyTeam());
  }

  function drawChallenge() {
    const chosen = pick(NUZ);
    if (!chosen) return;
    let extra = "";
    if (chosen.name === "Monotype") {
      const t = pick(TYPES) ?? "Normal";
      extra = `Tipo sorteado: ${t} — seu time inteiro é desse tipo. O tipo já foi aplicado no randomizador Monotype logo abaixo, é só sortear os Pokémon do tipo pros seus slots.`;
      applyMonoType(t);
      setMonoMsg(`Tipo ${t} aplicado pelo sorteio de desafio. Sorteie os Pokémon do tipo pros seus slots.`);
    }
    if (chosen.name === "Randomizer") extra = "Embaralhe encontros, itens e times — e boa sorte na Rota 1.";
    if (chosen.name === "Soul Link") extra = "Chame um parceiro: vocês jogam ligados, rota a rota.";
    setChallenge({ name: chosen.name, extra });
  }

  function changeGame(id: string) {
    setGameId(id);
    setMonoTeam(emptyTeam());
    setEpoch((e) => e + 1);
  }

  const [rzTab, setRzTab] = useState<RzTab>("classico");
  const panelProps: PanelProps = { game, nameOf };

  return (
    <div>
      <p className="text-sm text-[var(--dim)]">
        Regra base: só o primeiro Pokémon de cada rota, e quem desmaiar está fora. Sorteie o seu desafio — caiu
        Monotype, o tipo vem junto.
      </p>
      {namesLoading && <p className="text-xs text-[var(--dim)] mt-1">Carregando os nomes da Pokédex pros sorteios…</p>}

      {/* Sorteio do desafio */}
      <section aria-label="Sortear o seu Nuzlocke" className="glass-card rounded-[22px] p-4 mt-3 text-center">
        <h2 className="font-display font-bold text-lg">Qual vai ser o seu próximo desafio?</h2>
        <div aria-live="polite" className="mt-3 rounded-2xl glass-chip px-4 py-4">
          {challenge ? (
            <>
              <p className="font-display font-bold text-2xl">{challenge.name}</p>
              {challenge.extra && <p className="text-sm text-[var(--dim)] mt-1">{challenge.extra}</p>}
            </>
          ) : (
            <p className="text-sm text-[var(--dim)]">
              Toque no botão pra sortear
              <span className="block text-xs">Vale pra qualquer jogo da série principal</span>
            </p>
          )}
        </div>
        <button type="button" onClick={drawChallenge} aria-label="Sortear meu Nuzlocke" className="mt-3 w-full rounded-2xl glass-primary font-display font-bold text-lg py-3">
          🎲 Sortear meu Nuzlocke
        </button>
        {challenge && (
          <button type="button" onClick={drawChallenge} aria-label="Sortear o desafio de novo" className="mt-2 rounded-full glass-chip px-4 py-2 text-sm font-semibold">
            Sortear de novo
          </button>
        )}
      </section>

      {/* Jogo compartilhado */}
      <div className="mt-4">
        <label htmlFor="rz-game" className="text-sm font-semibold">Jogo (vale pra todos os randomizadores abaixo)</label>
        <select
          id="rz-game"
          value={game.id}
          onChange={(e) => changeGame(e.target.value)}
          className="mt-1 w-full rounded-2xl glass-input px-4 py-2.5"
        >
          {DATA.rzGames.map((g) => (
            <option key={g.id} value={g.id}>{g.name}</option>
          ))}
        </select>
        <p className="text-xs text-[var(--dim)] mt-1.5">
          Os randomizadores puxam do banco completo do site: todas as espécies da Pokédex Nacional que já existiam
          na geração do jogo escolhido, com o tipo real de cada uma. Trocar o jogo limpa os times sorteados.
        </p>
      </div>

      {/* Monotype */}
      <h2 className="font-display font-bold text-xl mt-6">Monotype — randomizador de tipo e de Pokémon do tipo</h2>
      <p className="text-sm text-[var(--dim)] mt-1">
        Primeiro sorteie o tipo do seu Monotype (ou escolha na lista). Depois sorteie Pokémon <strong>só daquele
        tipo</strong>, entre as espécies que já existiam na geração do jogo escolhido — um pra cada slot do seu time.
        Exemplo: caiu Fantasma no Emerald, o sorteio só puxa Pokémon Fantasma que existem até a Gen 3, como Gengar,
        Misdreavus, Banette e Dusclops.
      </p>
      <section id="nuz-mono-card" aria-label="Randomizador Monotype" className="glass-card rounded-[22px] p-4 mt-3">
        <div className="flex flex-wrap gap-3 items-end">
          <PrimaryBtn label="Sortear o tipo do Monotype" onClick={() => {
            const t = pick(TYPES) ?? "Normal";
            applyMonoType(t);
            setMonoMsg(`Tipo sorteado: ${t}. Agora é só sortear os Pokémon do tipo pros seus slots.`);
          }}>🎲 Sortear o tipo do Monotype</PrimaryBtn>
          <div>
            <label htmlFor="mono-type-sel" className="text-xs font-bold block">Ou escolha o tipo</label>
            <select
              id="mono-type-sel"
              value={monoType}
              onChange={(e) => {
                applyMonoType(e.target.value);
                setMonoMsg(e.target.value ? `Tipo escolhido: ${e.target.value}. Time limpo pra montar do zero.` : "");
              }}
              className="mt-1 rounded-xl glass-input px-3 py-2.5"
            >
              <option value="">— nenhum tipo ainda —</option>
              {TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          {monoType && (
            <p role="status" className="text-sm font-bold">
              Tipo do Monotype: <span className="rounded-full bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-bold px-2.5 py-1">{monoType}</span>
            </p>
          )}
        </div>
        <p className="text-xs text-[var(--dim)] mt-3">
          {monoType ? (
            <>Pokédex de <strong>{game.name}</strong>: <strong>{monoPool.length} Pokémon</strong> do tipo{" "}
            <strong>{monoType}</strong> disponíveis pro sorteio — todas as espécies da Pokédex Nacional até a geração
            deste jogo, incluindo quem tem {monoType} como segundo tipo.</>
          ) : (
            "Sorteie ou escolha um tipo pra ver quantos Pokémon dele existem entre as espécies da geração do jogo."
          )}
        </p>
        <BtnRow>
          <DarkBtn label="Sortear Pokémon do tipo pro próximo slot do Monotype" onClick={() => {
            if (!monoType) { setMonoMsg("Primeiro sorteie ou escolha o tipo do Monotype."); return; }
            const r = drawIntoTeam(monoTeam, monoPool);
            setMonoTeam(r.team);
            setMonoMsg(r.id != null ? `${nameOf(r.id)} entrou no slot ${r.team.indexOf(r.id) + 1} — tipo ${monoType}, entre as espécies da geração de ${game.name}.` : monoTeam.indexOf(null) < 0 ? "O time já está completo, com 6 Pokémon. Tire um do slot ou limpe o time pra sortear outro." : `Não há mais Pokémon do tipo ${monoType} diferentes neste jogo.`);
          }}>Sortear Pokémon do tipo pro próximo slot</DarkBtn>
          <DarkBtn label="Sortear o time Monotype completo" onClick={() => {
            if (!monoType) { setMonoMsg("Primeiro sorteie ou escolha o tipo do Monotype."); return; }
            const used: number[] = [];
            const next = emptyTeam();
            const n = Math.min(6, monoPool.length);
            for (let i = 0; i < n; i++) {
              const id = pickNew(monoPool, used);
              if (id == null) break;
              next[i] = id;
              used.push(id);
            }
            setMonoTeam(next);
            setMonoMsg(monoPool.length >= 6 ? `Time completo sorteado: 6 Pokémon do tipo ${monoType}.` : `Só existem ${monoPool.length} Pokémon do tipo ${monoType} neste jogo — time montado com todos eles.`);
          }}>Sortear o time completo (6)</DarkBtn>
          <GhostBtn label="Limpar o time Monotype" onClick={() => { setMonoTeam(emptyTeam()); setMonoMsg("Time limpo."); }}>Limpar o time</GhostBtn>
        </BtnRow>
        <Msg text={monoMsg} />
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-3">
          {monoTeam.map((id, i) =>
            id == null ? (
              <div key={i} className="rounded-2xl border border-dashed border-[var(--border)] p-3 text-center text-xs text-[var(--dim)] flex items-center justify-center min-h-[7rem]">
                Slot {i + 1} — vazio
              </div>
            ) : (
              <div key={i} className="glass-card rounded-2xl p-2">
                <PokeMini id={id} label={`Slot ${i + 1}`} nameOf={nameOf} />
                <div className="flex gap-1.5 justify-center mt-1.5">
                  <button
                    type="button"
                    aria-label={`Sortear outro Pokémon pro slot ${i + 1} do Monotype`}
                    onClick={() => {
                      const used = monoTeam.filter((x, j): x is number => x != null && j !== i);
                      const nid = pickNew(monoPool, used);
                      if (nid == null) { setMonoMsg(`Não há outro Pokémon do tipo ${monoType} disponível pra trocar.`); return; }
                      const next = [...monoTeam];
                      next[i] = nid;
                      setMonoTeam(next);
                      setMonoMsg(`Slot ${i + 1} trocado pra ${nameOf(nid)}.`);
                    }}
                    className="rounded-full glass-chip px-2.5 py-1 text-[11px] font-semibold"
                  >
                    ↻ Sortear outro
                  </button>
                  <button
                    type="button"
                    aria-label={`Tirar o Pokémon do slot ${i + 1} do Monotype`}
                    onClick={() => {
                      const next = [...monoTeam];
                      next[i] = null;
                      setMonoTeam(next);
                      setMonoMsg(`Slot ${i + 1} esvaziado.`);
                    }}
                    className="rounded-full glass-chip px-2.5 py-1 text-[11px] font-semibold"
                  >
                    ✕ Tirar
                  </button>
                </div>
              </div>
            ),
          )}
        </div>
      </section>

      {/* Randomizador de cada desafio */}
      <h2 className="font-display font-bold text-xl mt-6">Randomizador de cada desafio</h2>
      <p className="text-sm text-[var(--dim)] mt-1">
        Cada variante tem o <strong>seu próprio randomizador</strong>, com as regras e os papéis dela: no Chesslocke
        você sorteia peça por peça (Rei, Rainha, Torre, Bispo, Cavalo e Peão, cada uma com seu filtro), no Soul Link
        sorteia o par ligado da rota, no Wedlocke sorteia o casal, no Apocalocke sorteia o cenário e depois os
        sobreviventes — e assim por diante.
      </p>
      <div className="flex gap-2 overflow-x-auto pb-2 mt-3 -mx-1 px-1" role="tablist" aria-label="Escolher a variante do randomizador">
        {RZ_TABS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={rzTab === id}
            aria-label={`Abrir o randomizador ${label}`}
            onClick={() => setRzTab(id)}
            className={`shrink-0 rounded-full px-4 py-2 font-display font-bold text-sm border ${rzTab === id ? "glass-primary border-transparent" : "glass-chip"}`}
          >
            {label}
          </button>
        ))}
      </div>
      <section aria-label={`Randomizador ${RZ_TABS.find(([id]) => id === rzTab)?.[1] ?? ""}`} className="glass-card rounded-[22px] p-4 mt-2">
        <div key={epoch}>
          <div hidden={rzTab !== "classico"}><ClassicoPanel {...panelProps} /></div>
          <div hidden={rzTab !== "hardcore"}><HardcorePanel {...panelProps} /></div>
          <div hidden={rzTab !== "monotype"}><MonotypeTabPanel /></div>
          <div hidden={rzTab !== "wonder"}><WonderPanel {...panelProps} /></div>
          <div hidden={rzTab !== "egg"}><EggPanel {...panelProps} /></div>
          <div hidden={rzTab !== "soul"}><SoulPanel {...panelProps} /></div>
          <div hidden={rzTab !== "wed"}><WedPanel {...panelProps} /></div>
          <div hidden={rzTab !== "randomizer"}><RandomizerPanel {...panelProps} /></div>
          <div hidden={rzTab !== "cage"}><CagePanel {...panelProps} /></div>
          <div hidden={rzTab !== "apocalipse"}><ApocalipsePanel {...panelProps} /></div>
          <div hidden={rzTab !== "little"}><LittlePanel {...panelProps} /></div>
          <div hidden={rzTab !== "chess"}><ChessPanel {...panelProps} /></div>
        </div>
      </section>

      {/* Os tipos de Nuzlocke */}
      <h2 className="font-display font-bold text-xl mt-6">Os tipos de Nuzlocke</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
        {NUZ.map((n) => (
          <article key={n.name} className="glass-card rounded-[22px] p-4">
            <h3 className="font-display font-bold">{n.name}</h3>
            <p className="text-sm text-[var(--dim)] mt-1">{n.desc}</p>
          </article>
        ))}
      </div>
    </div>
  );
}
