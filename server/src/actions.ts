// Actions for PK Trainer Club Comunidade: contas compartilhadas, feed da
// Comunidade (posts com foto, curtidas e comentários), chat entre treinadores,
// moderação pelo desenvolvedor, Pokédex via PokéAPI e notícias em português.

import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { and, asc, desc, eq, gt, gte, inArray, lt, or } from "drizzle-orm";
import * as schema from "./schema";

// ---------- helpers ----------

async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function randomToken(bytes = 24): string {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return [...arr].map((b) => b.toString(16).padStart(2, "0")).join("");
}

type Db = ReturnType<Ctx["db"]>;

async function userForToken(db: Db, token: string) {
  const sess = await db
    .select()
    .from(schema.sessions)
    .where(eq(schema.sessions.token, token))
    .limit(1);
  const s = sess[0];
  if (!s) return null;
  const rows = await db.select().from(schema.users).where(eq(schema.users.id, s.userId)).limit(1);
  return rows[0] ?? null;
}

async function requireUser(db: Db, token: string) {
  const u = await userForToken(db, token);
  if (!u) throw new Error("Sessão expirada. Entre de novo na sua conta.");
  return u;
}

async function avatarUrl(ctx: Ctx, avatar: string): Promise<string> {
  if (avatar.startsWith("blob:")) {
    return (await ctx.blobs.getUrl(avatar.slice(5))) ?? "";
  }
  return "";
}

// Troca de nome: no máximo 2 trocas a cada 30 dias (janela móvel).
const NAME_CHANGE_LIMIT = 2;
const NAME_CHANGE_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

async function nameChangeInfo(db: Db, userId: number) {
  const since = new Date(Date.now() - NAME_CHANGE_WINDOW_MS);
  const rows = await db
    .select()
    .from(schema.usernameChanges)
    .where(and(eq(schema.usernameChanges.userId, userId), gte(schema.usernameChanges.createdAt, since)))
    .orderBy(asc(schema.usernameChanges.createdAt));
  const used = rows.length;
  const remaining = Math.max(0, NAME_CHANGE_LIMIT - used);
  let nextAt = "";
  if (remaining === 0 && rows[0]) {
    nextAt = new Date(rows[0].createdAt.getTime() + NAME_CHANGE_WINDOW_MS).toISOString();
  }
  return { used, remaining, nextAt };
}

function normalizeSwitchCode(raw: string | undefined): string | null {
  if (raw === undefined) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const digits = trimmed.replace(/[^0-9]/g, "");
  if (!/^\d{12}$/.test(digits)) {
    throw new Error("Código do Nintendo Switch inválido. Use o formato SW-XXXX-XXXX-XXXX (12 números).");
  }
  return `SW-${digits.slice(0, 4)}-${digits.slice(4, 8)}-${digits.slice(8, 12)}`;
}

function normalizeDsCode(raw: string | undefined): string | null {
  if (raw === undefined) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const digits = trimmed.replace(/[^0-9]/g, "");
  if (!/^\d{12}$/.test(digits)) {
    throw new Error("Código do 3DS inválido. Use o formato XXXX-XXXX-XXXX (12 números).");
  }
  return `${digits.slice(0, 4)}-${digits.slice(4, 8)}-${digits.slice(8, 12)}`;
}

// ID de amigo do Pokémon TCG Pocket: 16 números, exibidos em blocos de 4.
function normalizeTcgPocketId(raw: string | undefined): string | null {
  if (raw === undefined) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const digits = trimmed.replace(/[^0-9]/g, "");
  if (!/^\d{16}$/.test(digits)) {
    throw new Error("ID do Pokémon TCG Pocket inválido. Use o formato XXXX-XXXX-XXXX-XXXX (16 números).");
  }
  return `${digits.slice(0, 4)}-${digits.slice(4, 8)}-${digits.slice(8, 12)}-${digits.slice(12, 16)}`;
}

// IDs de amigo do Pokémon HOME e do Pokémon Champions: código livre que o
// próprio jogo mostra (letras e números); só aparamos e conferimos o tamanho.
function normalizeGameFriendId(raw: string | undefined, label: string): string | null {
  if (raw === undefined) return null;
  const trimmed = raw.trim().replace(/\s+/g, " ");
  if (!trimmed) return null;
  if (trimmed.length > 32) {
    throw new Error(`ID do ${label} inválido. Confira o código no jogo e tente de novo.`);
  }
  assertTextAllowed(trimmed);
  return trimmed;
}

// ---------- Moderação de conteúdo (regras do clube) ----------
// Fotos com nudez/conteúdo ofensivo e palavras de ódio, apologia ao
// nazismo, racismo e outras discriminações são estritamente proibidas.

function normalizeForModeration(raw: string): string {
  return raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/0/g, "o")
    .replace(/1/g, "i")
    .replace(/3/g, "e")
    .replace(/4/g, "a")
    .replace(/5/g, "s")
    .replace(/7/g, "t")
    .replace(/@/g, "a")
    .replace(/\$/g, "s");
}

// Termos/frases proibidos em nomes e textos (forma normalizada, sem acentos).
const PROHIBITED_TERMS: string[] = [
  // Apologia ao nazismo e extremismo
  "nazista", "nazismo", "neonazi", "hitler", "heil hitler", "sieg heil",
  "fuhrer", "suastica", "swastika", "terceiro reich", "1488",
  "kkk", "ku klux", "supremacia branca", "white power", "white supremacy",
  "poder branco", "raca superior", "raça superior",
  // Racismo e injúria racial (PT/EN)
  "nigger", "nigga", "negro fedido", "preto fedido", "macaco imundo",
  "volta pra africa", "chink", "spic", "kike",
  // Ódio e extermínio contra grupos
  "morte aos judeus", "morte aos pretos", "morte aos negros", "morte aos gays",
  "morte as mulheres", "exterminar judeus", "exterminar negros",
  "odio aos judeus", "odio aos negros", "odio aos gays",
  "kill all jews", "kill all blacks", "kill all gays",
  "genocidio branco",
  // Homofobia/transfobia em forma de insulto no nome
  "faggot",
];

function findProhibitedTerm(raw: string): string | null {
  const norm = normalizeForModeration(raw);
  const compact = norm.replace(/[^a-z0-9]+/g, " ");
  const squashed = norm.replace(/[^a-z0-9]+/g, "");
  for (const term of PROHIBITED_TERMS) {
    const t = normalizeForModeration(term);
    if (compact.includes(t) || squashed.includes(t.replace(/[^a-z0-9]+/g, ""))) return term;
  }
  return null;
}

function assertUsernameAllowed(username: string) {
  const hit = findProhibitedTerm(username);
  if (hit) {
    throw new Error(
      "Esse nome de usuário foi recusado: palavras de ódio, apologia ao nazismo, racismo e qualquer discriminação são estritamente proibidas no PK Trainer Club. Escolha outro nome.",
    );
  }
}

function assertTextAllowed(text: string) {
  const hit = findProhibitedTerm(text);
  if (hit) {
    throw new Error(
      "Esse texto foi recusado: palavras de ódio, apologia ao nazismo, racismo e qualquer discriminação são estritamente proibidas no PK Trainer Club.",
    );
  }
}

const photoVerdict = z.object({
  allowed: z.boolean(),
  category: z.enum(["ok", "nudez", "sexual", "ofensivo", "simbolo_de_odio", "violencia", "outro"]),
  reason: z.string(),
});

async function moderateProfilePhoto(
  ctx: Ctx,
  base64: string | undefined,
  mime: string | undefined,
) {
  if (!base64 || !mime) return;
  if (mime !== "image/jpeg" && mime !== "image/png" && mime !== "image/webp") return;
  const mimeForVision = mime === "image/webp" ? "image/png" : mime;
  try {
    const verdict = await ctx.inference.complete(
      "Você é o moderador de fotos de perfil de um clube de Pokémon frequentado por crianças, adolescentes e famílias. Analise a imagem anexada. Ela deve ser RECUSADA (allowed=false) se contiver qualquer um destes: nudez total ou parcial, conteúdo sexual ou erótico, roupa íntima em pose sexualizada, gestos ou objetos ofensivos, símbolos de ódio ou extremistas (suástica, símbolos nazistas, KKK e similares), apologia ao nazismo, violência gráfica ou gore, assédio, drogas ou qualquer conteúdo impróprio para um ambiente familiar. Fotos normais de pessoas vestidas, personagens, Pokémon, animais, paisagens e desenhos familiares devem ser APROVADAS (allowed=true, category=ok). Na dúvida entre um desenho/fantasia familiar e conteúdo sexualizado, aprove apenas se não houver nudez nem sexualização. Explique o motivo em português, de forma curta, no campo reason.",
      {
        schema: photoVerdict,
        images: [{ dataBase64: base64, mimeType: mimeForVision as "image/jpeg" | "image/png" }],
        timeout_secs: 60,
      },
    );
    if (!verdict.allowed) {
      const label =
        verdict.category === "nudez" || verdict.category === "sexual"
          ? "nudez ou conteúdo sexual"
          : verdict.category === "simbolo_de_odio"
            ? "símbolo de ódio ou extremismo"
            : verdict.category === "violencia"
              ? "violência"
              : "conteúdo ofensivo ou impróprio";
      throw new Error(
        `Essa foto foi recusada: ela contém ${label}, e isso é totalmente proibido no PK Trainer Club. ${verdict.reason} Escolha outra foto. Se você viu uma foto assim no perfil de alguém, denuncie pelo botão Denunciar.`,
      );
    }
  } catch (e) {
    // Bloqueio por moderação é uma decisão, não uma falha: propaga.
    if (e instanceof Error && e.message.startsWith("Essa foto foi recusada")) throw e;
    // Se a análise estiver indisponível, não trava o cadastro de todo mundo.
  }
}

// ---------- Presença (online) e vitrine do treinador ----------
// Online = apareceu no app nos últimos 5 minutos (o cliente manda um
// "estou aqui" a cada minuto enquanto está com o app aberto).
const ONLINE_WINDOW_MS = 5 * 60 * 1000;

const completedGameEntry = z.object({ slug: z.string(), name: z.string() });
const pkvaultSaveEntry = z.object({
  game: z.string(),
  hours: z.number(),
  pokemon: z.array(z.string()),
});

type CompletedGame = z.infer<typeof completedGameEntry>;
type PkvaultSave = z.infer<typeof pkvaultSaveEntry>;

function parseJsonList<T>(raw: string, item: z.ZodType<T>): T[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: T[] = [];
    for (const it of parsed) {
      const r = item.safeParse(it);
      if (r.success) out.push(r.data);
    }
    return out;
  } catch {
    return [];
  }
}

async function showcaseFor(db: Db, userId: number) {
  const rows = await db
    .select()
    .from(schema.userProfiles)
    .where(eq(schema.userProfiles.userId, userId))
    .limit(1);
  const row = rows[0];
  if (!row) {
    return {
      currentlyPlaying: "",
      completedGames: [] as CompletedGame[],
      pkvaultSaves: [] as PkvaultSave[],
      favoritePokemonId: null as number | null,
      favoritePokemonName: "",
      favoriteType: "",
    };
  }
  return {
    currentlyPlaying: row.currentlyPlaying,
    completedGames: parseJsonList(row.completedGames, completedGameEntry),
    pkvaultSaves: parseJsonList(row.pkvaultSaves, pkvaultSaveEntry),
    favoritePokemonId: row.favoritePokemonId,
    favoritePokemonName: row.favoritePokemonName,
    favoriteType: row.favoriteType ?? "",
  };
}

// ---------- Bônus de fidelidade (elos por tempo de conta) ----------
// Ao criar a conta a pessoa é Treinador; com 6 meses vira Líder de
// Ginásio, com 12 meses Campeão da Liga e com 18 meses Mestre — do seu
// tipo preferido, quando ele foi escolhido no perfil. Cada elo rende uma
// ribbon, exibida junto ao título abaixo do nome no perfil.

const TYPE_PT_SERVER: Record<string, string> = {
  normal: "Normal", fire: "Fogo", water: "Água", electric: "Elétrico",
  grass: "Planta", ice: "Gelo", fighting: "Lutador", poison: "Veneno",
  ground: "Terra", flying: "Voador", psychic: "Psíquico", bug: "Inseto",
  rock: "Pedra", ghost: "Fantasma", dragon: "Dragão", dark: "Sombrio",
  steel: "Aço", fairy: "Fada",
};

const LOYALTY_RANKS = [
  { id: "treinador", monthsRequired: 0, baseTitle: "Treinador", ribbonName: "Ribbon de Treinador", ribbonIcon: "🎗️" },
  { id: "lider", monthsRequired: 6, baseTitle: "Líder de Ginásio", ribbonName: "Ribbon de Líder de Ginásio", ribbonIcon: "🏅" },
  { id: "campeao", monthsRequired: 12, baseTitle: "Campeão da Liga", ribbonName: "Ribbon de Campeão da Liga", ribbonIcon: "🏆" },
  { id: "mestre", monthsRequired: 18, baseTitle: "Mestre", ribbonName: "Ribbon de Mestre", ribbonIcon: "👑" },
] as const;

type LoyaltyRankId = (typeof LOYALTY_RANKS)[number]["id"];

function addMonths(date: Date, months: number): Date {
  const d = new Date(date.getTime());
  const day = d.getDate();
  d.setMonth(d.getMonth() + months);
  // Se o mês de destino não tem o dia original (ex.: 31 -> fev), o
  // setMonth transborda pro mês seguinte; volta pro último dia do mês.
  if (d.getDate() !== day) d.setDate(0);
  return d;
}

/** Meses completos de conta: quantos aniversários mensais já passaram. */
function fullMonthsSince(start: Date, now: Date): number {
  if (now.getTime() <= start.getTime()) return 0;
  let months =
    (now.getFullYear() - start.getFullYear()) * 12 + (now.getMonth() - start.getMonth());
  if (months < 0) months = 0;
  // Se o aniversário deste mês ainda não chegou, o mês não completou.
  if (addMonths(start, months).getTime() > now.getTime()) months -= 1;
  return Math.max(0, months);
}

function loyaltyTitleFor(rankId: LoyaltyRankId, baseTitle: string, favoriteType: string): string {
  if (rankId !== "mestre") return baseTitle;
  const typePt = TYPE_PT_SERVER[favoriteType];
  return typePt ? `Mestre do tipo ${typePt}` : "Mestre Pokémon";
}

const loyaltyRibbon = z.object({
  rankId: z.string(),
  name: z.string(),
  icon: z.string(),
  title: z.string(),
  monthsRequired: z.number(),
  earnedAt: z.string(),
});

function computeLoyalty(createdAt: Date, favoriteType: string) {
  const now = new Date();
  const months = fullMonthsSince(createdAt, now);
  let current: (typeof LOYALTY_RANKS)[number] = LOYALTY_RANKS[0];
  for (const rank of LOYALTY_RANKS) {
    if (months >= rank.monthsRequired) current = rank;
  }
  const ribbons = LOYALTY_RANKS.filter((r) => months >= r.monthsRequired).map((r) => ({
    rankId: r.id as string,
    name: r.ribbonName,
    icon: r.ribbonIcon,
    title: loyaltyTitleFor(r.id, r.baseTitle, favoriteType),
    monthsRequired: r.monthsRequired,
    earnedAt: addMonths(createdAt, r.monthsRequired).toISOString(),
  }));
  const nextRank = LOYALTY_RANKS.find((r) => months < r.monthsRequired) ?? null;
  return {
    loyaltyRankId: current.id as LoyaltyRankId,
    loyaltyTitle: loyaltyTitleFor(current.id, current.baseTitle, favoriteType),
    loyaltyMonths: months,
    loyaltyRibbons: ribbons,
    loyaltyNext: nextRank
      ? {
          rankId: nextRank.id as string,
          title: loyaltyTitleFor(nextRank.id, nextRank.baseTitle, favoriteType),
          monthsRequired: nextRank.monthsRequired,
          monthsRemaining: nextRank.monthsRequired - months,
        }
      : null,
  };
}

const publicUser = z.object({
  id: z.number(),
  username: z.string(),
  avatar: z.string(),
  avatarUrl: z.string(),
  role: z.string(),
  createdAt: z.string(),
  nameChangesUsed: z.number(),
  nameChangesRemaining: z.number(),
  nameChangeNextAt: z.string(),
  switchCode: z.string(),
  dsCode: z.string(),
  homeId: z.string(),
  championsId: z.string(),
  tcgPocketId: z.string(),
  lastSeenAt: z.string(),
  isOnline: z.boolean(),
  presenceHidden: z.boolean(),
  presence: z.enum(["online", "oculto", "offline"]),
  currentlyPlaying: z.string(),
  completedGames: z.array(completedGameEntry),
  pkvaultSaves: z.array(pkvaultSaveEntry),
  favoritePokemonId: z.number().nullable(),
  favoritePokemonName: z.string(),
  favoriteType: z.string(),
  loyaltyRankId: z.enum(["treinador", "lider", "campeao", "mestre"]),
  loyaltyTitle: z.string(),
  // Ribbon especial de Desenvolvedor: acompanha o cargo de dev. O Neo
  // (criador do clube) e o Faryt têm o cargo e exibem a ribbon verde e
  // dourada junto às ribbons de fidelidade no perfil.
  devRibbon: z.boolean(),
  loyaltyMonths: z.number(),
  loyaltyRibbons: z.array(loyaltyRibbon),
  loyaltyNext: z
    .object({
      rankId: z.string(),
      title: z.string(),
      monthsRequired: z.number(),
      monthsRemaining: z.number(),
    })
    .nullable(),
});

async function toPublicUser(ctx: Ctx, db: Db, u: typeof schema.users.$inferSelect) {
  const info = await nameChangeInfo(db, u.id);
  const showcase = await showcaseFor(db, u.id);
  const lastSeen = u.lastSeenAt ? u.lastSeenAt.getTime() : 0;
  const recent = lastSeen > 0 && Date.now() - lastSeen <= ONLINE_WINDOW_MS;
  const presence: "online" | "oculto" | "offline" = recent
    ? u.presenceHidden === 1
      ? "oculto"
      : "online"
    : "offline";
  return {
    id: u.id,
    username: u.username,
    avatar: u.avatar,
    avatarUrl: await avatarUrl(ctx, u.avatar),
    role: u.role,
    createdAt: u.createdAt.toISOString(),
    nameChangesUsed: info.used,
    nameChangesRemaining: info.remaining,
    nameChangeNextAt: info.nextAt,
    switchCode: u.switchCode ?? "",
    dsCode: u.dsCode ?? "",
    homeId: u.homeId ?? "",
    championsId: u.championsId ?? "",
    tcgPocketId: u.tcgPocketId ?? "",
    lastSeenAt: u.lastSeenAt ? u.lastSeenAt.toISOString() : "",
    isOnline: recent,
    presenceHidden: u.presenceHidden === 1,
    // Status público (o que as bolinhas mostram): quem escolheu não mostrar
    // o online aparece como "oculto" (bolinha amarela), mesmo estando no app.
    presence,
    ...showcase,
    ...computeLoyalty(u.createdAt, showcase.favoriteType),
    devRibbon: hasDevRibbon(u),
  };
}

// A ribbon especial de Desenvolvedor acompanha o cargo de dev: quem tem
// role "dev" exibe a ribbon. O Neo já nasce dev no cadastro; o Faryt
// recebe o cargo pela action grantDeveloperRibbon.
const DEV_RIBBON_USERNAMES = ["neo", "faryt"];

function hasDevRibbon(u: { role: string; username: string }): boolean {
  return u.role === "dev" || DEV_RIBBON_USERNAMES.includes(u.username.toLowerCase());
}

// ---------- Seguir / perfis ----------

const trainerEntry = publicUser.extend({
  isFollowing: z.boolean(),
  isFollower: z.boolean(),
  followerCount: z.number(),
  followingCount: z.number(),
});

type UserRow = typeof schema.users.$inferSelect;

async function followInfo(db: Db, meId: number, otherId: number) {
  const followers = await db
    .select()
    .from(schema.follows)
    .where(eq(schema.follows.followingId, otherId));
  const following = await db
    .select()
    .from(schema.follows)
    .where(eq(schema.follows.followerId, otherId));
  return {
    followerCount: followers.length,
    followingCount: following.length,
    isFollowing: followers.some((f) => f.followerId === meId),
    isFollower: following.some((f) => f.followingId === meId),
  };
}

async function toTrainer(ctx: Ctx, db: Db, u: UserRow, meId: number) {
  const base = await toPublicUser(ctx, db, u);
  const info = await followInfo(db, meId, u.id);
  return { ...base, ...info };
}

async function canChat(db: Db, me: UserRow, other: UserRow): Promise<boolean> {
  if (me.role === "dev" || other.role === "dev") return true;
  const rel = await db
    .select()
    .from(schema.follows)
    .where(
      or(
        and(eq(schema.follows.followerId, me.id), eq(schema.follows.followingId, other.id)),
        and(eq(schema.follows.followerId, other.id), eq(schema.follows.followingId, me.id)),
      ),
    )
    .limit(1);
  if (rel[0]) return true;
  const existing = await db
    .select()
    .from(schema.dmMessages)
    .where(
      or(
        and(eq(schema.dmMessages.senderId, me.id), eq(schema.dmMessages.recipientId, other.id)),
        and(eq(schema.dmMessages.senderId, other.id), eq(schema.dmMessages.recipientId, me.id)),
      ),
    )
    .limit(1);
  return !!existing[0];
}

// ---------- Postagens (formatação compartilhada) ----------

const postEntry = z.object({
  id: z.number(),
  text: z.string(),
  imageUrl: z.string(),
  createdAt: z.string(),
  author: publicUser,
  likeCount: z.number(),
  likedByMe: z.boolean(),
  commentCount: z.number(),
});

type PostRow = typeof schema.posts.$inferSelect;

async function formatPosts(ctx: Ctx, db: Db, meId: number, rows: PostRow[]) {
  const authorIds = [...new Set(rows.map((r) => r.userId))];
  const authors = authorIds.length
    ? await db.select().from(schema.users).where(inArray(schema.users.id, authorIds))
    : [];
  const authorMap = new Map(authors.map((a) => [a.id, a]));
  const postIds = rows.map((r) => r.id);
  const likeRows = postIds.length
    ? await db.select().from(schema.likes).where(inArray(schema.likes.postId, postIds))
    : [];
  const commentRows = postIds.length
    ? await db.select().from(schema.comments).where(inArray(schema.comments.postId, postIds))
    : [];
  const posts = [];
  for (const r of rows) {
    const author = authorMap.get(r.userId);
    if (!author) continue;
    posts.push({
      id: r.id,
      text: r.text,
      imageUrl: r.imageBlobKey ? ((await ctx.blobs.getUrl(r.imageBlobKey)) ?? "") : "",
      createdAt: r.createdAt.toISOString(),
      author: await toPublicUser(ctx, db, author),
      likeCount: likeRows.filter((l) => l.postId === r.id).length,
      likedByMe: likeRows.some((l) => l.postId === r.id && l.userId === meId),
      commentCount: commentRows.filter((c) => c.postId === r.id).length,
    });
  }
  return posts;
}

const photoFields = {
  photoBase64: z.string().max(4_000_000).optional(),
  photoMime: z.string().max(60).optional(),
};

async function storePhoto(ctx: Ctx, base64: string | undefined, mime: string | undefined, prefix: string) {
  if (!base64) return null;
  if (mime !== "image/jpeg" && mime !== "image/png" && mime !== "image/webp") {
    throw new Error("Formato de foto não suportado. Use JPG, PNG ou WebP.");
  }
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  if (bytes.length > 2_500_000) throw new Error("Foto muito grande (máx. 2,5 MB).");
  const key = `${prefix}/${randomToken(12)}`;
  await ctx.blobs.put(key, bytes, { contentType: mime });
  return key;
}

// ---------- PokéAPI cache ----------

type DexEntry = { id: number; name: string };
let dexCache: { at: number; entries: DexEntry[] } | null = null;

async function loadDexList(): Promise<DexEntry[]> {
  if (dexCache && Date.now() - dexCache.at < 1000 * 60 * 60 * 6) return dexCache.entries;
  const res = await fetch("https://pokeapi.co/api/v2/pokemon?limit=2000");
  if (!res.ok) throw new Error("A PokéAPI não respondeu agora. Tente de novo em instantes.");
  const data = (await res.json()) as { results: { name: string; url: string }[] };
  const entries = data.results.map((r) => {
    const m = /pokemon\/(\d+)\//.exec(r.url);
    return { id: m ? Number(m[1]) : 0, name: r.name };
  });
  dexCache = { at: Date.now(), entries };
  return entries;
}

// ---------- Detalhe completo do Pokémon (PokéAPI) ----------

const ALL_TYPES = [
  "normal", "fire", "water", "electric", "grass", "ice", "fighting", "poison",
  "ground", "flying", "psychic", "bug", "rock", "ghost", "dragon", "dark", "steel", "fairy",
];

const pokemonDetailResponse = z.object({
  id: z.number(),
  name: z.string(),
  types: z.array(z.string()),
  stats: z.array(z.object({ name: z.string(), value: z.number() })),
  abilities: z.array(z.object({ name: z.string(), hidden: z.boolean(), effect: z.string() })),
  heightM: z.number(),
  weightKg: z.number(),
  baseExperience: z.number(),
  flavor: z.string(),
  genus: z.string(),
  locations: z.array(z.string()),
  generation: z.string(),
  captureRate: z.number().nullable(),
  baseHappiness: z.number().nullable(),
  growthRate: z.string(),
  eggGroups: z.array(z.string()),
  genderRate: z.number(),
  hatchCounter: z.number(),
  isLegendary: z.boolean(),
  isMythical: z.boolean(),
  isBaby: z.boolean(),
  habitat: z.string(),
  color: z.string(),
  heldItems: z.array(z.string()),
  effectiveness: z.array(z.object({ type: z.string(), multiplier: z.number() })),
  evolution: z.array(
    z.object({
      id: z.number(),
      name: z.string(),
      depth: z.number(),
      minLevel: z.number().nullable(),
      trigger: z.string(),
      item: z.string(),
      heldItem: z.string(),
      minHappiness: z.number().nullable(),
      timeOfDay: z.string(),
      knownMove: z.string(),
    }),
  ),
  moves: z.array(z.object({ name: z.string(), method: z.string(), level: z.number() })),
  varieties: z.array(z.object({ id: z.number(), name: z.string(), isDefault: z.boolean() })),
});

type PokemonDetailData = z.infer<typeof pokemonDetailResponse>;
const pokemonCache = new Map<number, { at: number; data: PokemonDetailData }>();

type EvoDetailRaw = {
  min_level: number | null;
  trigger: { name: string } | null;
  item: { name: string } | null;
  held_item: { name: string } | null;
  min_happiness: number | null;
  time_of_day: string;
  known_move: { name: string } | null;
};
type EvoNodeRaw = {
  species: { name: string; url: string };
  evolution_details: EvoDetailRaw[];
  evolves_to: EvoNodeRaw[];
};

function flattenEvolution(
  node: EvoNodeRaw,
  depth: number,
  out: PokemonDetailData["evolution"],
) {
  const m = /pokemon-species\/(\d+)\//.exec(node.species.url);
  const det = node.evolution_details[0];
  out.push({
    id: m ? Number(m[1]) : 0,
    name: node.species.name,
    depth,
    minLevel: det?.min_level ?? null,
    trigger: det?.trigger?.name ?? "",
    item: det?.item?.name ?? "",
    heldItem: det?.held_item?.name ?? "",
    minHappiness: det?.min_happiness ?? null,
    timeOfDay: det?.time_of_day ?? "",
    knownMove: det?.known_move?.name ?? "",
  });
  for (const next of node.evolves_to) flattenEvolution(next, depth + 1, out);
}

// ---------- Notícias (mesmos feeds do site lançado) ----------

// Só entram notícias de Pokémon e derivados (jogos, anime, TCG, Champions,
// Pokopia, Legends, GO, Unite...) e do cenário de fangames e rom hacks de
// Pokémon. O feed geral de "Nintendo" saiu: ele trazia qualquer assunto da
// Nintendo. Os portais gerais continuam na lista, mas TODOS os itens — de
// qualquer feed — passam pelo filtro isNewsOnTopic antes de aparecer.
const NEWS_FEEDS: { u: string; s: string }[] = [
  { u: "https://news.google.com/rss/search?q=Pok%C3%A9mon&hl=pt-BR&gl=BR&ceid=BR:pt-419", s: "Google Notícias" },
  { u: "https://news.google.com/rss/search?q=%22Pok%C3%A9mon+Champions%22+OR+%22Pok%C3%A9mon+Pokopia%22+OR+%22Legends+Z-A%22+OR+%22Pok%C3%A9mon+TCG%22+OR+%22Ventos+e+Ondas%22+OR+%22Wind+and+Waves%22+OR+VGC&hl=pt-BR&gl=BR&ceid=BR:pt-419", s: "Google Notícias" },
  { u: "https://news.google.com/rss/search?q=%22Pok%C3%A9mon+GO%22+OR+%22Pok%C3%A9mon+Unite%22+OR+%22Pok%C3%A9mon+Sleep%22+OR+%22Pok%C3%A9mon+Home%22+OR+Pikachu&hl=pt-BR&gl=BR&ceid=BR:pt-419", s: "Google Notícias" },
  { u: "https://news.google.com/rss/search?q=Pok%C3%A9mon+fangame+OR+Pok%C3%A9mon+%22rom+hack%22+OR+Pok%C3%A9mon+romhack+OR+%22hack+rom%22+Pok%C3%A9mon&hl=pt-BR&gl=BR&ceid=BR:pt-419", s: "Google Notícias · Fangames" },
  { u: "https://www.nintendoblast.com.br/feeds/posts/default?alt=rss&max-results=25", s: "Nintendo Blast" },
  { u: "https://www.gameblast.com.br/feeds/posts/default?alt=rss&max-results=25", s: "GameBlast" },
  { u: "https://br.ign.com/feed.xml", s: "IGN Brasil" },
  { u: "https://canaltech.com.br/rss/", s: "Canaltech" },
  { u: "https://rss.tecmundo.com.br/feed", s: "TecMundo / Voxel" },
  { u: "https://adrenaline.com.br/feed", s: "Adrenaline" },
  { u: "https://www.eurogamer.pt/feed", s: "Eurogamer Portugal" },
];

function normalizeNewsText(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

// Termos que, no TÍTULO (ou nas categorias do post), marcam a notícia como
// sendo de Pokémon/derivados ou de fangame/rom hack. Termos ambíguos como
// "champions" sozinho NÃO entram (pegaría futebol); só em frases completas.
const NEWS_TITLE_TERMS = [
  "pokemon", "pikachu", "pokopia", "pokeopia", "pokedex", "pokeball", "poke ball",
  "legends z-a", "legends: z-a", "ventos e ondas", "wind and waves", "wind & waves",
  "detective pikachu", "mystery dungeon", "pokemon company", "game freak",
];

// Fangame/rom hack entra, mas só o de Pokémon (o foco da aba é Pokémon):
// matéria de fangame sem nenhum sinal de Pokémon no título nem nas
// categorias fica de fora; as buscas dedicadas de fangame já são scoped
// em Pokémon, então os títulos delas trazem "Pokémon" e passam acima.

// Nas categorias só valem termos inequívocos, e só quando o post tem poucas
// categorias (tags de verdade). A Eurogamer, por exemplo, despeja a taxonomia
// inteira do site — mais de 100 categorias, incluindo "Game Freak" e "The
// Pokémon Company" — em TODA matéria, e era assim que apanhados gerais
// vazavam pra aba mesmo sem serem de Pokémon.
const NEWS_CATEGORY_TERMS = ["pokemon", "pikachu", "pokopia", "pokeopia"];

function isNewsOnTopic(title: string, categories: string[]): boolean {
  const titleNorm = normalizeNewsText(title);
  if (NEWS_TITLE_TERMS.some((term) => titleNorm.includes(term))) return true;
  // Categorias (só posts com poucas tags) e o caso fangame: matéria de
  // fangame/rom hack entra quando as categorias confirmam que é de Pokémon.
  if (categories.length > 0 && categories.length <= 12) {
    const catNorm = normalizeNewsText(categories.join(" "));
    const catHasPokemon = NEWS_CATEGORY_TERMS.some((term) => catNorm.includes(term));
    if (catHasPokemon) return true;
  }
  // A descrição NÃO entra no filtro: um apanhado geral ("o que jogar no fim
  // de semana") que só cita Pokémon de passagem no texto não é notícia de
  // Pokémon e ficava vazando pra aba.
  return false;
}

function xmlAllText(block: string, tag: string): string[] {
  const out: string[] = [];
  const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "g");
  let m: RegExpExecArray | null;
  while ((m = re.exec(block)) !== null) {
    const raw = m[1] ?? "";
    out.push(
      raw
        .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
        .replace(/<[^>]+>/g, "")
        .trim(),
    );
  }
  return out;
}

type NewsItem = { title: string; url: string; source: string; date: string };
let newsCache: { at: number; items: NewsItem[] } | null = null;

function xmlText(block: string, tag: string): string {
  const m = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`).exec(block);
  if (!m || m[1] == null) return "";
  return m[1]
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number(dec)))
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/<[^>]+>/g, "")
    .trim();
}

async function loadNews(): Promise<NewsItem[]> {
  if (newsCache && Date.now() - newsCache.at < 1000 * 60 * 15) return newsCache.items;
  const results = await Promise.allSettled(
    NEWS_FEEDS.map(async (feed) => {
      const res = await fetch(feed.u, { signal: AbortSignal.timeout(12000) });
      if (!res.ok) return [] as NewsItem[];
      const xml = await res.text();
      const items: NewsItem[] = [];
      const blocks = xml.split(/<item[\s>]/).slice(1, 81);
      for (const b of blocks) {
        let title = xmlText(b, "title");
        let source = xmlText(b, "source") || feed.s;
        const link = xmlText(b, "link");
        const dateRaw = xmlText(b, "pubDate");
        const categories = xmlAllText(b, "category");
        if (title && !isNewsOnTopic(title, categories)) continue;
        const m = / - ([^-]{2,40})$/.exec(title);
        if (m) {
          if (source === "Google Notícias") source = (m[1] ?? "").trim();
          title = title.slice(0, m.index).trim();
        }
        if (title && link) {
          // Uma data malformada num item não pode derrubar o feed inteiro:
          // sem data válida, o item entra sem data.
          let date = "";
          if (dateRaw) {
            const parsed = new Date(dateRaw);
            if (!Number.isNaN(parsed.getTime())) date = parsed.toISOString();
          }
          items.push({ title, url: link, source, date });
        }
      }
      return items;
    }),
  );
  const all: NewsItem[] = [];
  const seenUrls = new Set<string>();
  const seenTitles = new Set<string>();
  for (const r of results) {
    if (r.status !== "fulfilled") continue;
    for (const it of r.value) {
      const titleKey = it.title.toLowerCase().replace(/\s+/g, " ").trim();
      if (seenUrls.has(it.url) || seenTitles.has(titleKey)) continue;
      seenUrls.add(it.url);
      seenTitles.add(titleKey);
      all.push(it);
    }
  }
  all.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  // Lista longa de propósito: a aba de notícias é pra rolar e ler sem pressa,
  // quase infinita — a tela vai revelando as matérias aos poucos.
  const items = all.slice(0, 300);
  if (items.length) newsCache = { at: Date.now(), items };
  return items;
}

// ---------- Quadro de trocas (sem chat) ----------
// Oferta de troca: o autor anuncia o Pokémon que QUER e o que TEM pra
// oferecer. Não há conversa dentro do app: quem se interessar adiciona o
// autor pelos códigos/IDs de amigo do perfil dele e combina a troca no
// próprio jogo (HOME, Switch, Champions, 3DS, TCG Pocket...).

const TRADE_PLATFORMS = ["home", "switch", "champions", "3ds", "tcg_pocket", "qualquer"] as const;

const tradeOfferEntry = z.object({
  id: z.number(),
  wantPokemonId: z.number(),
  wantPokemonName: z.string(),
  havePokemonId: z.number(),
  havePokemonName: z.string(),
  platform: z.enum(TRADE_PLATFORMS),
  note: z.string(),
  status: z.enum(["aberta", "concluida", "cancelada"]),
  createdAt: z.string(),
  author: publicUser,
  isMine: z.boolean(),
});

type TradeOfferRow = typeof schema.tradeOffers.$inferSelect;

async function formatTradeOffers(ctx: Ctx, db: Db, meId: number, rows: TradeOfferRow[]) {
  const authorIds = [...new Set(rows.map((r) => r.userId))];
  const authors = authorIds.length
    ? await db.select().from(schema.users).where(inArray(schema.users.id, authorIds))
    : [];
  const authorMap = new Map(authors.map((a) => [a.id, a]));
  const offers = [];
  for (const r of rows) {
    const author = authorMap.get(r.userId);
    if (!author) continue;
    offers.push({
      id: r.id,
      wantPokemonId: r.wantPokemonId,
      wantPokemonName: r.wantPokemonName,
      havePokemonId: r.havePokemonId,
      havePokemonName: r.havePokemonName,
      platform: r.platform,
      note: r.note,
      status: r.status,
      createdAt: r.createdAt.toISOString(),
      author: await toPublicUser(ctx, db, author),
      isMine: r.userId === meId,
    });
  }
  return offers;
}

function normalizeTradeSearch(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, "-");
}

// ---------- Catálogo do Pokémon TCG Pocket (TCGdex) ----------
// Dados e FOTOS OFICIAIS das cartas vêm da TCGdex (api.tcgdex.net), a base
// pública do TCG Pocket: cada coleção (A1, A1a, A2, ..., PROMO-A) com suas
// cartas, raridade, ataques e a imagem oficial da carta em
// assets.tcgdex.net (<image>/low.webp na grade, <image>/high.webp no
// detalhe). O servidor faz proxy com cache de 6h, igual à PokéAPI, pra
// aba de cartas abrir leve: uma coleção por vez, imagem só sob demanda.

const TCGDEX_API = "https://api.tcgdex.net/v2/en";
const TCGDEX_API_PT = "https://api.tcgdex.net/v2/pt";
const TCG_CACHE_MS = 1000 * 60 * 60 * 6;

type TcgRawCardBrief = { id: string; localId: string; name: string; image?: string };
type TcgRawSet = {
  id: string;
  name: string;
  logo?: string;
  releaseDate?: string;
  cardCount: { official: number; total: number };
  cards?: TcgRawCardBrief[];
  boosters?: { id: string; name: string }[];
};
type TcgRawCard = {
  id: string;
  localId: string;
  name: string;
  image?: string;
  category: string;
  rarity?: string;
  illustrator?: string;
  description?: string;
  effect?: string;
  trainerType?: string;
  hp?: number;
  types?: string[];
  stage?: string;
  retreat?: number;
  dexId?: number[];
  weaknesses?: { type: string; value?: string }[];
  attacks?: { name: string; cost?: string[]; damage?: string | number; effect?: string }[];
  abilities?: { name: string; effect?: string; type?: string }[];
  set: { id: string; name: string };
};

async function fetchTcgJson<T>(url: string): Promise<T> {
  // Uma tentativa extra: a TCGdex às vezes recusa uma rajada de pedidos.
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as T;
    } catch {
      if (attempt === 1) break;
      await new Promise((r) => setTimeout(r, 600));
    }
  }
  throw new Error("A base de cartas (TCGdex) não respondeu agora. Tente de novo em instantes.");
}

// Raridades do TCG Pocket: a TCGdex devolve o nome em inglês; aqui vira a
// chave canônica usada no quadro de trocas de cartas e na interface.
const TCG_RARITY_BY_NAME: Record<string, string> = {
  "One Diamond": "diamond1",
  "Two Diamond": "diamond2",
  "Three Diamond": "diamond3",
  "Four Diamond": "diamond4",
  "One Star": "star1",
  "Two Star": "star2",
  "Three Star": "star3",
  Crown: "crown",
  "One Shiny": "shiny1",
  "Two Shiny": "shiny2",
  None: "none",
};

// Regras de troca do PRÓPRIO jogo (Pokémon TCG Pocket): só dá pra trocar
// carta da MESMA raridade, e nem toda raridade entra em troca — cartas
// promocionais, as imersivas de 3 estrelas e as Coroa NUNCA são trocáveis.
// Trocáveis: 1–4 diamantes, 1 e 2 estrelas, 1 e 2 shiny (as duas últimas
// entraram na atualização de Mega Rising, out/2025). Custo em Pó Brilhante
// (Shinedust) por troca, cobrado dos dois lados: 3◆ 1.200 · 4◆ 5.000 ·
// 1★ 4.000 · 2★ 25.000 · 1 shiny 10.000 · 2 shiny 30.000 · 1◆/2◆ grátis.
const TCG_TRADABLE_RARITIES = new Set(["diamond1", "diamond2", "diamond3", "diamond4", "star1", "star2", "shiny1", "shiny2"]);
const TCG_SHINEDUST: Record<string, number> = {
  diamond1: 0, diamond2: 0, diamond3: 1200, diamond4: 5000,
  star1: 4000, star2: 25000, shiny1: 10000, shiny2: 30000,
};

function tcgRarityKey(raw: TcgRawCard): string {
  if (raw.set.id === "P-A") return "none";
  return TCG_RARITY_BY_NAME[raw.rarity ?? ""] ?? "none";
}

function tcgCardImage(cardId: string, setId: string): string {
  const localId = cardId.startsWith(`${setId}-`) ? cardId.slice(setId.length + 1) : cardId;
  return `https://assets.tcgdex.net/en/tcgp/${setId}/${localId}`;
}

// ---------- Pokémon GO Hub (pocket.pokemongohub.net) + Serebii ----------
// O usuário pediu as coleções do Pokémon GO Hub: o catálogo dele tem 27
// coleções e 4.567 cartas (até Dual Fusion, C1), enquanto a TCGdex parou
// em 15 coleções (2.480 cartas, até Paldean Wonders, B2a). O próprio GO
// Hub declara na página de metodologia que importa os dados de cartas do
// Serebii — então as 12 coleções que faltam na TCGdex são lidas da mesma
// fonte que o GO Hub usa (páginas de coleção do Serebii, que trazem foto
// oficial, número e o ícone de raridade de CADA carta, incluindo as
// especiais: Coroa dourada, imersivas de 3 estrelas e shiny). A ordem das
// coleções abaixo é a ordem da lista do GO Hub (da mais nova pra mais
// antiga).
const TCG_SET_ORDER = [
  "SP1", "C1", "Promo-C", "B4b", "B4a", "B4", "B3b", "B3a", "B3", "B2b",
  "B2a", "B2", "B1a", "B1", "Promo-B", "A4b", "A4a", "A4", "A3b", "A3a",
  "A3", "A2b", "A2a", "A2", "A1a", "A1", "P-A",
];

const SEREBII_SLUG: Record<string, string> = {
  A1: "geneticapex", A1a: "mythicalisland", A2: "space-timesmackdown",
  A2a: "triumphantlight", A2b: "shiningrevelry", A3: "celestialguardians",
  A3a: "extradimensionalcrisis", A3b: "eeveegrove", A4: "wisdomofseaandsky",
  A4a: "secludedsprings", A4b: "deluxepackex", B1: "megarising",
  B1a: "crimsonblaze", B2: "fantasticalparade", B2a: "paldeanwonders",
  B2b: "megashine", B3: "pulsingaura", B3a: "paradoxdrive",
  B3b: "everydaywonders", B4: "ruleroftheskies", B4a: "teamrocket'sambition",
  B4b: "deluxepackmega", C1: "dualfusion", SP1: "firstpartners",
  "P-A": "promo-a", "Promo-B": "promo-b", "Promo-C": "promo-c",
};

// Coleções que estão no GO Hub mas ainda NÃO estão na TCGdex (conferido
// em 2026-12-06: a TCGdex devolve 404 pra cada uma). Nome oficial (o do
// GO Hub), lançamento e contagens conferidos um a um na página da
// coleção no Serebii na mesma data; o total é confirmado pela leitura
// das cartas quando a coleção é aberta.
const GOHUB_ONLY_SETS: Record<string, { name: string; releaseDate: string; official: number; total: number }> = {
  A4b: { name: "Deluxe Pack: ex", releaseDate: "2025-09-30", official: 353, total: 379 },
  "Promo-B": { name: "PROMO-B", releaseDate: "2025-10-30", official: 0, total: 103 },
  B2b: { name: "Mega Shine", releaseDate: "2026-03-26", official: 69, total: 117 },
  B3: { name: "Pulsing Aura", releaseDate: "2026-04-28", official: 155, total: 234 },
  B3a: { name: "Paradox Drive", releaseDate: "2026-05-28", official: 74, total: 109 },
  B3b: { name: "Everyday Wonders", releaseDate: "2026-06-30", official: 0, total: 106 },
  B4: { name: "Ruler of the Skies", releaseDate: "2026-07-30", official: 155, total: 233 },
  B4a: { name: "Team Rocket's Ambition", releaseDate: "2026-08-27", official: 72, total: 110 },
  B4b: { name: "Deluxe Pack: Mega", releaseDate: "2026-09-30", official: 402, total: 429 },
  C1: { name: "Dual Fusion", releaseDate: "2026-10-29", official: 170, total: 217 },
  SP1: { name: "Special Pack: First Partners", releaseDate: "2026-10-31", official: 27, total: 30 },
  "Promo-C": { name: "PROMO-C", releaseDate: "2026-10-29", official: 0, total: 13 },
};

function serebiiSlugPath(slug: string): string {
  return encodeURIComponent(slug).replace(/'/g, "%27");
}

function serebiiSetLogo(slug: string): string {
  return `https://www.serebii.net/tcgpocket/logo/${serebiiSlugPath(slug)}.png`;
}

function serebiiThumbUrl(slug: string, num: number): string {
  return `https://www.serebii.net/tcgpocket/th/${serebiiSlugPath(slug)}/${num}.jpg`;
}

function serebiiFullUrl(slug: string, num: number): string {
  return `https://www.serebii.net/tcgpocket/${serebiiSlugPath(slug)}/${num}.jpg`;
}

/** Miniatura pronta pra exibir de qualquer carta (TCGdex ou Serebii). */
function tcgCardThumbUrl(cardId: string, setId: string): string {
  const slug = SEREBII_SLUG[setId];
  if (GOHUB_ONLY_SETS[setId] && slug) {
    const num = Number(cardId.slice(setId.length + 1));
    if (Number.isFinite(num) && num > 0) return serebiiThumbUrl(slug, num);
  }
  return `${tcgCardImage(cardId, setId)}/low.webp`;
}

async function fetchSerebiiHtml(url: string): Promise<string> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (PK Trainer Club)" } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.text();
    } catch {
      if (attempt === 1) break;
      await new Promise((r) => setTimeout(r, 600));
    }
  }
  throw new Error("A base de cartas (Serebii) não respondeu agora. Tente de novo em instantes.");
}

function decodeHtmlEntities(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_m, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&eacute;/g, "é").replace(/&Eacute;/g, "É")
    .replace(/&rsquo;/g, "’").replace(/&lsquo;/g, "‘")
    .replace(/&ldquo;/g, "“").replace(/&rdquo;/g, "”")
    .replace(/&times;/g, "×").replace(/&nbsp;/g, " ")
    .replace(/&quot;/g, '"').replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">");
}

function stripHtmlToText(html: string): string {
  return decodeHtmlEntities(
    html.replace(/<img[^>]*alt="([^"]*)"[^>]*>/g, " $1 ").replace(/<[^>]+>/g, " "),
  ).replace(/\s+/g, " ").trim();
}

type SerebiiSetCard = { num: number; name: string; rarity: string };

const SEREBII_RARITY_ICONS = new Set([
  "diamond1", "diamond2", "diamond3", "diamond4",
  "star1", "star2", "star3", "crown", "shiny1", "shiny2",
]);

/** Lê a página de uma coleção no Serebii e devolve número, nome e
 * raridade de TODAS as cartas dela (a raridade vem do ícone oficial que
 * o Serebii mostra em cada linha — inclusive Coroa, 3 estrelas e shiny,
 * as cartas especiais/secretas que ficam depois das numeradas). */
function parseSerebiiSetCards(html: string, slug: string): SerebiiSetCard[] {
  const cards: SerebiiSetCard[] = [];
  const seen = new Set<number>();
  const thumbRe = new RegExp(`/tcgpocket/th/${slug.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/(\\d+)\\.jpg`, "g");
  let m: RegExpExecArray | null;
  while ((m = thumbRe.exec(html)) !== null) {
    const num = Number(m[1]);
    if (!Number.isFinite(num) || num <= 0 || seen.has(num)) continue;
    seen.add(num);
    const rowStart = html.lastIndexOf("<tr", m.index);
    const head = rowStart >= 0 ? html.slice(rowStart, m.index) : html.slice(Math.max(0, m.index - 600), m.index);
    const iconMatch = head.match(/\/tcgpocket\/image\/([a-z0-9]+)\.png/);
    const icon = iconMatch?.[1] ?? "";
    const rarity = SEREBII_RARITY_ICONS.has(icon) ? icon : icon === "promo" ? "none" : "unknown";
    let name = "";
    const tail = html.slice(m.index, m.index + 900);
    const anchors = [...tail.matchAll(/<a [^>]*>([\s\S]{0,160}?)<\/a>/g)];
    for (const a of anchors) {
      const text = stripHtmlToText(a[1] ?? "");
      if (text.length > 0) { name = text; break; }
    }
    cards.push({ num, name, rarity });
  }
  cards.sort((a, b) => a.num - b.num);
  return cards;
}

const serebiiSetCache = new Map<string, { at: number; cards: SerebiiSetCard[] }>();

async function loadSerebiiSetCards(setId: string): Promise<SerebiiSetCard[]> {
  const slug = SEREBII_SLUG[setId];
  if (!slug) return [];
  const cached = serebiiSetCache.get(setId);
  if (cached && Date.now() - cached.at < TCG_CACHE_MS) return cached.cards;
  const html = await fetchSerebiiHtml(`https://www.serebii.net/tcgpocket/${serebiiSlugPath(slug)}/`);
  const cards = parseSerebiiSetCards(html, slug);
  if (cards.length === 0) throw new Error("Não deu pra ler as cartas dessa coleção agora. Tente de novo em instantes.");
  serebiiSetCache.set(setId, { at: Date.now(), cards });
  return cards;
}

const tcgCardDetailResponse = z.object({
  id: z.string(),
  localId: z.string(),
  name: z.string(),
  image: z.string(),
  imageFull: z.string(),
  source: z.string(),
  category: z.string(),
  rarity: z.string(),
  rarityName: z.string(),
  tradable: z.boolean(),
  shinedust: z.number(),
  illustrator: z.string(),
  description: z.string(),
  hp: z.number().nullable(),
  types: z.array(z.string()),
  stage: z.string(),
  retreat: z.number().nullable(),
  dexIds: z.array(z.number()),
  weaknesses: z.array(z.object({ type: z.string(), value: z.string() })),
  attacks: z.array(z.object({ name: z.string(), cost: z.array(z.string()), damage: z.string(), effect: z.string() })),
  abilities: z.array(z.object({ name: z.string(), effect: z.string() })),
  setId: z.string(),
  setName: z.string(),
});

type TcgCardDetailData = z.infer<typeof tcgCardDetailResponse>;
const tcgCardCache = new Map<string, { at: number; data: TcgCardDetailData }>();

const TCG_RARITY_NAME_BY_KEY: Record<string, string> = Object.fromEntries(
  Object.entries(TCG_RARITY_BY_NAME).map(([name, key]) => [key, name]),
);

const SEREBII_TYPE_TO_EN: Record<string, string> = {
  grass: "Grass", fire: "Fire", water: "Water", electric: "Lightning",
  psychic: "Psychic", fighting: "Fighting", darkness: "Darkness",
  metal: "Metal", dragon: "Dragon", colorless: "Colorless",
};

/** Ficha de uma carta das coleções que só estão no GO Hub/Serebii: lê a
 * página da carta no Serebii (foto oficial em tamanho cheio, HP, tipos,
 * ataques, habilidade, fraqueza, recuo e ilustrador). */
async function loadSerebiiCard(cardId: string, setId: string): Promise<TcgCardDetailData> {
  const cached = tcgCardCache.get(cardId);
  if (cached && Date.now() - cached.at < TCG_CACHE_MS) return cached.data;
  const slug = SEREBII_SLUG[setId];
  const meta = GOHUB_ONLY_SETS[setId];
  if (!slug || !meta) throw new Error("Coleção não encontrada.");
  const num = Number(cardId.slice(setId.length + 1));
  if (!Number.isFinite(num) || num <= 0) throw new Error("Carta não encontrada.");
  const localId = String(num).padStart(3, "0");
  const setCards = await loadSerebiiSetCards(setId);
  const brief = setCards.find((c) => c.num === num);
  const rarity = brief?.rarity && brief.rarity !== "unknown" ? brief.rarity : "none";
  const html = await fetchSerebiiHtml(
    `https://www.serebii.net/tcgpocket/${serebiiSlugPath(slug)}/${localId}.shtml`,
  );
  const ogTitle = html.match(/property="og:title" content="([^"]+)"/)?.[1] ?? "";
  const nameFromTitle = decodeHtmlEntities(ogTitle).split(" - ")[0]?.trim() ?? "";
  const name = nameFromTitle || brief?.name || cardId;
  const tableStart = html.indexOf('class="tcgtable"');
  const seg = tableStart >= 0 ? html.slice(tableStart, tableStart + 30000) : html;
  const hpMatch = seg.match(/(\d+)\s*HP/);
  const hp = hpMatch ? Number(hpMatch[1]) : null;
  const types: string[] = [];
  if (hpMatch && hpMatch.index !== undefined) {
    const afterHp = seg.slice(hpMatch.index, hpMatch.index + 500);
    for (const tm of afterHp.matchAll(/\/tcgpocket\/image\/([a-z]+)\.png/g)) {
      const en = SEREBII_TYPE_TO_EN[tm[1] ?? ""];
      if (en && !types.includes(en)) types.push(en);
      if (types.length >= 2) break;
    }
  }
  const abilities: { name: string; effect: string }[] = [];
  const attacks: { name: string; cost: string[]; damage: string; effect: string }[] = [];
  let description = "";
  for (const row of seg.split(/<tr>/)) {
    if (row.includes("/tcgpocket/image/ability.png")) {
      const bolds = [...row.matchAll(/<b>([^<]+)<\/b>/g)].map((b) => stripHtmlToText(b[1] ?? ""));
      const abilityName = bolds.find((t) => t.length > 0 && !/^\d+$/.test(t)) ?? "";
      if (abilityName) {
        const effect = stripHtmlToText(row).replace(abilityName, "").trim();
        abilities.push({ name: abilityName, effect });
      }
      continue;
    }
    const costIcons = [...row.matchAll(/\/card\/image\/[a-z]+\.png" alt="([^"]+)"/g)].map((c) => c[1] ?? "");
    const bolds = [...row.matchAll(/<b>([^<]*)<\/b>/g)].map((b) => stripHtmlToText(b[1] ?? ""));
    const attackName = bolds.find((t) => t.length > 0 && !/^[\d+×x]+$/.test(t) && !t.includes("HP")) ?? "";
    if (!attackName || costIcons.length === 0) continue;
    const damage = bolds.find((t) => /^[\d]+[+×x]?$/.test(t)) ?? "";
    const rowText = stripHtmlToText(row);
    let effect = rowText.replace(attackName, "").replace(damage, "").trim();
    // O texto da linha começa com os nomes das energias do custo (vindos
    // do alt dos ícones): tira esse prefixo pra sobrar só o efeito.
    const costPrefix = costIcons.join(" ");
    if (costPrefix && effect.startsWith(costPrefix)) effect = effect.slice(costPrefix.length).trim();
    if (effect === attackName) effect = "";
    attacks.push({ name: attackName, cost: costIcons, damage, effect });
  }
  if (hp === null && attacks.length > 0) {
    // Carta de Treinador: o "ataque" lido é o efeito da carta.
    description = attacks.map((a) => a.effect || a.name).filter(Boolean).join(" ");
    attacks.length = 0;
  }
  const weaknesses: { type: string; value: string }[] = [];
  const weakCell = seg.match(/<b>Weakness<\/b><\/td>\s*<td[^>]*>([\s\S]{0,240}?)<\/td>/)?.[1] ?? "";
  const weakIcon = weakCell.match(/\/tcgpocket\/image\/([a-z]+)\.png/)?.[1] ?? "";
  const weakEn = SEREBII_TYPE_TO_EN[weakIcon];
  if (weakEn) weaknesses.push({ type: weakEn, value: weakCell.includes("+20") ? "+20" : "" });
  let retreat: number | null = null;
  const retCell = seg.match(/<b>Retreat Cost<\/b><\/td>\s*<td[^>]*>([\s\S]{0,500}?)<\/tr>/)?.[1];
  if (retCell !== undefined) retreat = (retCell.match(/<img/g) ?? []).length;
  const illustrator =
    stripHtmlToText(html.match(/Illustration:\s*<a[^>]*>(?:<u>)?([^<]+)/)?.[1] ?? "") ||
    stripHtmlToText(html.match(/Illustration:\s*([^<]+)/)?.[1] ?? "");
  const data: TcgCardDetailData = {
    id: cardId,
    localId,
    name,
    image: serebiiThumbUrl(slug, num),
    imageFull: serebiiFullUrl(slug, num),
    source: "serebii",
    category: hp !== null ? "Pokemon" : "Trainer",
    rarity,
    rarityName: TCG_RARITY_NAME_BY_KEY[rarity] ?? "",
    tradable: TCG_TRADABLE_RARITIES.has(rarity),
    shinedust: TCG_SHINEDUST[rarity] ?? 0,
    illustrator,
    description,
    hp,
    types,
    stage: "",
    retreat,
    dexIds: [],
    weaknesses,
    attacks,
    abilities,
    setId,
    setName: meta.name,
  };
  tcgCardCache.set(cardId, { at: Date.now(), data });
  return data;
}

async function loadTcgCard(cardId: string): Promise<TcgCardDetailData> {
  const cached = tcgCardCache.get(cardId);
  if (cached && Date.now() - cached.at < TCG_CACHE_MS) return cached.data;
  const setId = cardId.slice(0, cardId.lastIndexOf("-"));
  if (GOHUB_ONLY_SETS[setId]) return await loadSerebiiCard(cardId, setId);
  const raw = await fetchTcgJson<TcgRawCard>(`${TCGDEX_API}/cards/${encodeURIComponent(cardId)}`);
  const rarity = tcgRarityKey(raw);
  const imageBase = raw.image ?? tcgCardImage(raw.id, raw.set.id);
  const data: TcgCardDetailData = {
    id: raw.id,
    localId: raw.localId,
    name: raw.name,
    image: `${imageBase}/low.webp`,
    imageFull: `${imageBase}/high.webp`,
    source: "tcgdex",
    category: raw.category,
    rarity,
    rarityName: raw.rarity ?? "",
    tradable: TCG_TRADABLE_RARITIES.has(rarity),
    shinedust: TCG_SHINEDUST[rarity] ?? 0,
    illustrator: raw.illustrator ?? "",
    description: raw.description ?? raw.effect ?? "",
    hp: typeof raw.hp === "number" ? raw.hp : null,
    types: raw.types ?? [],
    stage: raw.stage ?? "",
    retreat: typeof raw.retreat === "number" ? raw.retreat : null,
    dexIds: raw.dexId ?? [],
    weaknesses: (raw.weaknesses ?? []).map((w) => ({ type: w.type, value: w.value ?? "" })),
    attacks: (raw.attacks ?? []).map((a) => ({
      name: a.name,
      cost: a.cost ?? [],
      damage: a.damage === undefined || a.damage === null ? "" : String(a.damage),
      effect: a.effect ?? "",
    })),
    abilities: (raw.abilities ?? []).map((a) => ({ name: a.name, effect: a.effect ?? "" })),
    setId: raw.set.id,
    setName: raw.set.name,
  };
  tcgCardCache.set(cardId, { at: Date.now(), data });
  return data;
}

// Nomes das coleções em português (a TCGdex tem a série em pt, mas SEM a
// lista de cartas — por isso os nomes das cartas ficam os oficiais em
// inglês, como no banco internacional do jogo).
let tcgPtNamesCache: { at: number; names: Map<string, string> } | null = null;

async function loadTcgPtSetNames(setIds: string[]): Promise<Map<string, string>> {
  if (tcgPtNamesCache && Date.now() - tcgPtNamesCache.at < TCG_CACHE_MS) return tcgPtNamesCache.names;
  const names = new Map<string, string>();
  await Promise.all(
    setIds.map(async (id) => {
      try {
        const pt = await fetchTcgJson<{ name: string }>(`${TCGDEX_API_PT}/sets/${encodeURIComponent(id)}`);
        if (pt.name) names.set(id, pt.name);
      } catch {
        /* sem nome em pt: a interface usa o nome oficial em inglês */
      }
    }),
  );
  tcgPtNamesCache = { at: Date.now(), names };
  return names;
}

let tcgSetsCache: {
  at: number;
  data: {
    sets: {
      id: string; name: string; namePt: string; logo: string; releaseDate: string;
      official: number; total: number; source: string;
    }[];
    totalCards: number;
  };
} | null = null;

async function loadTcgSets() {
  if (tcgSetsCache && Date.now() - tcgSetsCache.at < TCG_CACHE_MS) return tcgSetsCache.data;
  const series = await fetchTcgJson<{ sets: TcgRawSet[] }>(`${TCGDEX_API}/series/tcgp`);
  const ptNames = await loadTcgPtSetNames(series.sets.map((s) => s.id));
  const sets = await Promise.all(
    series.sets.map(async (s) => {
      let releaseDate = "";
      try {
        const detail = await fetchTcgJson<TcgRawSet>(`${TCGDEX_API}/sets/${encodeURIComponent(s.id)}`);
        releaseDate = detail.releaseDate ?? "";
      } catch {
        /* data é enfeite na lista; sem ela a coleção continua listada */
      }
      return {
        id: s.id,
        name: s.name,
        namePt: ptNames.get(s.id) ?? "",
        logo: s.logo ?? "",
        releaseDate,
        official: s.cardCount.official,
        total: s.cardCount.total,
        source: "tcgdex",
      };
    }),
  );
  // Coleções do Pokémon GO Hub que a TCGdex ainda não tem: entram com os
  // dados conferidos no Serebii (a fonte que o próprio GO Hub importa).
  for (const [id, meta] of Object.entries(GOHUB_ONLY_SETS)) {
    const slug = SEREBII_SLUG[id];
    sets.push({
      id,
      name: meta.name,
      namePt: "",
      logo: slug ? serebiiSetLogo(slug) : "",
      releaseDate: meta.releaseDate,
      official: meta.official,
      total: meta.total,
      source: "serebii",
    });
  }
  const orderIndex = new Map(TCG_SET_ORDER.map((id, i) => [id, i]));
  sets.sort((a, b) => (orderIndex.get(a.id) ?? 99) - (orderIndex.get(b.id) ?? 99));
  const data = { sets, totalCards: sets.reduce((acc, s) => acc + s.total, 0) };
  tcgSetsCache = { at: Date.now(), data };
  return data;
}

const tcgSetCache = new Map<string, { at: number; data: {
  id: string; name: string; namePt: string; logo: string; releaseDate: string;
  official: number; total: number; boosters: string[]; source: string;
  cards: { id: string; localId: string; name: string; image: string; imageFull: string; rarity: string }[];
} }>();

async function loadTcgSet(setId: string) {
  const cached = tcgSetCache.get(setId);
  if (cached && Date.now() - cached.at < TCG_CACHE_MS) return cached.data;
  const goHubMeta = GOHUB_ONLY_SETS[setId];
  const slug = SEREBII_SLUG[setId];
  if (goHubMeta && slug) {
    // Coleção que só existe no GO Hub: cartas, fotos oficiais e raridades
    // lidas da página da coleção no Serebii (a fonte do GO Hub).
    const serebiiCards = await loadSerebiiSetCards(setId);
    const data = {
      id: setId,
      name: goHubMeta.name,
      namePt: "",
      logo: serebiiSetLogo(slug),
      releaseDate: goHubMeta.releaseDate,
      official: goHubMeta.official,
      total: serebiiCards.length,
      boosters: [] as string[],
      source: "serebii",
      cards: serebiiCards.map((c) => {
        const localId = String(c.num).padStart(3, "0");
        return {
          id: `${setId}-${localId}`,
          localId,
          name: c.name,
          image: serebiiThumbUrl(slug, c.num),
          imageFull: serebiiFullUrl(slug, c.num),
          rarity: c.rarity,
        };
      }),
    };
    tcgSetCache.set(setId, { at: Date.now(), data });
    return data;
  }
  const raw = await fetchTcgJson<TcgRawSet>(`${TCGDEX_API}/sets/${encodeURIComponent(setId)}`);
  const ptNames = await loadTcgPtSetNames([setId]);
  // Raridade de cada carta (pra grade mostrar as especiais — Coroa,
  // imersivas, shiny… — e o filtro por raridade funcionar): vem do mapa
  // de raridades do Serebii, casado pelo número da carta. Se o Serebii
  // falhar, a carta fica "unknown" e a ficha dela (TCGdex) segue certa.
  let rarityByNum = new Map<number, string>();
  try {
    const serebiiCards = await loadSerebiiSetCards(setId);
    rarityByNum = new Map(serebiiCards.map((c) => [c.num, c.rarity]));
  } catch {
    /* sem mapa de raridades desta vez */
  }
  const data = {
    id: raw.id,
    name: raw.name,
    namePt: ptNames.get(raw.id) ?? "",
    logo: raw.logo ?? "",
    releaseDate: raw.releaseDate ?? "",
    official: raw.cardCount.official,
    total: raw.cardCount.total,
    boosters: (raw.boosters ?? []).map((b) => b.name),
    source: "tcgdex",
    cards: (raw.cards ?? []).map((c) => {
      const base = c.image ?? tcgCardImage(c.id, raw.id);
      return {
        id: c.id,
        localId: c.localId,
        name: c.name,
        image: `${base}/low.webp`,
        imageFull: `${base}/high.webp`,
        rarity: rarityByNum.get(Number(c.localId)) ?? (raw.id === "P-A" ? "none" : "unknown"),
      };
    }),
  };
  tcgSetCache.set(setId, { at: Date.now(), data });
  return data;
}

// ---------- Quadro de trocas de CARTAS do TCG Pocket (sem chat) ----------
// Repartição própria dentro das trocas: aqui não é Pokémon, é CARTA.
// O autor anuncia a carta que QUER e a carta que TEM pra trocar, com
// QUANTAS cópias tem dela. O servidor confere as regras do jogo na
// TCGdex antes de aceitar: as duas cartas precisam ser trocáveis e da
// MESMA raridade — carta incompatível nem entra no quadro.

const tcgCardTradeEntry = z.object({
  id: z.number(),
  wantCardId: z.string(),
  wantCardName: z.string(),
  wantSetId: z.string(),
  wantSetName: z.string(),
  wantRarity: z.string(),
  wantImage: z.string(),
  haveCardId: z.string(),
  haveCardName: z.string(),
  haveSetId: z.string(),
  haveSetName: z.string(),
  haveRarity: z.string(),
  haveImage: z.string(),
  haveCopies: z.number(),
  note: z.string(),
  status: z.enum(["aberta", "concluida", "cancelada"]),
  createdAt: z.string(),
  author: publicUser,
  isMine: z.boolean(),
});

type TcgCardTradeRow = typeof schema.tcgCardTrades.$inferSelect;

async function formatTcgCardTrades(ctx: Ctx, db: Db, meId: number, rows: TcgCardTradeRow[]) {
  const authorIds = [...new Set(rows.map((r) => r.userId))];
  const authors = authorIds.length
    ? await db.select().from(schema.users).where(inArray(schema.users.id, authorIds))
    : [];
  const authorMap = new Map(authors.map((a) => [a.id, a]));
  const offers = [];
  for (const r of rows) {
    const author = authorMap.get(r.userId);
    if (!author) continue;
    offers.push({
      id: r.id,
      wantCardId: r.wantCardId,
      wantCardName: r.wantCardName,
      wantSetId: r.wantSetId,
      wantSetName: r.wantSetName,
      wantRarity: r.wantRarity,
      wantImage: tcgCardThumbUrl(r.wantCardId, r.wantSetId),
      haveCardId: r.haveCardId,
      haveCardName: r.haveCardName,
      haveSetId: r.haveSetId,
      haveSetName: r.haveSetName,
      haveRarity: r.haveRarity,
      haveImage: tcgCardThumbUrl(r.haveCardId, r.haveSetId),
      haveCopies: r.haveCopies,
      note: r.note,
      status: r.status,
      createdAt: r.createdAt.toISOString(),
      author: await toPublicUser(ctx, db, author),
      isMine: r.userId === meId,
    });
  }
  return offers;
}

// ---------- Actions ----------

const sessionResponse = z.object({
  token: z.string(),
  user: publicUser,
});

export const Actions = {
  register: defineAction({
    description: "Cria uma conta de treinador com nome de usuário e senha (sem e-mail), códigos/IDs de amigo opcionais do Switch, do 3DS, do Pokémon HOME, do Pokémon Champions e do Pokémon TCG Pocket, e já entra logado.",
    request: z.object({
      username: z.string().trim().min(3, "O nome de usuário precisa de pelo menos 3 caracteres.").max(24),
      password: z.string().min(4, "A senha precisa de pelo menos 4 caracteres.").max(72),
      avatar: z.string().max(8).optional(),
      switchCode: z.string().trim().max(20).optional(),
      dsCode: z.string().trim().max(16).optional(),
      homeId: z.string().trim().max(40).optional(),
      championsId: z.string().trim().max(40).optional(),
      tcgPocketId: z.string().trim().max(24).optional(),
      ...photoFields,
    }),
    response: sessionResponse,
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      assertUsernameAllowed(args.username);
      const existing = await db
        .select()
        .from(schema.users)
        .where(eq(schema.users.username, args.username))
        .limit(1);
      if (existing[0]) throw new Error("Esse nome de usuário já está em uso. Escolha outro.");
      const salt = randomToken(8);
      const passHash = await sha256Hex(`${salt}:${args.password}`);
      let avatar = args.avatar ?? "🔥";
      await moderateProfilePhoto(ctx, args.photoBase64, args.photoMime);
      const photoKey = await storePhoto(ctx, args.photoBase64, args.photoMime, "avatars");
      if (photoKey) avatar = `blob:${photoKey}`;
      const role = args.username.toLowerCase() === "neo" ? "dev" : "trainer";
      const switchCode = normalizeSwitchCode(args.switchCode);
      const dsCode = normalizeDsCode(args.dsCode);
      const homeId = normalizeGameFriendId(args.homeId, "Pokémon HOME");
      const championsId = normalizeGameFriendId(args.championsId, "Pokémon Champions");
      const tcgPocketId = normalizeTcgPocketId(args.tcgPocketId);
      const inserted = await db
        .insert(schema.users)
        .values({ username: args.username, passHash, salt, avatar, role, switchCode, dsCode, homeId, championsId, tcgPocketId, createdAt: new Date() })
        .returning();
      const user = inserted[0];
      if (!user) throw new Error("Não foi possível criar a conta.");
      const token = randomToken();
      await db.insert(schema.sessions).values({ token, userId: user.id, createdAt: new Date() });
      return { token, user: await toPublicUser(ctx, db, user) };
    },
  }),

  login: defineAction({
    description: "Entra numa conta existente com nome de usuário e senha.",
    request: z.object({
      username: z.string().trim().min(1).max(24),
      password: z.string().min(1).max(72),
    }),
    response: sessionResponse,
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.users)
        .where(eq(schema.users.username, args.username))
        .limit(1);
      const user = rows[0];
      if (!user) throw new Error("Conta não encontrada. Confira o nome de usuário ou crie uma conta.");
      const hash = await sha256Hex(`${user.salt}:${args.password}`);
      if (hash !== user.passHash) throw new Error("Senha incorreta. Tente de novo.");
      const token = randomToken();
      await db.insert(schema.sessions).values({ token, userId: user.id, createdAt: new Date() });
      return { token, user: await toPublicUser(ctx, db, user) };
    },
  }),

  me: defineAction({
    description: "Retorna o treinador dono da sessão atual, ou null se não houver sessão.",
    request: z.object({ token: z.string().max(200) }),
    response: z.object({ user: publicUser.nullable() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const u = await userForToken(db, args.token);
      return { user: u ? await toPublicUser(ctx, db, u) : null };
    },
  }),

  logout: defineAction({
    description: "Encerra a sessão atual do treinador.",
    request: z.object({ token: z.string().max(200) }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.sessions).where(eq(schema.sessions.token, args.token));
      return { ok: true };
    },
  }),

  touchPresence: defineAction({
    description: "Marca o treinador logado como online agora (o app chama ao abrir e a cada minuto) e devolve quantos treinadores estão online.",
    request: z.object({ token: z.string().max(200) }),
    response: z.object({ ok: z.literal(true), onlineCount: z.number() }),
    async handler(ctx, args): Promise<{ ok: true; onlineCount: number }> {
      const db = ctx.db<typeof schema>();
      const me = await requireUser(db, args.token);
      await db
        .update(schema.users)
        .set({ lastSeenAt: new Date() })
        .where(eq(schema.users.id, me.id));
      const since = new Date(Date.now() - ONLINE_WINDOW_MS);
      const online = await db
        .select()
        .from(schema.users)
        .where(gte(schema.users.lastSeenAt, since));
      return { ok: true, onlineCount: online.length };
    },
  }),

  updateProfile: defineAction({
    description: "Atualiza o nome de usuário (máx. 2 trocas a cada 30 dias), a foto/avatar, os códigos/IDs de amigo do Switch, do 3DS, do Pokémon HOME, do Pokémon Champions e do Pokémon TCG Pocket, a vitrine do perfil (jogo atual, jogos zerados, saves do PKVault com horas e Pokémon, Pokémon parceiro e tipo preferido do bônus de fidelidade) e, opcionalmente, a senha do treinador logado.",
    request: z.object({
      token: z.string().max(200),
      newUsername: z
        .string()
        .trim()
        .min(3, "O nome de usuário precisa de pelo menos 3 caracteres.")
        .max(24)
        .optional(),
      avatar: z.string().max(8).optional(),
      switchCode: z.string().trim().max(20).optional(),
      dsCode: z.string().trim().max(16).optional(),
      homeId: z.string().trim().max(40).optional(),
      championsId: z.string().trim().max(40).optional(),
      tcgPocketId: z.string().trim().max(24).optional(),
      currentlyPlaying: z.string().trim().max(80).optional(),
      completedGames: z
        .array(z.object({ slug: z.string().trim().max(40), name: z.string().trim().max(80) }))
        .max(60)
        .optional(),
      pkvaultSaves: z
        .array(
          z.object({
            game: z.string().trim().max(80),
            hours: z.number().min(0).max(100000),
            pokemon: z.array(z.string().trim().max(40)).max(60),
          }),
        )
        .max(30)
        .optional(),
      favoritePokemonId: z.number().int().positive().max(100000).nullable().optional(),
      favoritePokemonName: z.string().trim().max(60).optional(),
      favoriteType: z.string().trim().max(20).optional(),
      presenceHidden: z.boolean().optional(),
      currentPassword: z.string().max(72).optional(),
      newPassword: z.string().min(4).max(72).optional(),
      ...photoFields,
    }),
    response: z.object({ user: publicUser }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const user = await requireUser(db, args.token);
      const patch: Partial<typeof schema.users.$inferInsert> = {};
      let nameChange: { oldUsername: string; newUsername: string } | null = null;
      if (args.newUsername && args.newUsername !== user.username) {
        assertUsernameAllowed(args.newUsername);
        const taken = await db
          .select()
          .from(schema.users)
          .where(eq(schema.users.username, args.newUsername))
          .limit(1);
        if (taken[0] && taken[0].id !== user.id) {
          throw new Error("Esse nome de usuário já está em uso. Escolha outro.");
        }
        const info = await nameChangeInfo(db, user.id);
        if (info.remaining <= 0) {
          const when = info.nextAt
            ? new Date(info.nextAt).toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" })
            : "daqui a 30 dias";
          throw new Error(
            `Você já trocou de nome 2 vezes nos últimos 30 dias. Você pode trocar de novo a partir de ${when}.`,
          );
        }
        patch.username = args.newUsername;
        nameChange = { oldUsername: user.username, newUsername: args.newUsername };
      }
      if (args.switchCode !== undefined) patch.switchCode = normalizeSwitchCode(args.switchCode);
      if (args.dsCode !== undefined) patch.dsCode = normalizeDsCode(args.dsCode);
      if (args.homeId !== undefined) patch.homeId = normalizeGameFriendId(args.homeId, "Pokémon HOME");
      if (args.championsId !== undefined) patch.championsId = normalizeGameFriendId(args.championsId, "Pokémon Champions");
      if (args.tcgPocketId !== undefined) patch.tcgPocketId = normalizeTcgPocketId(args.tcgPocketId);
      if (args.presenceHidden !== undefined) patch.presenceHidden = args.presenceHidden ? 1 : 0;
      // Vitrine do perfil (jogo atual, zerados, saves do PKVault, parceiro):
      // textos passam pela mesma moderação dos demais textos do clube.
      const showcasePatch: Partial<typeof schema.userProfiles.$inferInsert> = {};
      if (args.currentlyPlaying !== undefined) {
        if (args.currentlyPlaying) assertTextAllowed(args.currentlyPlaying);
        showcasePatch.currentlyPlaying = args.currentlyPlaying;
      }
      if (args.completedGames !== undefined) {
        for (const g of args.completedGames) assertTextAllowed(g.name);
        showcasePatch.completedGames = JSON.stringify(args.completedGames);
      }
      if (args.pkvaultSaves !== undefined) {
        for (const s of args.pkvaultSaves) {
          assertTextAllowed(s.game);
          for (const pk of s.pokemon) assertTextAllowed(pk);
        }
        showcasePatch.pkvaultSaves = JSON.stringify(args.pkvaultSaves);
      }
      if (args.favoritePokemonId !== undefined) showcasePatch.favoritePokemonId = args.favoritePokemonId;
      if (args.favoritePokemonName !== undefined) {
        if (args.favoritePokemonName) assertTextAllowed(args.favoritePokemonName);
        showcasePatch.favoritePokemonName = args.favoritePokemonName;
      }
      if (args.favoriteType !== undefined) {
        const t = args.favoriteType.trim().toLowerCase();
        if (t && !(t in TYPE_PT_SERVER)) {
          throw new Error("Tipo preferido inválido. Escolha um dos 18 tipos de Pokémon.");
        }
        showcasePatch.favoriteType = t;
      }
      if (Object.keys(showcasePatch).length) {
        const existingProfile = await db
          .select()
          .from(schema.userProfiles)
          .where(eq(schema.userProfiles.userId, user.id))
          .limit(1);
        if (existingProfile[0]) {
          await db
            .update(schema.userProfiles)
            .set(showcasePatch)
            .where(eq(schema.userProfiles.userId, user.id));
        } else {
          await db.insert(schema.userProfiles).values({ userId: user.id, ...showcasePatch });
        }
      }
      await moderateProfilePhoto(ctx, args.photoBase64, args.photoMime);
      const photoKey = await storePhoto(ctx, args.photoBase64, args.photoMime, "avatars");
      if (photoKey) patch.avatar = `blob:${photoKey}`;
      else if (args.avatar) patch.avatar = args.avatar;
      if (args.newPassword) {
        if (!args.currentPassword) throw new Error("Digite a senha atual pra trocar a senha.");
        const hash = await sha256Hex(`${user.salt}:${args.currentPassword}`);
        if (hash !== user.passHash) throw new Error("Senha atual incorreta.");
        const salt = randomToken(8);
        patch.salt = salt;
        patch.passHash = await sha256Hex(`${salt}:${args.newPassword}`);
      }
      if (Object.keys(patch).length) {
        await db.update(schema.users).set(patch).where(eq(schema.users.id, user.id));
      }
      if (nameChange) {
        await db.insert(schema.usernameChanges).values({
          userId: user.id,
          oldUsername: nameChange.oldUsername,
          newUsername: nameChange.newUsername,
          createdAt: new Date(),
        });
      }
      const rows = await db.select().from(schema.users).where(eq(schema.users.id, user.id)).limit(1);
      const updated = rows[0] ?? user;
      return { user: await toPublicUser(ctx, db, updated) };
    },
  }),

  listTrainers: defineAction({
    description: "Lista os treinadores cadastrados na comunidade, mais novos primeiro, com a relação de seguir de quem pede.",
    request: z.object({ token: z.string().max(200), limit: z.number().int().positive().max(100).default(50) }),
    response: z.object({ trainers: z.array(trainerEntry) }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const me = await requireUser(db, args.token);
      const rows = await db
        .select()
        .from(schema.users)
        .orderBy(desc(schema.users.id))
        .limit(args.limit);
      const trainers = [];
      for (const r of rows) trainers.push(await toTrainer(ctx, db, r, me.id));
      return { trainers };
    },
  }),

  toggleFollow: defineAction({
    description: "Segue ou deixa de seguir um treinador (estilo Instagram).",
    request: z.object({ token: z.string().max(200), userId: z.number().int().positive() }),
    response: z.object({
      following: z.boolean(),
      followerCount: z.number(),
      followingCount: z.number(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const me = await requireUser(db, args.token);
      if (args.userId === me.id) throw new Error("Você não pode seguir você mesmo.");
      const target = await db
        .select()
        .from(schema.users)
        .where(eq(schema.users.id, args.userId))
        .limit(1);
      if (!target[0]) throw new Error("Treinador não encontrado.");
      const existing = await db
        .select()
        .from(schema.follows)
        .where(
          and(eq(schema.follows.followerId, me.id), eq(schema.follows.followingId, args.userId)),
        )
        .limit(1);
      let following: boolean;
      if (existing[0]) {
        await db
          .delete(schema.follows)
          .where(
            and(eq(schema.follows.followerId, me.id), eq(schema.follows.followingId, args.userId)),
          );
        following = false;
      } else {
        await db.insert(schema.follows).values({
          followerId: me.id,
          followingId: args.userId,
          createdAt: new Date(),
        });
        following = true;
      }
      const info = await followInfo(db, me.id, args.userId);
      ctx.invalidateQueries();
      return {
        following,
        followerCount: info.followerCount,
        followingCount: info.followingCount,
      };
    },
  }),

  listFollowers: defineAction({
    description: "Lista quem segue um treinador.",
    request: z.object({ token: z.string().max(200), userId: z.number().int().positive() }),
    response: z.object({ trainers: z.array(trainerEntry) }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const me = await requireUser(db, args.token);
      const rels = await db
        .select()
        .from(schema.follows)
        .where(eq(schema.follows.followingId, args.userId))
        .orderBy(desc(schema.follows.createdAt));
      const ids = rels.map((r) => r.followerId);
      const rows = ids.length
        ? await db.select().from(schema.users).where(inArray(schema.users.id, ids))
        : [];
      const byId = new Map(rows.map((r) => [r.id, r]));
      const trainers = [];
      for (const id of ids) {
        const u = byId.get(id);
        if (u) trainers.push(await toTrainer(ctx, db, u, me.id));
      }
      return { trainers };
    },
  }),

  listFollowing: defineAction({
    description: "Lista quem um treinador segue.",
    request: z.object({ token: z.string().max(200), userId: z.number().int().positive() }),
    response: z.object({ trainers: z.array(trainerEntry) }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const me = await requireUser(db, args.token);
      const rels = await db
        .select()
        .from(schema.follows)
        .where(eq(schema.follows.followerId, args.userId))
        .orderBy(desc(schema.follows.createdAt));
      const ids = rels.map((r) => r.followingId);
      const rows = ids.length
        ? await db.select().from(schema.users).where(inArray(schema.users.id, ids))
        : [];
      const byId = new Map(rows.map((r) => [r.id, r]));
      const trainers = [];
      for (const id of ids) {
        const u = byId.get(id);
        if (u) trainers.push(await toTrainer(ctx, db, u, me.id));
      }
      return { trainers };
    },
  }),

  getProfile: defineAction({
    description: "Perfil de um treinador: contagens de postagens, seguidores e seguindo, e a relação de seguir de quem pede.",
    request: z.object({ token: z.string().max(200), userId: z.number().int().positive() }),
    response: z.object({
      profile: z.object({
        user: trainerEntry,
        postCount: z.number(),
        isMe: z.boolean(),
        canChat: z.boolean(),
      }),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const me = await requireUser(db, args.token);
      const rows = await db
        .select()
        .from(schema.users)
        .where(eq(schema.users.id, args.userId))
        .limit(1);
      const target = rows[0];
      if (!target) throw new Error("Treinador não encontrado.");
      const userPosts = await db
        .select()
        .from(schema.posts)
        .where(eq(schema.posts.userId, target.id));
      return {
        profile: {
          user: await toTrainer(ctx, db, target, me.id),
          postCount: userPosts.length,
          isMe: target.id === me.id,
          canChat: target.id === me.id ? false : await canChat(db, me, target),
        },
      };
    },
  }),

  listUserPosts: defineAction({
    description: "Lista as postagens de um treinador específico (perfil), mais novas primeiro.",
    request: z.object({
      token: z.string().max(200),
      userId: z.number().int().positive(),
      limit: z.number().int().positive().max(50).default(30),
    }),
    response: z.object({ posts: z.array(postEntry) }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const me = await requireUser(db, args.token);
      const rows = await db
        .select()
        .from(schema.posts)
        .where(eq(schema.posts.userId, args.userId))
        .orderBy(desc(schema.posts.id))
        .limit(args.limit);
      return { posts: await formatPosts(ctx, db, me.id, rows) };
    },
  }),

  listFollowingFeed: defineAction({
    description: "Feed estilo Twitter: postagens dos treinadores que o usuário segue, mais as dele, mais novas primeiro.",
    request: z.object({
      token: z.string().max(200),
      limit: z.number().int().positive().max(50).default(30),
      beforeId: z.number().int().positive().optional(),
    }),
    response: z.object({ posts: z.array(postEntry), followingCount: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const me = await requireUser(db, args.token);
      const rels = await db
        .select()
        .from(schema.follows)
        .where(eq(schema.follows.followerId, me.id));
      const ids = [...new Set([me.id, ...rels.map((r) => r.followingId)])];
      const rows = await db
        .select()
        .from(schema.posts)
        .where(
          and(
            inArray(schema.posts.userId, ids),
            args.beforeId ? lt(schema.posts.id, args.beforeId) : undefined,
          ),
        )
        .orderBy(desc(schema.posts.id))
        .limit(args.limit);
      return {
        posts: await formatPosts(ctx, db, me.id, rows),
        followingCount: rels.length,
      };
    },
  }),

  listConversations: defineAction({
    description: "Lista de conversas por perfil: cada treinador é um chat, com última mensagem, não lidas e relação de seguir.",
    request: z.object({ token: z.string().max(200) }),
    response: z.object({
      conversations: z.array(
        z.object({
          user: trainerEntry,
          lastMessage: z
            .object({
              id: z.number(),
              text: z.string(),
              createdAt: z.string(),
              fromMe: z.boolean(),
            })
            .nullable(),
          unreadCount: z.number(),
          canChat: z.boolean(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const me = await requireUser(db, args.token);
      const others = await db
        .select()
        .from(schema.users)
        .where(gt(schema.users.id, 0))
        .orderBy(desc(schema.users.id));
      const partners = others.filter((u) => u.id !== me.id);
      const allMsgs = await db
        .select()
        .from(schema.dmMessages)
        .where(
          or(
            eq(schema.dmMessages.senderId, me.id),
            eq(schema.dmMessages.recipientId, me.id),
          ),
        )
        .orderBy(asc(schema.dmMessages.id));
      const reads = await db
        .select()
        .from(schema.dmReads)
        .where(eq(schema.dmReads.userId, me.id));
      const readMap = new Map(reads.map((r) => [r.otherUserId, r.lastReadId]));
      const conversations = [];
      for (const u of partners) {
        const msgs = allMsgs.filter(
          (m) =>
            (m.senderId === me.id && m.recipientId === u.id) ||
            (m.senderId === u.id && m.recipientId === me.id),
        );
        const last = msgs[msgs.length - 1];
        const lastRead = readMap.get(u.id) ?? 0;
        conversations.push({
          user: await toTrainer(ctx, db, u, me.id),
          lastMessage: last
            ? {
                id: last.id,
                text: last.text,
                createdAt: last.createdAt.toISOString(),
                fromMe: last.senderId === me.id,
              }
            : null,
          unreadCount: msgs.filter((m) => m.senderId === u.id && m.id > lastRead).length,
          canChat: await canChat(db, me, u),
        });
      }
      conversations.sort((a, b) => {
        const at = a.lastMessage ? new Date(a.lastMessage.createdAt).getTime() : 0;
        const bt = b.lastMessage ? new Date(b.lastMessage.createdAt).getTime() : 0;
        if (bt !== at) return bt - at;
        if (a.user.isFollowing !== b.user.isFollowing) return a.user.isFollowing ? -1 : 1;
        return b.user.id - a.user.id;
      });
      return { conversations };
    },
  }),

  listDirectMessages: defineAction({
    description: "Mensagens da conversa 1:1 com um treinador; marca as recebidas como lidas.",
    request: z.object({
      token: z.string().max(200),
      otherUserId: z.number().int().positive(),
      afterId: z.number().int().nonnegative().default(0),
    }),
    response: z.object({
      messages: z.array(
        z.object({
          id: z.number(),
          text: z.string(),
          createdAt: z.string(),
          fromMe: z.boolean(),
          author: publicUser,
        }),
      ),
      other: trainerEntry,
      canChat: z.boolean(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const me = await requireUser(db, args.token);
      if (args.otherUserId === me.id) throw new Error("Você não pode conversar com você mesmo.");
      const rows = await db
        .select()
        .from(schema.users)
        .where(eq(schema.users.id, args.otherUserId))
        .limit(1);
      const other = rows[0];
      if (!other) throw new Error("Treinador não encontrado.");
      // Últimas 300 mensagens da conversa (as mais novas), em ordem
      // cronológica — buscar ascendente com limite mostraria as mais
      // ANTIGAS e esconderia as recentes em conversas longas.
      const latest = await db
        .select()
        .from(schema.dmMessages)
        .where(
          or(
            and(
              eq(schema.dmMessages.senderId, me.id),
              eq(schema.dmMessages.recipientId, other.id),
            ),
            and(
              eq(schema.dmMessages.senderId, other.id),
              eq(schema.dmMessages.recipientId, me.id),
            ),
          ),
        )
        .orderBy(desc(schema.dmMessages.id))
        .limit(300);
      let msgs = latest.reverse();
      if (args.afterId > 0) msgs = msgs.filter((m) => m.id > args.afterId);
      const incoming = msgs.filter((m) => m.senderId === other.id);
      const maxIncoming = incoming.length
        ? Math.max(...incoming.map((m) => m.id))
        : 0;
      if (maxIncoming > 0) {
        const existingRead = await db
          .select()
          .from(schema.dmReads)
          .where(
            and(eq(schema.dmReads.userId, me.id), eq(schema.dmReads.otherUserId, other.id)),
          )
          .limit(1);
        if (existingRead[0]) {
          if (existingRead[0].lastReadId < maxIncoming) {
            await db
              .update(schema.dmReads)
              .set({ lastReadId: maxIncoming })
              .where(
                and(
                  eq(schema.dmReads.userId, me.id),
                  eq(schema.dmReads.otherUserId, other.id),
                ),
              );
          }
        } else {
          await db.insert(schema.dmReads).values({
            userId: me.id,
            otherUserId: other.id,
            lastReadId: maxIncoming,
          });
        }
      }
      const mePublic = await toPublicUser(ctx, db, me);
      const otherPublic = await toPublicUser(ctx, db, other);
      return {
        messages: msgs.map((m) => ({
          id: m.id,
          text: m.text,
          createdAt: m.createdAt.toISOString(),
          fromMe: m.senderId === me.id,
          author: m.senderId === me.id ? mePublic : otherPublic,
        })),
        other: await toTrainer(ctx, db, other, me.id),
        canChat: await canChat(db, me, other),
      };
    },
  }),

  sendDirectMessage: defineAction({
    description: "Envia uma mensagem privada 1:1 para um treinador que o usuário segue (ou que segue o usuário).",
    request: z.object({
      token: z.string().max(200),
      otherUserId: z.number().int().positive(),
      text: z.string().trim().min(1, "Escreva a mensagem antes de enviar.").max(500),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const me = await requireUser(db, args.token);
      assertTextAllowed(args.text);
      if (args.otherUserId === me.id) throw new Error("Você não pode conversar com você mesmo.");
      const rows = await db
        .select()
        .from(schema.users)
        .where(eq(schema.users.id, args.otherUserId))
        .limit(1);
      const other = rows[0];
      if (!other) throw new Error("Treinador não encontrado.");
      if (!(await canChat(db, me, other))) {
        throw new Error(
          `Siga ${other.username} pra conversar com esse perfil. É só tocar em Seguir no perfil.`,
        );
      }
      const inserted = await db
        .insert(schema.dmMessages)
        .values({
          senderId: me.id,
          recipientId: other.id,
          text: args.text,
          createdAt: new Date(),
        })
        .returning({ id: schema.dmMessages.id });
      const row = inserted[0];
      if (!row) throw new Error("Não foi possível enviar a mensagem.");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  deleteDirectMessage: defineAction({
    description: "Apaga uma mensagem privada: só o autor (ou o dev dentro da própria conversa) pode apagar.",
    request: z.object({ token: z.string().max(200), messageId: z.number().int().positive() }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const db = ctx.db<typeof schema>();
      const me = await requireUser(db, args.token);
      const rows = await db
        .select()
        .from(schema.dmMessages)
        .where(eq(schema.dmMessages.id, args.messageId))
        .limit(1);
      const msg = rows[0];
      if (!msg) throw new Error("Mensagem não encontrada.");
      const isAuthor = msg.senderId === me.id;
      const devInConversation =
        me.role === "dev" && (msg.senderId === me.id || msg.recipientId === me.id);
      if (!isAuthor && !devInConversation) {
        throw new Error("Só quem enviou pode apagar esta mensagem.");
      }
      await db.delete(schema.dmMessages).where(eq(schema.dmMessages.id, args.messageId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  listPosts: defineAction({
    description: "Lista as postagens da Comunidade, mais novas primeiro, com curtidas e contagem de comentários.",
    request: z.object({
      token: z.string().max(200),
      limit: z.number().int().positive().max(50).default(30),
      beforeId: z.number().int().positive().optional(),
    }),
    response: z.object({ posts: z.array(postEntry) }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const me = await requireUser(db, args.token);
      const rows = await db
        .select()
        .from(schema.posts)
        .where(args.beforeId ? lt(schema.posts.id, args.beforeId) : undefined)
        .orderBy(desc(schema.posts.id))
        .limit(args.limit);
      return { posts: await formatPosts(ctx, db, me.id, rows) };
    },
  }),

  createPost: defineAction({
    description: "Publica uma postagem na Comunidade, com texto e foto opcional.",
    request: z.object({
      token: z.string().max(200),
      text: z.string().trim().max(1000),
      ...photoFields,
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const me = await requireUser(db, args.token);
      assertTextAllowed(args.text);
      await moderateProfilePhoto(ctx, args.photoBase64, args.photoMime);
      const photoKey = await storePhoto(ctx, args.photoBase64, args.photoMime, "posts");
      if (!args.text && !photoKey) throw new Error("Escreva alguma coisa ou anexe uma foto pra postar.");
      const inserted = await db
        .insert(schema.posts)
        .values({ userId: me.id, text: args.text, imageBlobKey: photoKey, createdAt: new Date() })
        .returning({ id: schema.posts.id });
      const row = inserted[0];
      if (!row) throw new Error("Não foi possível publicar.");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  toggleLike: defineAction({
    description: "Curte ou descurte uma postagem da Comunidade.",
    request: z.object({ token: z.string().max(200), postId: z.number().int().positive() }),
    response: z.object({ liked: z.boolean(), likeCount: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const me = await requireUser(db, args.token);
      const existing = await db
        .select()
        .from(schema.likes)
        .where(and(eq(schema.likes.postId, args.postId), eq(schema.likes.userId, me.id)))
        .limit(1);
      let liked: boolean;
      if (existing[0]) {
        await db
          .delete(schema.likes)
          .where(and(eq(schema.likes.postId, args.postId), eq(schema.likes.userId, me.id)));
        liked = false;
      } else {
        await db.insert(schema.likes).values({ postId: args.postId, userId: me.id });
        liked = true;
      }
      const all = await db.select().from(schema.likes).where(eq(schema.likes.postId, args.postId));
      ctx.invalidateQueries();
      return { liked, likeCount: all.length };
    },
  }),

  listComments: defineAction({
    description: "Lista os comentários de uma postagem, mais antigos primeiro.",
    request: z.object({ token: z.string().max(200), postId: z.number().int().positive() }),
    response: z.object({
      comments: z.array(
        z.object({
          id: z.number(),
          text: z.string(),
          createdAt: z.string(),
          author: publicUser,
        }),
      ),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await requireUser(db, args.token);
      const rows = await db
        .select()
        .from(schema.comments)
        .where(eq(schema.comments.postId, args.postId))
        .orderBy(asc(schema.comments.id))
        .limit(200);
      const authorIds = [...new Set(rows.map((r) => r.userId))];
      const authors = authorIds.length
        ? await db.select().from(schema.users).where(inArray(schema.users.id, authorIds))
        : [];
      const authorMap = new Map(authors.map((a) => [a.id, a]));
      const comments = [];
      for (const r of rows) {
        const author = authorMap.get(r.userId);
        if (!author) continue;
        comments.push({
          id: r.id,
          text: r.text,
          createdAt: r.createdAt.toISOString(),
          author: await toPublicUser(ctx, db, author),
        });
      }
      return { comments };
    },
  }),

  addComment: defineAction({
    description: "Comenta numa postagem da Comunidade.",
    request: z.object({
      token: z.string().max(200),
      postId: z.number().int().positive(),
      text: z.string().trim().min(1, "Escreva o comentário antes de enviar.").max(500),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const me = await requireUser(db, args.token);
      assertTextAllowed(args.text);
      const inserted = await db
        .insert(schema.comments)
        .values({ postId: args.postId, userId: me.id, text: args.text, createdAt: new Date() })
        .returning({ id: schema.comments.id });
      const row = inserted[0];
      if (!row) throw new Error("Não foi possível comentar.");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  deletePost: defineAction({
    description: "Apaga uma postagem: só o autor ou o desenvolvedor (moderação) pode apagar.",
    request: z.object({ token: z.string().max(200), postId: z.number().int().positive() }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const db = ctx.db<typeof schema>();
      const me = await requireUser(db, args.token);
      const rows = await db.select().from(schema.posts).where(eq(schema.posts.id, args.postId)).limit(1);
      const post = rows[0];
      if (!post) throw new Error("Postagem não encontrada.");
      if (post.userId !== me.id && me.role !== "dev") {
        throw new Error("Só o autor ou o desenvolvedor pode apagar esta postagem.");
      }
      await db.delete(schema.comments).where(eq(schema.comments.postId, args.postId));
      await db.delete(schema.likes).where(eq(schema.likes.postId, args.postId));
      await db.delete(schema.posts).where(eq(schema.posts.id, args.postId));
      if (post.imageBlobKey) await ctx.blobs.delete(post.imageBlobKey);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteComment: defineAction({
    description: "Apaga um comentário: só o autor ou o desenvolvedor (moderação) pode apagar.",
    request: z.object({ token: z.string().max(200), commentId: z.number().int().positive() }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const db = ctx.db<typeof schema>();
      const me = await requireUser(db, args.token);
      const rows = await db
        .select()
        .from(schema.comments)
        .where(eq(schema.comments.id, args.commentId))
        .limit(1);
      const comment = rows[0];
      if (!comment) throw new Error("Comentário não encontrado.");
      if (comment.userId !== me.id && me.role !== "dev") {
        throw new Error("Só o autor ou o desenvolvedor pode apagar este comentário.");
      }
      await db.delete(schema.comments).where(eq(schema.comments.id, args.commentId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  listChat: defineAction({
    description: "Lista as mensagens do chat dos treinadores (últimas 80, ou as novas depois de um id).",
    request: z.object({
      token: z.string().max(200),
      afterId: z.number().int().nonnegative().default(0),
    }),
    response: z.object({
      messages: z.array(
        z.object({
          id: z.number(),
          text: z.string(),
          createdAt: z.string(),
          author: publicUser,
        }),
      ),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await requireUser(db, args.token);
      let rows;
      if (args.afterId > 0) {
        rows = await db
          .select()
          .from(schema.chatMessages)
          .where(gt(schema.chatMessages.id, args.afterId))
          .orderBy(asc(schema.chatMessages.id))
          .limit(200);
      } else {
        const latest = await db
          .select()
          .from(schema.chatMessages)
          .orderBy(desc(schema.chatMessages.id))
          .limit(80);
        rows = latest.reverse();
      }
      const authorIds = [...new Set(rows.map((r) => r.userId))];
      const authors = authorIds.length
        ? await db.select().from(schema.users).where(inArray(schema.users.id, authorIds))
        : [];
      const authorMap = new Map(authors.map((a) => [a.id, a]));
      const messages = [];
      for (const r of rows) {
        const author = authorMap.get(r.userId);
        if (!author) continue;
        messages.push({
          id: r.id,
          text: r.text,
          createdAt: r.createdAt.toISOString(),
          author: await toPublicUser(ctx, db, author),
        });
      }
      return { messages };
    },
  }),

  sendChat: defineAction({
    description: "Envia uma mensagem no chat dos treinadores.",
    request: z.object({
      token: z.string().max(200),
      text: z.string().trim().min(1, "Escreva a mensagem antes de enviar.").max(500),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const me = await requireUser(db, args.token);
      assertTextAllowed(args.text);
      const inserted = await db
        .insert(schema.chatMessages)
        .values({ userId: me.id, text: args.text, createdAt: new Date() })
        .returning({ id: schema.chatMessages.id });
      const row = inserted[0];
      if (!row) throw new Error("Não foi possível enviar a mensagem.");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  deleteChatMessage: defineAction({
    description: "Apaga uma mensagem do chat: só o autor ou o desenvolvedor (moderação) pode apagar.",
    request: z.object({ token: z.string().max(200), messageId: z.number().int().positive() }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const db = ctx.db<typeof schema>();
      const me = await requireUser(db, args.token);
      const rows = await db
        .select()
        .from(schema.chatMessages)
        .where(eq(schema.chatMessages.id, args.messageId))
        .limit(1);
      const msg = rows[0];
      if (!msg) throw new Error("Mensagem não encontrada.");
      if (msg.userId !== me.id && me.role !== "dev") {
        throw new Error("Só o autor ou o desenvolvedor pode apagar esta mensagem.");
      }
      await db.delete(schema.chatMessages).where(eq(schema.chatMessages.id, args.messageId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  getPokedex: defineAction({
    description: "Lista os Pokémon de uma geração (1 a 9) ou das formas e variantes (geração 10 na interface), vindos da PokéAPI.",
    request: z.object({ gen: z.number().int().min(1).max(10) }),
    response: z.object({
      total: z.number(),
      entries: z.array(z.object({ id: z.number(), name: z.string() })),
    }),
    async handler(_ctx, args) {
      const all = await loadDexList();
      const ranges: Record<number, [number, number]> = {
        1: [1, 151],
        2: [152, 251],
        3: [252, 386],
        4: [387, 493],
        5: [494, 649],
        6: [650, 721],
        7: [722, 809],
        8: [810, 905],
        9: [906, 1025],
      };
      if (args.gen === 10) {
        return { total: all.length, entries: all.filter((e) => e.id > 1025) };
      }
      const range = ranges[args.gen] ?? [1, 151];
      return {
        total: all.length,
        entries: all.filter((e) => e.id >= range[0] && e.id <= range[1]),
      };
    },
  }),

  getPokemon: defineAction({
    description: "Detalhes completos de um Pokémon na PokéAPI: tipos, fraquezas e resistências, atributos, habilidades com efeito, descrição, dados da espécie (geração, captura, ovos, gênero), linha evolutiva, golpes, formas, itens e onde encontrar.",
    request: z.object({ id: z.number().int().positive() }),
    response: pokemonDetailResponse,
    async handler(_ctx, args): Promise<PokemonDetailData> {
      const cached = pokemonCache.get(args.id);
      if (cached && Date.now() - cached.at < 1000 * 60 * 60 * 6) return cached.data;

      const [pRes, sRes, eRes] = await Promise.all([
        fetch(`https://pokeapi.co/api/v2/pokemon/${args.id}`),
        fetch(`https://pokeapi.co/api/v2/pokemon-species/${args.id}`),
        fetch(`https://pokeapi.co/api/v2/pokemon/${args.id}/encounters`),
      ]);
      if (!pRes.ok) throw new Error("Pokémon não encontrado na PokéAPI.");
      const p = (await pRes.json()) as {
        name: string;
        height: number;
        weight: number;
        base_experience: number | null;
        types: { type: { name: string } }[];
        stats: { base_stat: number; stat: { name: string } }[];
        abilities: { is_hidden: boolean; ability: { name: string; url: string } }[];
        held_items: { item: { name: string } }[];
        moves: {
          move: { name: string };
          version_group_details: {
            level_learned_at: number;
            move_learn_method: { name: string };
          }[];
        }[];
      };

      type SpeciesRaw = {
        flavor_text_entries: { flavor_text: string; language: { name: string } }[];
        genera: { genus: string; language: { name: string } }[];
        generation: { name: string } | null;
        capture_rate: number | null;
        base_happiness: number | null;
        growth_rate: { name: string } | null;
        egg_groups: { name: string }[];
        gender_rate: number;
        hatch_counter: number;
        is_legendary: boolean;
        is_mythical: boolean;
        is_baby: boolean;
        habitat: { name: string } | null;
        color: { name: string } | null;
        evolution_chain: { url: string } | null;
        varieties: { is_default: boolean; pokemon: { name: string; url: string } }[];
      };
      let s: SpeciesRaw | null = null;
      if (sRes.ok) s = (await sRes.json()) as SpeciesRaw;

      let flavor = "";
      let genus = "";
      if (s) {
        const entry =
          s.flavor_text_entries.find((f) => f.language.name === "pt-BR") ??
          s.flavor_text_entries.find((f) => f.language.name === "pt") ??
          s.flavor_text_entries.find((f) => f.language.name === "en");
        flavor = (entry?.flavor_text ?? "").replace(/[\n\f]/g, " ");
        const g =
          s.genera.find((x) => x.language.name === "pt-BR") ??
          s.genera.find((x) => x.language.name === "en");
        genus = g?.genus ?? "";
      }

      let locations: string[] = [];
      if (eRes.ok) {
        const enc = (await eRes.json()) as { location_area: { name: string } }[];
        locations = [...new Set(enc.map((e) => e.location_area.name))].slice(0, 20);
      }

      // Buscas complementares em paralelo: tipos (fraquezas), habilidades
      // (efeito), cadeia evolutiva.
      const [typeJsons, abilityEffects, evolution] = await Promise.all([
        Promise.all(
          p.types.map(async (t) => {
            try {
              const r = await fetch(`https://pokeapi.co/api/v2/type/${t.type.name}`);
              if (!r.ok) return null;
              return (await r.json()) as {
                damage_relations: {
                  double_damage_from: { name: string }[];
                  half_damage_from: { name: string }[];
                  no_damage_from: { name: string }[];
                };
              };
            } catch {
              return null;
            }
          }),
        ),
        Promise.all(
          p.abilities.map(async (a) => {
            try {
              const r = await fetch(a.ability.url);
              if (!r.ok) return "";
              const j = (await r.json()) as {
                effect_entries: { short_effect: string; language: { name: string } }[];
              };
              const e =
                j.effect_entries.find((x) => x.language.name === "pt-BR") ??
                j.effect_entries.find((x) => x.language.name === "pt") ??
                j.effect_entries.find((x) => x.language.name === "en");
              return e?.short_effect ?? "";
            } catch {
              return "";
            }
          }),
        ),
        (async (): Promise<PokemonDetailData["evolution"]> => {
          if (!s?.evolution_chain?.url) return [];
          try {
            const r = await fetch(s.evolution_chain.url);
            if (!r.ok) return [];
            const j = (await r.json()) as { chain: EvoNodeRaw };
            const out: PokemonDetailData["evolution"] = [];
            flattenEvolution(j.chain, 0, out);
            return out;
          } catch {
            return [];
          }
        })(),
      ]);

      const mult = new Map<string, number>(ALL_TYPES.map((t) => [t, 1]));
      for (const tj of typeJsons) {
        if (!tj) continue;
        for (const d of tj.damage_relations.double_damage_from) mult.set(d.name, (mult.get(d.name) ?? 1) * 2);
        for (const d of tj.damage_relations.half_damage_from) mult.set(d.name, (mult.get(d.name) ?? 1) * 0.5);
        for (const d of tj.damage_relations.no_damage_from) mult.set(d.name, 0);
      }
      const effectiveness = ALL_TYPES
        .map((t) => ({ type: t, multiplier: mult.get(t) ?? 1 }))
        .filter((e) => e.multiplier !== 1)
        .sort((a, b) => b.multiplier - a.multiplier);

      const moves = p.moves
        .map((m) => {
          const details = m.version_group_details;
          const levelUps = details.filter((d) => d.move_learn_method.name === "level-up");
          if (levelUps.length > 0) {
            return {
              name: m.move.name,
              method: "level-up",
              level: Math.max(...levelUps.map((d) => d.level_learned_at)),
            };
          }
          const method =
            details.find((d) => d.move_learn_method.name === "machine")?.move_learn_method.name ??
            details.find((d) => d.move_learn_method.name === "egg")?.move_learn_method.name ??
            details.find((d) => d.move_learn_method.name === "tutor")?.move_learn_method.name ??
            details[0]?.move_learn_method.name ??
            "other";
          return { name: m.move.name, method, level: 0 };
        })
        .sort((a, b) => {
          if (a.method === "level-up" && b.method === "level-up") return a.level - b.level;
          if (a.method === "level-up") return -1;
          if (b.method === "level-up") return 1;
          return a.name.localeCompare(b.name);
        });

      const varieties = (s?.varieties ?? [])
        .map((v) => {
          const m = /pokemon\/(\d+)\//.exec(v.pokemon.url);
          return { id: m ? Number(m[1]) : 0, name: v.pokemon.name, isDefault: v.is_default };
        })
        .filter((v) => v.id > 0);

      const data: PokemonDetailData = {
        id: args.id,
        name: p.name,
        types: p.types.map((t) => t.type.name),
        stats: p.stats.map((st) => ({ name: st.stat.name, value: st.base_stat })),
        abilities: p.abilities.map((a, i) => ({
          name: a.ability.name,
          hidden: a.is_hidden,
          effect: abilityEffects[i] ?? "",
        })),
        heightM: p.height / 10,
        weightKg: p.weight / 10,
        baseExperience: p.base_experience ?? 0,
        flavor,
        genus,
        locations,
        generation: s?.generation?.name ?? "",
        captureRate: s?.capture_rate ?? null,
        baseHappiness: s?.base_happiness ?? null,
        growthRate: s?.growth_rate?.name ?? "",
        eggGroups: (s?.egg_groups ?? []).map((g) => g.name),
        genderRate: s?.gender_rate ?? -1,
        hatchCounter: s?.hatch_counter ?? 0,
        isLegendary: s?.is_legendary ?? false,
        isMythical: s?.is_mythical ?? false,
        isBaby: s?.is_baby ?? false,
        habitat: s?.habitat?.name ?? "",
        color: s?.color?.name ?? "",
        heldItems: [...new Set(p.held_items.map((h) => h.item.name))],
        effectiveness,
        evolution,
        moves,
        varieties,
      };
      pokemonCache.set(args.id, { at: Date.now(), data });
      return data;
    },
  }),

  reportContent: defineAction({
    description: "Denuncia foto de perfil, nome de usuário ou outro conteúdo que quebre as regras do clube (nudez, conteúdo ofensivo, ódio, nazismo, racismo). Pode ser usado sem login na tela de criação e logado no perfil.",
    request: z.object({
      token: z.string().max(200).optional(),
      targetUsername: z.string().trim().min(1, "Informe o nome de usuário denunciado.").max(40),
      contentType: z.enum(["foto_perfil", "nome_usuario", "outro"]),
      reason: z.enum(["nudez", "conteudo_ofensivo", "discurso_de_odio", "apologia_nazismo", "racismo", "outro"]),
      details: z.string().trim().max(600).optional(),
    }),
    response: z.object({ ok: z.literal(true), id: z.number() }),
    async handler(ctx, args): Promise<{ ok: true; id: number }> {
      const db = ctx.db<typeof schema>();
      let reporterId: number | null = null;
      if (args.token) {
        const reporter = await userForToken(db, args.token);
        if (reporter) reporterId = reporter.id;
      }
      const targetRows = await db
        .select()
        .from(schema.users)
        .where(eq(schema.users.username, args.targetUsername.trim()))
        .limit(1);
      const target = targetRows[0];
      const inserted = await db
        .insert(schema.contentReports)
        .values({
          reporterId,
          targetUserId: target ? target.id : null,
          targetUsername: args.targetUsername.trim(),
          contentType: args.contentType,
          reason: args.reason,
          details: (args.details ?? "").trim(),
          status: "pendente",
          createdAt: new Date(),
        })
        .returning({ id: schema.contentReports.id });
      const row = inserted[0];
      if (!row) throw new Error("Não foi possível enviar a denúncia. Tente de novo.");
      ctx.invalidateQueries();
      return { ok: true, id: row.id };
    },
  }),

  listReports: defineAction({
    description: "Lista as denúncias de conteúdo recebidas (só o desenvolvedor Neo pode ver).",
    request: z.object({ token: z.string().max(200) }),
    response: z.object({
      reports: z.array(
        z.object({
          id: z.number(),
          targetUsername: z.string(),
          targetUserId: z.number().nullable(),
          contentType: z.string(),
          reason: z.string(),
          details: z.string(),
          status: z.string(),
          createdAt: z.string(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const me = await requireUser(db, args.token);
      if (me.role !== "dev") throw new Error("Só o desenvolvedor pode ver as denúncias.");
      const rows = await db
        .select()
        .from(schema.contentReports)
        .orderBy(desc(schema.contentReports.id))
        .limit(100);
      return {
        reports: rows.map((r) => ({
          id: r.id,
          targetUsername: r.targetUsername,
          targetUserId: r.targetUserId ?? null,
          contentType: r.contentType,
          reason: r.reason,
          details: r.details,
          status: r.status,
          createdAt: r.createdAt.toISOString(),
        })),
      };
    },
  }),

  resolveReport: defineAction({
    description: "O desenvolvedor marca uma denúncia como resolvida e, se pedido, remove a foto denunciada ou bane a conta denunciada.",
    request: z.object({
      token: z.string().max(200),
      reportId: z.number().int().positive(),
      action: z.enum(["marcar_resolvida", "remover_foto", "banir_conta"]),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const db = ctx.db<typeof schema>();
      const me = await requireUser(db, args.token);
      if (me.role !== "dev") throw new Error("Só o desenvolvedor pode resolver denúncias.");
      const rows = await db
        .select()
        .from(schema.contentReports)
        .where(eq(schema.contentReports.id, args.reportId))
        .limit(1);
      const report = rows[0];
      if (!report) throw new Error("Denúncia não encontrada.");
      if (report.targetUserId && args.action === "remover_foto") {
        const targetRows = await db.select().from(schema.users).where(eq(schema.users.id, report.targetUserId)).limit(1);
        const target = targetRows[0];
        if (target && target.avatar.startsWith("blob:")) {
          await ctx.blobs.delete(target.avatar.slice(5)).catch(() => undefined);
        }
        if (target) {
          await db.update(schema.users).set({ avatar: "🔥" }).where(eq(schema.users.id, target.id));
        }
      }
      if (report.targetUserId && args.action === "banir_conta") {
        const targetRows = await db.select().from(schema.users).where(eq(schema.users.id, report.targetUserId)).limit(1);
        const target = targetRows[0];
        if (target && target.avatar.startsWith("blob:")) {
          await ctx.blobs.delete(target.avatar.slice(5)).catch(() => undefined);
        }
        await db.delete(schema.sessions).where(eq(schema.sessions.userId, report.targetUserId));
        await db.delete(schema.users).where(eq(schema.users.id, report.targetUserId));
      }
      await db
        .update(schema.contentReports)
        .set({ status: "resolvida" })
        .where(eq(schema.contentReports.id, args.reportId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  listTradeOffers: defineAction({
    description: "Lista o quadro de trocas (sem chat): ofertas com o Pokémon que cada treinador quer, o que ele tem pra oferecer, a plataforma preferida e os códigos de amigo do autor. Busca opcional por nome do Pokémon ou do treinador; por padrão só as ofertas abertas, com as do próprio usuário sempre visíveis.",
    request: z.object({
      token: z.string().max(200),
      search: z.string().trim().max(60).optional(),
      includeClosed: z.boolean().default(false),
      limit: z.number().int().positive().max(100).default(60),
    }),
    response: z.object({ offers: z.array(tradeOfferEntry), openCount: z.number(), myOpenCount: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const me = await requireUser(db, args.token);
      const rows = await db
        .select()
        .from(schema.tradeOffers)
        .orderBy(desc(schema.tradeOffers.id))
        .limit(300);
      const openCount = rows.filter((r) => r.status === "aberta").length;
      const myOpenCount = rows.filter((r) => r.status === "aberta" && r.userId === me.id).length;
      let visible = rows.filter((r) => r.status === "aberta" || r.userId === me.id || args.includeClosed);
      const q = normalizeTradeSearch(args.search ?? "");
      if (q) {
        const authorIds = [...new Set(visible.map((r) => r.userId))];
        const authors = authorIds.length
          ? await db.select().from(schema.users).where(inArray(schema.users.id, authorIds))
          : [];
        const nameById = new Map(authors.map((a) => [a.id, a.username]));
        visible = visible.filter((r) => {
          const hay = [
            normalizeTradeSearch(r.wantPokemonName),
            normalizeTradeSearch(r.havePokemonName),
            normalizeTradeSearch(nameById.get(r.userId) ?? ""),
            String(r.wantPokemonId),
            String(r.havePokemonId),
          ];
          return hay.some((h) => h.includes(q));
        });
      }
      const page = visible.slice(0, args.limit);
      return { offers: await formatTradeOffers(ctx, db, me.id, page), openCount, myOpenCount };
    },
  }),

  createTradeOffer: defineAction({
    description: "Publica uma oferta no quadro de trocas: o Pokémon que o treinador quer receber, o que ele tem pra oferecer em troca, a plataforma preferida (HOME, Switch, Champions, 3DS, TCG Pocket ou qualquer uma) e um recado curto opcional. O contato é pelos códigos de amigo do perfil — sem chat.",
    request: z.object({
      token: z.string().max(200),
      wantPokemonId: z.number().int().positive().max(100000),
      wantPokemonName: z.string().trim().min(1, "Escolha o Pokémon que você quer.").max(60),
      havePokemonId: z.number().int().positive().max(100000),
      havePokemonName: z.string().trim().min(1, "Escolha o Pokémon que você tem pra oferecer.").max(60),
      platform: z.enum(TRADE_PLATFORMS).default("qualquer"),
      note: z.string().trim().max(280).optional(),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const me = await requireUser(db, args.token);
      assertTextAllowed(args.wantPokemonName);
      assertTextAllowed(args.havePokemonName);
      const note = (args.note ?? "").trim();
      if (note) assertTextAllowed(note);
      if (args.wantPokemonId === args.havePokemonId) {
        throw new Error("O Pokémon que você quer e o que você oferece são o mesmo. Escolha dois Pokémon diferentes pra troca fazer sentido.");
      }
      const mine = await db
        .select()
        .from(schema.tradeOffers)
        .where(and(eq(schema.tradeOffers.userId, me.id), eq(schema.tradeOffers.status, "aberta")));
      if (mine.length >= 10) {
        throw new Error("Você já tem 10 ofertas abertas no quadro. Conclua ou cancele uma delas antes de publicar outra.");
      }
      const inserted = await db
        .insert(schema.tradeOffers)
        .values({
          userId: me.id,
          wantPokemonId: args.wantPokemonId,
          wantPokemonName: args.wantPokemonName,
          havePokemonId: args.havePokemonId,
          havePokemonName: args.havePokemonName,
          platform: args.platform,
          note,
          status: "aberta",
          createdAt: new Date(),
        })
        .returning({ id: schema.tradeOffers.id });
      const row = inserted[0];
      if (!row) throw new Error("Não foi possível publicar a oferta. Tente de novo.");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  setTradeOfferStatus: defineAction({
    description: "Muda o status de uma oferta do quadro de trocas (aberta, concluída ou cancelada): só o autor da oferta ou o desenvolvedor.",
    request: z.object({
      token: z.string().max(200),
      offerId: z.number().int().positive(),
      status: z.enum(["aberta", "concluida", "cancelada"]),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const db = ctx.db<typeof schema>();
      const me = await requireUser(db, args.token);
      const rows = await db
        .select()
        .from(schema.tradeOffers)
        .where(eq(schema.tradeOffers.id, args.offerId))
        .limit(1);
      const offer = rows[0];
      if (!offer) throw new Error("Oferta não encontrada.");
      if (offer.userId !== me.id && me.role !== "dev") {
        throw new Error("Só quem publicou a oferta pode mudar o status dela.");
      }
      await db
        .update(schema.tradeOffers)
        .set({ status: args.status })
        .where(eq(schema.tradeOffers.id, args.offerId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteTradeOffer: defineAction({
    description: "Apaga uma oferta do quadro de trocas: só o autor da oferta ou o desenvolvedor (moderação).",
    request: z.object({ token: z.string().max(200), offerId: z.number().int().positive() }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const db = ctx.db<typeof schema>();
      const me = await requireUser(db, args.token);
      const rows = await db
        .select()
        .from(schema.tradeOffers)
        .where(eq(schema.tradeOffers.id, args.offerId))
        .limit(1);
      const offer = rows[0];
      if (!offer) throw new Error("Oferta não encontrada.");
      if (offer.userId !== me.id && me.role !== "dev") {
        throw new Error("Só quem publicou a oferta pode apagá-la.");
      }
      await db.delete(schema.tradeOffers).where(eq(schema.tradeOffers.id, args.offerId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  getTcgPocketSets: defineAction({
    description: "Lista TODAS as coleções (expansões) do Pokémon TCG Pocket do catálogo do Pokémon GO Hub (27 coleções, da mais nova pra mais antiga): nome oficial e em português quando há, logo oficial, data de lançamento e quantas cartas tem cada uma (numeradas e total com as secretas/especiais). As coleções que a TCGdex cobre vêm dela; as 12 mais novas, que só o GO Hub tem, vêm do Serebii (a fonte que o próprio GO Hub importa).",
    request: z.object({}),
    response: z.object({
      sets: z.array(
        z.object({
          id: z.string(), name: z.string(), namePt: z.string(), logo: z.string(),
          releaseDate: z.string(), official: z.number(), total: z.number(), source: z.string(),
        }),
      ),
      totalCards: z.number(),
    }),
    async handler() {
      return await loadTcgSets();
    },
  }),

  getTcgPocketSet: defineAction({
    description: "Detalhe de uma coleção do Pokémon TCG Pocket: todas as cartas dela (número, nome oficial, foto oficial e RARIDADE de cada uma — incluindo as especiais Coroa dourada, imersivas de 3 estrelas e shiny, que ficam depois das numeradas), pacotes (boosters), data de lançamento e contagens. Uma coleção por vez, pra aba de cartas carregar leve.",
    request: z.object({ setId: z.string().trim().min(1).max(10) }),
    response: z.object({
      id: z.string(), name: z.string(), namePt: z.string(), logo: z.string(),
      releaseDate: z.string(), official: z.number(), total: z.number(),
      boosters: z.array(z.string()), source: z.string(),
      cards: z.array(z.object({
        id: z.string(), localId: z.string(), name: z.string(),
        image: z.string(), imageFull: z.string(), rarity: z.string(),
      })),
    }),
    async handler(_ctx, args) {
      return await loadTcgSet(args.setId);
    },
  }),

  getTcgPocketCard: defineAction({
    description: "Detalhe completo de uma carta do Pokémon TCG Pocket: foto oficial em alta, raridade, se é trocável no jogo e o custo em Pó Brilhante da troca, HP, tipos, estágio, ataques, habilidade, fraqueza, recuo, ilustrador e descrição. Cartas das coleções da TCGdex vêm dela; cartas das 12 coleções mais novas (só GO Hub) vêm do Serebii.",
    request: z.object({ cardId: z.string().trim().min(1).max(20) }),
    response: tcgCardDetailResponse,
    async handler(_ctx, args): Promise<TcgCardDetailData> {
      return await loadTcgCard(args.cardId);
    },
  }),

  listTcgCardTrades: defineAction({
    description: "Lista o quadro de trocas de CARTAS do Pokémon TCG Pocket (repartição própria, sem chat): a carta que cada treinador quer, a que ele tem pra trocar e quantas cópias tem, sempre da mesma raridade. O contato é pelo ID de amigo do TCG Pocket do perfil do autor. Busca opcional por carta, coleção ou treinador.",
    request: z.object({
      token: z.string().max(200),
      search: z.string().trim().max(60).optional(),
      includeClosed: z.boolean().default(false),
      limit: z.number().int().positive().max(100).default(60),
    }),
    response: z.object({ offers: z.array(tcgCardTradeEntry), openCount: z.number(), myOpenCount: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const me = await requireUser(db, args.token);
      const rows = await db
        .select()
        .from(schema.tcgCardTrades)
        .orderBy(desc(schema.tcgCardTrades.id))
        .limit(300);
      const openCount = rows.filter((r) => r.status === "aberta").length;
      const myOpenCount = rows.filter((r) => r.status === "aberta" && r.userId === me.id).length;
      let visible = rows.filter((r) => r.status === "aberta" || r.userId === me.id || args.includeClosed);
      const q = normalizeTradeSearch(args.search ?? "");
      if (q) {
        const authorIds = [...new Set(visible.map((r) => r.userId))];
        const authors = authorIds.length
          ? await db.select().from(schema.users).where(inArray(schema.users.id, authorIds))
          : [];
        const nameById = new Map(authors.map((a) => [a.id, a.username]));
        visible = visible.filter((r) => {
          const hay = [
            normalizeTradeSearch(r.wantCardName),
            normalizeTradeSearch(r.haveCardName),
            normalizeTradeSearch(r.wantSetName),
            normalizeTradeSearch(r.haveSetName),
            normalizeTradeSearch(nameById.get(r.userId) ?? ""),
            r.wantCardId.toLowerCase(),
            r.haveCardId.toLowerCase(),
          ];
          return hay.some((h) => h.includes(q));
        });
      }
      const page = visible.slice(0, args.limit);
      return { offers: await formatTcgCardTrades(ctx, db, me.id, page), openCount, myOpenCount };
    },
  }),

  createTcgCardTrade: defineAction({
    description: "Publica uma oferta no quadro de trocas de cartas do TCG Pocket: a carta que o treinador quer, a que ele tem pra trocar e quantas cópias tem dela. O servidor confere na TCGdex as regras do jogo: as duas cartas precisam existir, ser trocáveis (promo, 3 estrelas imersiva e Coroa não trocam) e ter exatamente a mesma raridade.",
    request: z.object({
      token: z.string().max(200),
      wantCardId: z.string().trim().min(1).max(20),
      haveCardId: z.string().trim().min(1).max(20),
      haveCopies: z.number().int().min(1, "Diga quantas cópias você tem pra trocar (pelo menos 1).").max(999),
      note: z.string().trim().max(280).optional(),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const me = await requireUser(db, args.token);
      const note = (args.note ?? "").trim();
      if (note) assertTextAllowed(note);
      if (args.wantCardId === args.haveCardId) {
        throw new Error("A carta que você quer e a que você oferece são a mesma. Escolha duas cartas diferentes pra troca fazer sentido.");
      }
      let want: TcgCardDetailData;
      let have: TcgCardDetailData;
      try {
        [want, have] = await Promise.all([loadTcgCard(args.wantCardId), loadTcgCard(args.haveCardId)]);
      } catch {
        throw new Error("Não encontrei uma dessas cartas no catálogo do TCG Pocket. Escolha as cartas pela lista do catálogo.");
      }
      if (!want.tradable) {
        throw new Error(`A carta que você quer (${want.name}) não pode ser trocada no TCG Pocket: cartas promocionais, imersivas de 3 estrelas e Coroa nunca entram em troca.`);
      }
      if (!have.tradable) {
        throw new Error(`A carta que você oferece (${have.name}) não pode ser trocada no TCG Pocket: cartas promocionais, imersivas de 3 estrelas e Coroa nunca entram em troca.`);
      }
      if (want.rarity !== have.rarity) {
        throw new Error(`No TCG Pocket só dá pra trocar carta da MESMA raridade: ${want.name} é ${want.rarityName} e ${have.name} é ${have.rarityName}. Escolha as duas da mesma raridade.`);
      }
      const mine = await db
        .select()
        .from(schema.tcgCardTrades)
        .where(and(eq(schema.tcgCardTrades.userId, me.id), eq(schema.tcgCardTrades.status, "aberta")));
      if (mine.length >= 10) {
        throw new Error("Você já tem 10 ofertas de cartas abertas no quadro. Conclua ou cancele uma delas antes de publicar outra.");
      }
      const inserted = await db
        .insert(schema.tcgCardTrades)
        .values({
          userId: me.id,
          wantCardId: want.id,
          wantCardName: want.name,
          wantSetId: want.setId,
          wantSetName: want.setName,
          wantRarity: want.rarity,
          haveCardId: have.id,
          haveCardName: have.name,
          haveSetId: have.setId,
          haveSetName: have.setName,
          haveRarity: have.rarity,
          haveCopies: args.haveCopies,
          note,
          status: "aberta",
          createdAt: new Date(),
        })
        .returning({ id: schema.tcgCardTrades.id });
      const row = inserted[0];
      if (!row) throw new Error("Não foi possível publicar a oferta. Tente de novo.");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  setTcgCardTradeStatus: defineAction({
    description: "Muda o status de uma oferta do quadro de trocas de cartas do TCG Pocket (aberta, concluída ou cancelada): só o autor da oferta ou o desenvolvedor.",
    request: z.object({
      token: z.string().max(200),
      offerId: z.number().int().positive(),
      status: z.enum(["aberta", "concluida", "cancelada"]),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const db = ctx.db<typeof schema>();
      const me = await requireUser(db, args.token);
      const rows = await db
        .select()
        .from(schema.tcgCardTrades)
        .where(eq(schema.tcgCardTrades.id, args.offerId))
        .limit(1);
      const offer = rows[0];
      if (!offer) throw new Error("Oferta não encontrada.");
      if (offer.userId !== me.id && me.role !== "dev") {
        throw new Error("Só quem publicou a oferta pode mudar o status dela.");
      }
      await db
        .update(schema.tcgCardTrades)
        .set({ status: args.status })
        .where(eq(schema.tcgCardTrades.id, args.offerId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteTcgCardTrade: defineAction({
    description: "Apaga uma oferta do quadro de trocas de cartas do TCG Pocket: só o autor da oferta ou o desenvolvedor (moderação).",
    request: z.object({ token: z.string().max(200), offerId: z.number().int().positive() }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const db = ctx.db<typeof schema>();
      const me = await requireUser(db, args.token);
      const rows = await db
        .select()
        .from(schema.tcgCardTrades)
        .where(eq(schema.tcgCardTrades.id, args.offerId))
        .limit(1);
      const offer = rows[0];
      if (!offer) throw new Error("Oferta não encontrada.");
      if (offer.userId !== me.id && me.role !== "dev") {
        throw new Error("Só quem publicou a oferta pode apagá-la.");
      }
      await db.delete(schema.tcgCardTrades).where(eq(schema.tcgCardTrades.id, args.offerId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  getNews: defineAction({
    description: "Busca as notícias mais recentes só de Pokémon e derivados (jogos, anime, TCG, Champions, Pokopia, Legends, GO) e de fangames e rom hacks, em português; matérias de outros assuntos são filtradas fora.",
    request: z.object({}),
    response: z.object({
      items: z.array(
        z.object({ title: z.string(), url: z.string(), source: z.string(), date: z.string() }),
      ),
    }),
    async handler() {
      const items = await loadNews();
      return { items };
    },
  }),

  promoteFarytToMaster: defineAction({
    description: "Promove o usuário de teste Faryt a Mestre de fidelidade: ajusta a data de criação da conta dele para 19 meses atrás, garantindo as 4 ribbons (Treinador, Líder de Ginásio, Campeão da Liga e Mestre) e o título de Mestre abaixo do nome no perfil.",
    request: z.object({}),
    response: z.object({
      ok: z.boolean(),
      found: z.boolean(),
      username: z.string(),
      loyaltyTitle: z.string(),
      loyaltyMonths: z.number(),
      ribbons: z.number(),
    }),
    async handler(ctx): Promise<{ ok: boolean; found: boolean; username: string; loyaltyTitle: string; loyaltyMonths: number; ribbons: number }> {
      const db = ctx.db<typeof schema>();
      const all = await db.select().from(schema.users);
      const target = all.find((u) => u.username.toLowerCase() === "faryt");
      if (!target) {
        return { ok: true, found: false, username: "", loyaltyTitle: "", loyaltyMonths: 0, ribbons: 0 };
      }
      const now = new Date();
      const months = fullMonthsSince(target.createdAt, now);
      let createdAt = target.createdAt;
      if (months < 18) {
        const backdated = new Date(now.getTime());
        backdated.setMonth(backdated.getMonth() - 19);
        await db.update(schema.users).set({ createdAt: backdated }).where(eq(schema.users.id, target.id));
        createdAt = backdated;
      }
      const showcase = await showcaseFor(db, target.id);
      const loyalty = computeLoyalty(createdAt, showcase.favoriteType);
      ctx.invalidateQueries();
      return {
        ok: true,
        found: true,
        username: target.username,
        loyaltyTitle: loyalty.loyaltyTitle,
        loyaltyMonths: loyalty.loyaltyMonths,
        ribbons: loyalty.loyaltyRibbons.length,
      };
    },
  }),

  grantDeveloperRibbon: defineAction({
    description: "Concede o cargo de dev ao Neo e ao Faryt: com o cargo, os dois exibem a ribbon especial de Desenvolvedor (verde e dourada) junto às ribbons de fidelidade no perfil e na vitrine.",
    request: z.object({}),
    response: z.object({
      ok: z.boolean(),
      updated: z.array(z.string()),
      alreadyDev: z.array(z.string()),
      missing: z.array(z.string()),
    }),
    async handler(ctx): Promise<{ ok: boolean; updated: string[]; alreadyDev: string[]; missing: string[] }> {
      const db = ctx.db<typeof schema>();
      const all = await db.select().from(schema.users);
      const updated: string[] = [];
      const alreadyDev: string[] = [];
      const missing: string[] = [];
      for (const name of DEV_RIBBON_USERNAMES) {
        const target = all.find((u) => u.username.toLowerCase() === name);
        if (!target) {
          missing.push(name);
          continue;
        }
        if (target.role === "dev") {
          alreadyDev.push(target.username);
          continue;
        }
        await db.update(schema.users).set({ role: "dev" }).where(eq(schema.users.id, target.id));
        updated.push(target.username);
      }
      if (updated.length > 0) ctx.invalidateQueries();
      return { ok: true, updated, alreadyDev, missing };
    },
  }),
} satisfies ActionsModule;
