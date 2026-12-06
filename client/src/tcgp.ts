// Pokémon TCG Pocket: raridades, fotos oficiais das cartas e tipos —
// compartilhado entre o catálogo de cartas e o quadro de trocas de
// cartas. As fotos vêm prontas do servidor (TCGdex nas coleções que ela
// cobre; Serebii — a fonte do catálogo do Pokémon GO Hub — nas 12
// coleções mais novas).

import { TYPE_PT } from "./lib";

export type TcgRarityInfo = {
  /** Nome curto em português. */
  label: string;
  /** Símbolo da raridade como aparece na carta. */
  symbol: string;
  /** Custo em Pó Brilhante (Shinedust) por troca; null = não troca. */
  shinedust: number | null;
  tradable: boolean;
  /** Custo em Pack Points pra fabricar a carta no jogo (quando conferido). */
  packPoints?: number;
  /** Quão difícil é tirar: nota curta mostrada nas cartas especiais. */
  chase?: string;
};

// Regras do próprio jogo: só troca carta da MESMA raridade; promocional,
// imersiva de 3 estrelas e Coroa nunca trocam. Os Pack Points e as
// chances das especiais são os do Pokémon GO Hub (ficha de cada carta:
// ex. Charizard ex Coroa de Genetic Apex = 2.500 Pack Points e
// 0,013%/0,053% por slot no pacote comum).
export const TCG_RARITY: Record<string, TcgRarityInfo> = {
  diamond1: { label: "1 diamante", symbol: "◆", shinedust: 0, tradable: true },
  diamond2: { label: "2 diamantes", symbol: "◆◆", shinedust: 0, tradable: true },
  diamond3: { label: "3 diamantes", symbol: "◆◆◆", shinedust: 1200, tradable: true },
  diamond4: { label: "4 diamantes", symbol: "◆◆◆◆", shinedust: 5000, tradable: true },
  star1: { label: "1 estrela", symbol: "★", shinedust: 4000, tradable: true, packPoints: 400, chase: "Arte completa (full art) — já é carta de colecionador." },
  star2: { label: "2 estrelas", symbol: "★★", shinedust: 25000, tradable: true, packPoints: 1250, chase: "Arte completa especial — uma das mais difíceis de tirar do pacote." },
  star3: { label: "3 estrelas (imersiva)", symbol: "★★★", shinedust: null, tradable: false, packPoints: 1500, chase: "Imersiva: a arte ganha vida em 3D. Chance de ≈0,22% no 4º slot do pacote — raríssima." },
  crown: { label: "Coroa dourada", symbol: "👑", shinedust: null, tradable: false, packPoints: 2500, chase: "A carta MAIS rara do jogo: dourada, ≈0,013% no 4º slot do pacote (menos de 0,1% por pacote)." },
  shiny1: { label: "Shiny 1 estrela", symbol: "✦", shinedust: 10000, tradable: true, chase: "Versão shiny (cores trocadas) — só sai nas coleções com cartas shiny." },
  shiny2: { label: "Shiny 2 estrelas", symbol: "✦✦", shinedust: 30000, tradable: true, chase: "Shiny de arte completa — mais rara que a de 2 estrelas comum, das mais difíceis de tirar." },
  none: { label: "Promocional", symbol: "PROMO", shinedust: null, tradable: false },
  unknown: { label: "Raridade não carregada", symbol: "?", shinedust: null, tradable: false },
};

export function rarityInfo(key: string): TcgRarityInfo {
  return TCG_RARITY[key] ?? TCG_RARITY.none!;
}

/** Raridades "especiais" — as cartas de colecionador que ficam depois
 * das numeradas em cada coleção (secretas): estrelas, shiny e Coroa. */
export const SPECIAL_RARITIES = new Set(["star1", "star2", "star3", "crown", "shiny1", "shiny2"]);

export function isSpecialRarity(key: string): boolean {
  return SPECIAL_RARITIES.has(key);
}

/** Ordem de "desejo" das especiais: Coroa primeiro, depois imersivas,
 * shiny de 2 estrelas, 2 estrelas, shiny de 1 estrela e 1 estrela. */
const SPECIAL_RANK: Record<string, number> = {
  crown: 0, star3: 1, shiny2: 2, star2: 3, shiny1: 4, star1: 5,
};

export function specialRank(key: string): number {
  return SPECIAL_RANK[key] ?? 99;
}

const TCG_TYPE_SLUG: Record<string, string> = {
  Grass: "grass",
  Fire: "fire",
  Water: "water",
  Lightning: "electric",
  Psychic: "psychic",
  Fighting: "fighting",
  Darkness: "dark",
  Metal: "steel",
  Dragon: "dragon",
  Colorless: "normal",
  Fairy: "fairy",
};

export function tcgTypePt(enType: string): string {
  const slug = TCG_TYPE_SLUG[enType];
  return (slug && TYPE_PT[slug]) || enType;
}

export function formatReleaseDate(iso: string): string {
  if (!iso) return "";
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" });
}

/** Carta escolhida num seletor (catálogo ou quadro de trocas de cartas). */
export type PickedCard = {
  id: string;
  localId: string;
  name: string;
  image: string;
  setId: string;
  setName: string;
  rarity: string;
};
