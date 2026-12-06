// PK Trainer Club — servidor standalone para hospedagem fora do Muse
// (Render + Neon). NÃO muda nada do que o usuário vê: ele serve exatamente
// o mesmo cliente (`client/dist`) e executa exatamente as mesmas actions
// de `server/src/actions.ts`, com o mesmo protocolo que o cliente já usa
// (POST /actions com { action, args } → { data } ou { error }).
//
// Banco de dados, nesta ordem:
//   1. `DATABASE_URL` definida → PostgreSQL (Neon). Na primeira subida,
//      roda `deploy/migrations.pg.sql` (tabelas criadas se não existirem;
//      o banco novo começa zerado). As fotos de perfil ficam guardadas no
//      próprio Postgres (tabela `deploy_blobs`), porque o plano gratuito
//      do Render não tem disco persistente.
//   2. Sem `DATABASE_URL` → desenvolvimento/teste local: o MESMO banco
//      SQLite atual do projeto (`app.db`, ou o caminho em `SQLITE_PATH`),
//      com as migrações de `drizzle/` aplicadas. Nada é apagado nem
//      migrado — os dados de teste locais continuam onde sempre estiveram.
//
// Porta: `PORT` (o Render define sozinho) ou 3000 local.
//
// Moderação de fotos por IA (`ctx.inference`): neste servidor standalone
// a análise de imagem fica INDISPONÍVEL de propósito — as fotos de perfil
// dos treinadores NÃO são enviadas pra nenhum serviço externo de IA. As
// actions já tratam "análise indisponível" sem travar o cadastro, e a
// moderação de texto (palavras proibidas) continua ativa de qualquer
// jeito. Dentro do Muse, a mesma análise roda pelo serviço de inferência
// da própria plataforma.

import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { existsSync } from "node:fs";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { Actions } from "../server/src/actions";

// O `pg` devolve colunas bigint (int8) como string; o código do clube
// guarda tempos em milissegundos (números bem abaixo de 2^53), então
// converter pra Number é seguro e mantém os mesmos valores do SQLite.
pg.types.setTypeParser(20, (value: string) => Number(value));

const rootDir = fileURLToPath(new URL("..", import.meta.url));
const clientDir = join(rootDir, "client", "dist");
const port = Number(process.env.PORT) || 3000;

// ------------------------------------------------------------------ blobs

type BlobMeta = {
  key: string;
  contentType: string;
  size: number;
  sizeBytes: number;
  etag: string;
  visibility: "private";
  createdAtMs: number;
  updatedAtMs: number;
  public: boolean;
};

interface BlobStore {
  put(key: string, bytes: Uint8Array, contentType: string): Promise<void>;
  get(key: string): Promise<{ bytes: Uint8Array; contentType: string; createdAtMs: number } | null>;
  remove(key: string): Promise<void>;
  list(prefix: string): Promise<{ key: string; contentType: string; size: number; createdAtMs: number }[]>;
}

function metaOf(key: string, contentType: string, size: number, createdAtMs: number): BlobMeta {
  return {
    key,
    contentType,
    size,
    sizeBytes: size,
    etag: `"${size}-${createdAtMs}"`,
    visibility: "private",
    createdAtMs,
    updatedAtMs: createdAtMs,
    public: false,
  };
}

function pgBlobStore(pool: pg.Pool): BlobStore {
  return {
    async put(key, bytes, contentType) {
      await pool.query(
        `INSERT INTO deploy_blobs (key, content_type, data, created_at)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (key) DO UPDATE
           SET content_type = EXCLUDED.content_type,
               data = EXCLUDED.data,
               created_at = EXCLUDED.created_at`,
        [key, contentType, Buffer.from(bytes), Date.now()],
      );
    },
    async get(key) {
      const res = await pool.query(
        "SELECT content_type, data, created_at FROM deploy_blobs WHERE key = $1",
        [key],
      );
      const row = res.rows[0] as { content_type: string; data: Buffer; created_at: number } | undefined;
      if (!row) return null;
      return { bytes: new Uint8Array(row.data), contentType: row.content_type, createdAtMs: Number(row.created_at) };
    },
    async remove(key) {
      await pool.query("DELETE FROM deploy_blobs WHERE key = $1", [key]);
    },
    async list(prefix) {
      const res = await pool.query(
        "SELECT key, content_type, octet_length(data) AS size, created_at FROM deploy_blobs WHERE key LIKE $1 ORDER BY key",
        [`${prefix}%`],
      );
      return (res.rows as { key: string; content_type: string; size: number; created_at: number }[]).map((r) => ({
        key: r.key,
        contentType: r.content_type,
        size: Number(r.size),
        createdAtMs: Number(r.created_at),
      }));
    },
  };
}

// Modo local (SQLite): as fotos ficam em arquivos sob `deploy-data/blobs/`,
// um par (bytes + metadados) por foto. Só desenvolvimento/teste.
function fsBlobStore(dir: string): BlobStore {
  const fileFor = (key: string) => join(dir, Buffer.from(key, "utf8").toString("base64url"));
  return {
    async put(key, bytes, contentType) {
      await mkdir(dir, { recursive: true });
      const base = fileFor(key);
      await writeFile(base, bytes);
      await writeFile(
        `${base}.json`,
        JSON.stringify({ key, contentType, createdAtMs: Date.now() }),
      );
    },
    async get(key) {
      const base = fileFor(key);
      try {
        const [bytes, metaRaw] = await Promise.all([readFile(base), readFile(`${base}.json`, "utf8")]);
        const meta = JSON.parse(metaRaw) as { contentType: string; createdAtMs: number };
        return { bytes: new Uint8Array(bytes), contentType: meta.contentType, createdAtMs: meta.createdAtMs };
      } catch {
        return null;
      }
    },
    async remove(key) {
      const base = fileFor(key);
      await rm(base, { force: true });
      await rm(`${base}.json`, { force: true });
    },
    async list(prefix) {
      const { readdir } = await import("node:fs/promises");
      let names: string[] = [];
      try {
        names = await readdir(dir);
      } catch {
        return [];
      }
      const out: { key: string; contentType: string; size: number; createdAtMs: number }[] = [];
      for (const name of names) {
        if (name.endsWith(".json")) continue;
        try {
          const meta = JSON.parse(await readFile(join(dir, `${name}.json`), "utf8")) as {
            key: string;
            contentType: string;
            createdAtMs: number;
          };
          if (!meta.key.startsWith(prefix)) continue;
          const st = await stat(join(dir, name));
          out.push({ key: meta.key, contentType: meta.contentType, size: st.size, createdAtMs: meta.createdAtMs });
        } catch {
          /* arquivo incompleto: ignora */
        }
      }
      return out.sort((a, b) => a.key.localeCompare(b.key));
    },
  };
}

async function blobBytes(data: unknown): Promise<Uint8Array> {
  if (typeof data === "string") return new TextEncoder().encode(data);
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (ArrayBuffer.isView(data)) {
    const view = data as ArrayBufferView;
    return new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
  }
  if (typeof Blob !== "undefined" && data instanceof Blob) {
    return new Uint8Array(await data.arrayBuffer());
  }
  throw new Error("formato de blob não suportado neste servidor");
}

function makeBlobClient(store: BlobStore) {
  return {
    async put(key: string, data: unknown, options?: { contentType?: string }) {
      const bytes = await blobBytes(data);
      await store.put(key, bytes, options?.contentType ?? "application/octet-stream");
    },
    // As fotos são servidas por este mesmo servidor, em /blobs/<chave>.
    async getUrl(key: string) {
      return `/blobs/${key.split("/").map(encodeURIComponent).join("/")}`;
    },
    async delete(key: string) {
      await store.remove(key);
    },
    async head(key: string) {
      const found = await store.get(key);
      return found ? metaOf(key, found.contentType, found.bytes.length, found.createdAtMs) : null;
    },
    async list(prefix = "") {
      const rows = await store.list(prefix);
      return rows.map((r) => metaOf(r.key, r.contentType, r.size, r.createdAtMs));
    },
  };
}

// -------------------------------------------------------------- inference

type InferenceOptions = {
  schema: { parse: (value: unknown) => unknown };
  images?: { dataBase64: string; mimeType: string }[];
  timeout_secs?: number;
};

async function inferenceComplete(_prompt: string, _options: InferenceOptions): Promise<unknown> {
  // De propósito: o servidor standalone NÃO envia fotos de perfil (nem
  // nenhum dado dos treinadores) pra serviços externos de IA. A análise
  // de imagem fica indisponível aqui, e as actions já tratam isso sem
  // travar o cadastro — a moderação de texto continua ativa.
  throw new Error("análise de imagem indisponível neste servidor");
}

// ------------------------------------------------------------------- banco

async function openDatabase(): Promise<{ db: unknown; blobStore: BlobStore; mode: string }> {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (databaseUrl) {
    const needsSsl = /sslmode=require/i.test(databaseUrl) || /neon\.tech/i.test(databaseUrl);
    const pool = new pg.Pool({
      connectionString: databaseUrl,
      ...(needsSsl ? { ssl: { rejectUnauthorized: false } } : {}),
      max: 5,
    });
    // Primeira subida: cria as tabelas (deploy/migrations.pg.sql é
    // idempotente). O banco do Neon começa zerado, como combinado.
    const ddl = await readFile(join(rootDir, "deploy", "migrations.pg.sql"), "utf8");
    for (const statement of ddl.split("--> statement-breakpoint")) {
      const sql = statement.trim();
      if (sql) await pool.query(sql);
    }
    return { db: drizzlePg(pool), blobStore: pgBlobStore(pool), mode: "PostgreSQL (DATABASE_URL)" };
  }

  // Desenvolvimento/teste local: o mesmo app.db SQLite de sempre.
  const { Database } = await import("bun:sqlite");
  const { drizzle: drizzleSqlite } = await import("drizzle-orm/bun-sqlite");
  const { migrate } = await import("drizzle-orm/bun-sqlite/migrator");
  const sqlitePath = process.env.SQLITE_PATH?.trim() || join(rootDir, "app.db");
  const sqlite = new Database(sqlitePath, { create: true });
  sqlite.exec("PRAGMA journal_mode = WAL;");
  const db = drizzleSqlite(sqlite);
  migrate(db, { migrationsFolder: join(rootDir, "drizzle") });
  return {
    db,
    blobStore: fsBlobStore(join(rootDir, "deploy-data", "blobs")),
    mode: `SQLite local (${sqlitePath})`,
  };
}

const { db, blobStore, mode } = await openDatabase();
const blobClient = makeBlobClient(blobStore);

function makeCtx() {
  return {
    slug: "pk-trainer-club-comunidade",
    invocationId: `standalone-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
    spaceDir: rootDir,
    db: () => db,
    blobs: blobClient,
    inference: { complete: inferenceComplete },
    agent: {
      spawnTask: async () => {
        throw new Error("tarefas de agente não estão disponíveis no servidor standalone");
      },
    },
    tool: {},
    emit: () => undefined,
    // Fora do Muse não há cliente pra invalidar: as telas já se
    // atualizam sozinhas por refetch após cada mutação.
    invalidateQueries: () => undefined,
    executePrivileged: async () => {
      throw new Error("contratos privilegiados não estão disponíveis no servidor standalone");
    },
  };
}

// -------------------------------------------------------------- despacho

type ActionDef = {
  request: { parse: (value: unknown) => unknown };
  handler: (ctx: unknown, args: never) => Promise<unknown>;
};

const actionMap = Actions as unknown as Record<string, ActionDef>;

function zodErrorMessage(error: unknown): string {
  const issues = (error as { issues?: { path?: unknown[]; message?: string }[] })?.issues;
  if (Array.isArray(issues) && issues.length > 0) {
    return issues
      .map((issue) => {
        const path = Array.isArray(issue.path) && issue.path.length > 0 ? `${issue.path.join(".")}: ` : "";
        return `${path}${issue.message ?? "valor inválido"}`;
      })
      .join("; ");
  }
  return error instanceof Error ? error.message : String(error);
}

async function dispatchAction(rawBody: string): Promise<{ status: number; body: unknown }> {
  let parsed: { action?: unknown; args?: unknown };
  try {
    parsed = JSON.parse(rawBody) as { action?: unknown; args?: unknown };
  } catch {
    return { status: 400, body: { error: "corpo da requisição inválido" } };
  }
  const name = typeof parsed.action === "string" ? parsed.action : "";
  const def = actionMap[name];
  if (!def) return { status: 404, body: { error: `ação desconhecida: ${name || "(vazia)"}` } };
  let args: unknown;
  try {
    args = def.request.parse(parsed.args ?? {});
  } catch (error) {
    return { status: 400, body: { error: zodErrorMessage(error) } };
  }
  try {
    const data = await def.handler(makeCtx(), args as never);
    return { status: 200, body: { data: data ?? null } };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { status: 400, body: { error: message } };
  }
}

// ---------------------------------------------------------------- servidor

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".map": "application/json; charset=utf-8",
};

function sendJson(res: ServerResponse, status: number, body: unknown) {
  const payload = JSON.stringify(body);
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(payload);
}

async function readBody(req: IncomingMessage, limitBytes: number): Promise<string> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = chunk as Buffer;
    total += buf.length;
    if (total > limitBytes) throw new Error("corpo da requisição grande demais");
    chunks.push(buf);
  }
  return Buffer.concat(chunks).toString("utf8");
}

async function serveStatic(res: ServerResponse, pathname: string) {
  const rel = normalize(pathname).replace(/^(\.\.[/\\])+/, "");
  const filePath = join(clientDir, rel);
  if (filePath.startsWith(clientDir) && existsSync(filePath)) {
    const st = await stat(filePath);
    if (st.isFile()) {
      const bytes = await readFile(filePath);
      res.writeHead(200, {
        "content-type": MIME[extname(filePath).toLowerCase()] ?? "application/octet-stream",
        "cache-control": rel.startsWith("assets/") ? "public, max-age=31536000, immutable" : "no-cache",
      });
      res.end(bytes);
      return;
    }
  }
  // Arquivo com extensão que não existe: 404 de verdade (nada de HTML no
  // lugar de imagem/script). Sem extensão: é navegação do app (SPA).
  if (extname(pathname)) {
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    res.end("não encontrado");
    return;
  }
  const index = await readFile(join(clientDir, "index.html"));
  res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" });
  res.end(index);
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (url.pathname === "/healthz") {
      sendJson(res, 200, { ok: true });
      return;
    }
    if (url.pathname === "/actions" && req.method === "POST") {
      const raw = await readBody(req, 16 * 1024 * 1024);
      const result = await dispatchAction(raw);
      sendJson(res, result.status, result.body);
      return;
    }
    if (url.pathname.startsWith("/blobs/") && req.method === "GET") {
      const key = url.pathname
        .slice("/blobs/".length)
        .split("/")
        .map(decodeURIComponent)
        .join("/");
      const found = await blobStore.get(key);
      if (!found) {
        res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
        res.end("não encontrado");
        return;
      }
      res.writeHead(200, {
        "content-type": found.contentType,
        "cache-control": "public, max-age=86400",
      });
      res.end(found.bytes);
      return;
    }
    if (req.method === "GET" || req.method === "HEAD") {
      await serveStatic(res, url.pathname);
      return;
    }
    res.writeHead(405, { "content-type": "text/plain; charset=utf-8" });
    res.end("método não permitido");
  } catch (error) {
    console.error("erro na requisição:", error);
    if (!res.headersSent) sendJson(res, 500, { error: "erro interno do servidor" });
    else res.end();
  }
});

server.listen(port, "0.0.0.0", () => {
  console.log(`PK Trainer Club standalone ouvindo na porta ${port}`);
  console.log(`Banco de dados: ${mode}`);
  console.log("Moderação de fotos por IA: desligada neste servidor (as fotos não saem do servidor; o cadastro não é travado)");
});
