import { integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  username: text("username").notNull().unique(),
  passHash: text("pass_hash").notNull(),
  salt: text("salt").notNull(),
  avatar: text("avatar").notNull().default("🔥"),
  role: text("role", { enum: ["trainer", "dev"] }).notNull().default("trainer"),
  switchCode: text("switch_code"),
  dsCode: text("ds_code"),
  homeId: text("home_id"),
  championsId: text("champions_id"),
  tcgPocketId: text("tcg_pocket_id"),
  lastSeenAt: integer("last_seen_at", { mode: "timestamp_ms" }),
  presenceHidden: integer("presence_hidden").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
});

// Vitrine pública do treinador (estilo Steam): jogo que está jogando, jogos
// zerados, saves do PKVault (horas e Pokémon de cada save), Pokémon
// parceiro/favorito e tipo preferido (usado no título de Mestre do bônus
// de fidelidade). Listas guardadas como JSON em texto.
export const userProfiles = sqliteTable("user_profiles", {
  userId: integer("user_id").primaryKey(),
  currentlyPlaying: text("currently_playing").notNull().default(""),
  completedGames: text("completed_games").notNull().default("[]"),
  pkvaultSaves: text("pkvault_saves").notNull().default("[]"),
  favoritePokemonId: integer("favorite_pokemon_id"),
  favoritePokemonName: text("favorite_pokemon_name").notNull().default(""),
  favoriteType: text("favorite_type").notNull().default(""),
});

export const sessions = sqliteTable("sessions", {
  token: text("token").primaryKey(),
  userId: integer("user_id").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
});

export const posts = sqliteTable("posts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  text: text("text").notNull(),
  imageBlobKey: text("image_blob_key"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
});

export const likes = sqliteTable(
  "likes",
  {
    postId: integer("post_id").notNull(),
    userId: integer("user_id").notNull(),
  },
  (t) => [primaryKey({ columns: [t.postId, t.userId] })],
);

export const comments = sqliteTable("comments", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  postId: integer("post_id").notNull(),
  userId: integer("user_id").notNull(),
  text: text("text").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
});

export const chatMessages = sqliteTable("chat_messages", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  text: text("text").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
});

export const follows = sqliteTable(
  "follows",
  {
    followerId: integer("follower_id").notNull(),
    followingId: integer("following_id").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.followerId, t.followingId] })],
);

export const dmMessages = sqliteTable("dm_messages", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  senderId: integer("sender_id").notNull(),
  recipientId: integer("recipient_id").notNull(),
  text: text("text").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
});

export const dmReads = sqliteTable(
  "dm_reads",
  {
    userId: integer("user_id").notNull(),
    otherUserId: integer("other_user_id").notNull(),
    lastReadId: integer("last_read_id").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.userId, t.otherUserId] })],
);

export const contentReports = sqliteTable("content_reports", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  reporterId: integer("reporter_id"),
  targetUserId: integer("target_user_id"),
  targetUsername: text("target_username").notNull(),
  contentType: text("content_type").notNull(),
  reason: text("reason").notNull(),
  details: text("details").notNull().default(""),
  status: text("status").notNull().default("pendente"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
});

// Quadro de trocas (sem chat): cada oferta diz qual Pokémon o treinador
// QUER receber e qual ele TEM pra oferecer em troca. O contato acontece
// fora do app, pelos códigos/IDs de amigo que já estão no perfil do autor
// (Switch, 3DS, Pokémon HOME, Pokémon Champions, TCG Pocket).
export const tradeOffers = sqliteTable("trade_offers", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  wantPokemonId: integer("want_pokemon_id").notNull(),
  wantPokemonName: text("want_pokemon_name").notNull(),
  havePokemonId: integer("have_pokemon_id").notNull(),
  havePokemonName: text("have_pokemon_name").notNull(),
  platform: text("platform", {
    enum: ["home", "switch", "champions", "3ds", "tcg_pocket", "qualquer"],
  }).notNull().default("qualquer"),
  note: text("note").notNull().default(""),
  status: text("status", { enum: ["aberta", "concluida", "cancelada"] }).notNull().default("aberta"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
});

// Quadro de trocas de CARTAS do Pokémon TCG Pocket (separado do quadro de
// Pokémon): aqui a troca é carta por carta, seguindo as regras do próprio
// jogo — só cartas trocáveis (nada de promo, 3 estrelas imersiva ou Coroa)
// e sempre da MESMA raridade dos dois lados. have_copies diz quantas cópias
// da carta oferecida o treinador tem pra trocar. Os IDs das cartas são os
// IDs públicos da TCGdex (ex.: "A1a-003"), e a raridade é a chave canônica
// (diamond1..4, star1, star2, shiny1, shiny2).
export const tcgCardTrades = sqliteTable("tcg_card_trades", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  wantCardId: text("want_card_id").notNull(),
  wantCardName: text("want_card_name").notNull(),
  wantSetId: text("want_set_id").notNull(),
  wantSetName: text("want_set_name").notNull(),
  wantRarity: text("want_rarity").notNull(),
  haveCardId: text("have_card_id").notNull(),
  haveCardName: text("have_card_name").notNull(),
  haveSetId: text("have_set_id").notNull(),
  haveSetName: text("have_set_name").notNull(),
  haveRarity: text("have_rarity").notNull(),
  haveCopies: integer("have_copies").notNull().default(1),
  note: text("note").notNull().default(""),
  status: text("status", { enum: ["aberta", "concluida", "cancelada"] }).notNull().default("aberta"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
});

export const usernameChanges = sqliteTable("username_changes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  oldUsername: text("old_username").notNull(),
  newUsername: text("new_username").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
});
