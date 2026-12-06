import { actionFields } from "@hatch/space-sdk/fields";
import type { Actions } from "../../server/src/actions";
import type { ApiResponse } from "./api";
import { api } from "./api";

export const FIELDS = actionFields<typeof Actions>();
export { api };

export type PublicUser = NonNullable<ApiResponse<typeof api, "me">["user"]>;

export const TOKEN_KEY = "pkc_token";
export const AVATAR_CHOICES = ["🔥", "💧", "🍃", "⚡", "🌙", "⭐", "🐉", "🎮", "🧢", "🔮", "🌸", "❄️"];

export function getToken(): string {
  try {
    return localStorage.getItem(TOKEN_KEY) ?? "";
  } catch {
    return "";
  }
}

export function setToken(token: string) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* ignore */
  }
}

/** Redimensiona a foto no aparelho e devolve base64 JPEG pronto pra action. */
export async function processPhoto(
  file: File,
  maxSize: number,
): Promise<{ dataBase64: string; mimeType: string }> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const cx = canvas.getContext("2d");
  if (!cx) throw new Error("Não foi possível preparar a foto.");
  cx.drawImage(bitmap, 0, 0, w, h);
  const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
  return { dataBase64: dataUrl.split(",")[1] ?? "", mimeType: "image/jpeg" };
}

/** Formata os dígitos digitados como SW-XXXX-XXXX-XXXX enquanto a pessoa digita. */
export function formatSwitchCodeInput(value: string): string {
  const digits = value.replace(/[^0-9]/g, "").slice(0, 12);
  if (!digits) return "";
  const parts = [digits.slice(0, 4), digits.slice(4, 8), digits.slice(8, 12)].filter(Boolean);
  return `SW-${parts.join("-")}`;
}

/** Formata os dígitos digitados como XXXX-XXXX-XXXX (3DS) enquanto a pessoa digita. */
export function formatDsCodeInput(value: string): string {
  const digits = value.replace(/[^0-9]/g, "").slice(0, 12);
  const parts = [digits.slice(0, 4), digits.slice(4, 8), digits.slice(8, 12)].filter(Boolean);
  return parts.join("-");
}

export function isValidSwitchCode(value: string): boolean {
  return value.replace(/[^0-9]/g, "").length === 12;
}

export function isValidDsCode(value: string): boolean {
  return value.replace(/[^0-9]/g, "").length === 12;
}

/** Formata os dígitos digitados como XXXX-XXXX-XXXX-XXXX (TCG Pocket) enquanto a pessoa digita. */
export function formatTcgPocketInput(value: string): string {
  const digits = value.replace(/[^0-9]/g, "").slice(0, 16);
  const parts = [digits.slice(0, 4), digits.slice(4, 8), digits.slice(8, 12), digits.slice(12, 16)].filter(Boolean);
  return parts.join("-");
}

export function isValidTcgPocketId(value: string): boolean {
  return value.replace(/[^0-9]/g, "").length === 16;
}

const CLIENT_PROHIBITED = [
  "nazista", "nazismo", "neonazi", "hitler", "heil hitler", "sieg heil",
  "suastica", "swastika", "supremacia branca", "white power", "poder branco",
  "nigger", "nigga", "faggot", "1488", "ku klux",
  "morte aos judeus", "morte aos pretos", "morte aos negros", "morte aos gays",
];

export function hasProhibitedTerm(value: string): boolean {
  const norm = value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/0/g, "o").replace(/1/g, "i").replace(/3/g, "e")
    .replace(/4/g, "a").replace(/5/g, "s").replace(/7/g, "t").replace(/@/g, "a");
  return CLIENT_PROHIBITED.some((t) => norm.includes(t));
}

export const PROHIBITED_USERNAME_MSG =
  "Esse nome foi recusado: palavras de ódio, apologia ao nazismo, racismo e qualquer discriminação são estritamente proibidas no clube. Escolha outro nome.";

export function formatWhen(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  const time = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  if (sameDay) return `hoje às ${time}`;
  return `${d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })} às ${time}`;
}

export function prettyName(slug: string): string {
  return slug
    .split("-")
    .map((p) => (p ? p.charAt(0).toUpperCase() + p.slice(1) : p))
    .join(" ");
}

export const TYPE_PT: Record<string, string> = {
  normal: "Normal",
  fire: "Fogo",
  water: "Água",
  electric: "Elétrico",
  grass: "Planta",
  ice: "Gelo",
  fighting: "Lutador",
  poison: "Veneno",
  ground: "Terra",
  flying: "Voador",
  psychic: "Psíquico",
  bug: "Inseto",
  rock: "Pedra",
  ghost: "Fantasma",
  dragon: "Dragão",
  dark: "Sombrio",
  steel: "Aço",
  fairy: "Fada",
};

export const STAT_PT: Record<string, string> = {
  hp: "HP",
  attack: "Ataque",
  defense: "Defesa",
  "special-attack": "Atq. Esp.",
  "special-defense": "Def. Esp.",
  speed: "Velocidade",
};

export function artworkUrl(id: number): string {
  return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${id}.png`;
}

export function spriteUrl(id: number): string {
  return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${id}.png`;
}
