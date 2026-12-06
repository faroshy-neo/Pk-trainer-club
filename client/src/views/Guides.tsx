import nuzData from "../data/nuzlocke.json";
import sectionsData from "../data/sections.json";
import chartData from "../data/type-chart.json";
import { ITEM_IMGS } from "../data/items";
import { LegacySection } from "./Static";

// ---------- Tipos & Fraquezas ----------
// Tabela dos 18 tipos vinda do site final (com a linha do tipo Normal
// corrigida: Normal não bate forte em Pedra/Aço — esses tipos é que
// resistem a ele, como a PokéAPI confirma na Pokédex deste app).

type ChartRow = { type: string; strong: string[]; weak: string[]; zero: string[] };
const CHART = chartData as ChartRow[];

function attackersThatHit(type: string): string[] {
  return CHART.filter((a) => a.strong.includes(type)).map((a) => a.type);
}
function attackersBlockedBy(type: string): string[] {
  return CHART.filter((a) => a.zero.includes(type)).map((a) => a.type);
}

export function TypesView() {
  return (
    <div>
      <p className="text-sm text-[var(--dim)]">
        Super efetivo = dano ×2. Com dois tipos, pode virar ×4. Monte seu time cobrindo as fraquezas um do outro.
      </p>
      <div className="glass-card rounded-[22px] mt-3 overflow-x-auto">
        <table className="w-full text-sm min-w-[560px]">
          <caption className="sr-only">Tabela dos 18 tipos: em quem cada tipo bate forte, de quem apanha e a quais ataques é imune defendendo</caption>
          <thead>
            <tr className="text-left border-b border-[var(--border)]">
              <th scope="col" className="px-3 py-2.5 font-display">Tipo</th>
              <th scope="col" className="px-3 py-2.5 font-display">Bate forte em (×2)</th>
              <th scope="col" className="px-3 py-2.5 font-display">Apanha de (×2)</th>
              <th scope="col" className="px-3 py-2.5 font-display">Imunidade defendendo</th>
            </tr>
          </thead>
          <tbody>
            {CHART.map((row) => {
              const weakTo = attackersThatHit(row.type);
              const immuneTo = attackersBlockedBy(row.type);
              return (
                <tr key={row.type} className="border-b border-[var(--border)] last:border-0 align-top">
                  <td className="px-3 py-2 font-display font-bold whitespace-nowrap">{row.type}</td>
                  <td className="px-3 py-2">{row.strong.length ? row.strong.join(", ") : "—"}</td>
                  <td className="px-3 py-2">{weakTo.length ? weakTo.join(", ") : "—"}</td>
                  <td className="px-3 py-2">{immuneTo.length ? `Imune a: ${immuneTo.join(", ")}` : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <h2 className="font-display font-bold text-xl mt-6">Leitura rápida pra batalha</h2>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3">
        <article className="glass-card rounded-[22px] p-4">
          <h3 className="font-display font-bold">Cobertura</h3>
          <p className="text-sm text-[var(--dim)] mt-1">Um time competitivo tenta acertar o máximo de tipos com dano ×2. Gelo, Terrestre e Lutador são dos tipos ofensivos que cobrem mais alvos.</p>
        </article>
        <article className="glass-card rounded-[22px] p-4">
          <h3 className="font-display font-bold">Fraqueza ×4</h3>
          <p className="text-sm text-[var(--dim)] mt-1">Tipos duplos podem abrir um buraco enorme: Gyarados (Água/Voador) toma ×4 de Elétrico; Tyranitar (Pedra/Sombrio) toma ×4 de Lutador.</p>
        </article>
        <article className="glass-card rounded-[22px] p-4">
          <h3 className="font-display font-bold">Imunidades grátis</h3>
          <p className="text-sm text-[var(--dim)] mt-1">Trocar pra um Pokémon imune (Terrestre contra Elétrico, Fantasma contra Normal e Lutador, Aço contra Veneno) é a jogada defensiva mais barata que existe.</p>
        </article>
      </div>
    </div>
  );
}

// ---------- Mapas & Regiões ----------
// Resumo de cada região (mesmos dados do site final) com o link direto pro
// mapa da região no Pokéarth do Serebii.net, fonte dos mapas.

const REGIONS = (nuzData as { regions: string[][] }).regions;
const REGION_SLUG: Record<string, string> = {
  Kanto: "kanto", Johto: "johto", Hoenn: "hoenn", Sinnoh: "sinnoh", Unova: "unova",
  Kalos: "kalos", Alola: "alola", Galar: "galar", Paldea: "paldea",
};

export function MapsView() {
  return (
    <div>
      <p className="text-sm text-[var(--dim)]">
        Um resumo de cada região — e o roteiro completo de Hoenn. Os <strong>mapas completos</strong> de cada região
        estão no <strong>Pokéarth do Serebii.net</strong>: cada cartão abaixo linka direto pro mapa daquela região
        no Serebii (fonte dos mapas: Serebii.net).
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-4">
        {REGIONS.map((r) => {
          const name = r[0] ?? "";
          const slug = REGION_SLUG[name];
          const href = slug ? `https://www.serebii.net/pokearth/${slug}/` : "https://www.serebii.net/pokearth/";
          return (
            <article key={name} className="glass-card rounded-[22px] p-4">
              <h3 className="font-display font-bold">{name}</h3>
              <p className="text-xs text-[var(--accent)] font-semibold mt-0.5">{r[1]}</p>
              <p className="text-sm text-[var(--dim)] mt-1">{r[2]}</p>
              <p className="mt-3">
                <a href={href} target="_blank" rel="noreferrer" className="rounded-full glass-chip px-3.5 py-2 text-sm font-semibold inline-block">
                  🗺️ {slug ? `Ver o mapa de ${name} no Serebii (Pokéarth)` : "Mapas no Serebii (Pokéarth)"}
                </a>
              </p>
              <p className="text-xs text-[var(--dim)] mt-2">Mapa: Serebii.net (Pokéarth).</p>
            </article>
          );
        })}
      </div>

      <h2 className="font-display font-bold text-xl mt-6">Hoenn em ordem de viagem</h2>
      <p className="text-sm text-[var(--dim)] mt-1">Rota resumida de Ruby, Sapphire e Emerald — o caminho que os detonados seguem passo a passo.</p>
      <div className="glass-card rounded-[22px] p-4 mt-3">
        <p className="text-sm leading-relaxed">
          Littleroot → Rota 101 → Oldale → Petalburg → Petalburg Woods → <strong>Rustboro (Ginásio 1)</strong> →
          Rusturf Tunnel → <strong>Dewford (Ginásio 2)</strong> → Granite Cave → Slateport → Rota 110 →{" "}
          <strong>Mauville (Ginásio 3)</strong> → Rota 111/112 → Fiery Path → Fallarbor → Meteor Falls → Mt. Chimney →{" "}
          <strong>Lavaridge (Ginásio 4)</strong> → deserto da Rota 111 → <strong>Petalburg (Ginásio 5)</strong> → Rota
          118/119 → Weather Institute → <strong>Fortree (Ginásio 6)</strong> → Rota 120/121 → Mt. Pyre → Lilycove →
          esconderijo da equipe vilã → Rota 124 → <strong>Mossdeep (Ginásio 7)</strong> → fundo do mar → Seafloor
          Cavern → <strong>Sootopolis (Ginásio 8)</strong> → Victory Road → Ever Grande City →{" "}
          <strong>Liga Pokémon</strong>.
        </p>
      </div>
    </div>
  );
}

// ---------- Ataques & Itens (conteúdo do site final) ----------
// O HTML veio do site final; os sprites de itens (assets/items/*.png do
// site) viraram arquivos próprios deste app e os caminhos são trocados
// pelos arquivos importados antes de renderizar.

const SECTIONS = sectionsData as { jogar: string; ajuda: string; ataques: string; competitivo: string };

function ataquesHtml(): string {
  return SECTIONS.ataques.replace(/assets\/items\/([a-z0-9]+\.png)/g, (whole, file: string) => ITEM_IMGS[file] ?? whole);
}

export function MovesItemsView() {
  return <LegacySection html={ataquesHtml()} label="Ataques, HMs, TMs e itens especiais" />;
}

export function CompetitiveGuideView() {
  return <LegacySection html={SECTIONS.competitivo} label="Competitivo: do zero ao primeiro time" />;
}
