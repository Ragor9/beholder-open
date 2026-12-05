import "server-only";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import { drizzle as drizzlePostgres } from "drizzle-orm/postgres-js";
import { migrate as migratePostgres } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { pastaDeDados } from "@/lib/dados";
import { eq } from "drizzle-orm";
import * as schema from "./schema";
import journal from "../../drizzle/meta/_journal.json";

// Produção: DATABASE_URL aponta para o Postgres do Docker Compose.
// Desenvolvimento: sem DATABASE_URL, usa PGlite (Postgres embutido) em ./data/pglite.

type Db = ReturnType<typeof drizzlePglite<typeof schema>>;

const pastaMigracoes = path.join(process.cwd(), "drizzle");

const GUILDAS_INICIAIS: (typeof schema.guildas.$inferInsert)[] = [
  { slug: "trabalho", nome: "Trabalho", brasao: "arvore", ordem: 1 },
  { slug: "pessoal", nome: "Pessoal", brasao: "letra", ordem: 2 },
];

type Instancia = { db: Db; pronto: Promise<void>; versao?: string };
const versao = journal.entries[journal.entries.length - 1].tag;

function migrar(db: Db) {
  const config = { migrationsFolder: pastaMigracoes };
  return process.env.DATABASE_URL
    ? migratePostgres(db as unknown as ReturnType<typeof drizzlePostgres<typeof schema>>, config)
    : migratePglite(db, config);
}

function criar(): Instancia {
  const url = process.env.DATABASE_URL;
  if (url) {
    const cliente = postgres(url, { max: 5 });
    const db = drizzlePostgres({ client: cliente, schema }) as unknown as Db;
    return { db, pronto: migrar(db).then(() => semear(db)), versao };
  }
  const pasta = process.env.PGLITE_DIR ?? path.join(pastaDeDados(), "pglite");
  mkdirSync(path.dirname(pasta), { recursive: true });
  const cliente = new PGlite(pasta);
  const db = drizzlePglite({ client: cliente, schema });
  return { db, pronto: migrar(db).then(() => semear(db)), versao };
}

async function semear(db: Db) {
  await db.insert(schema.guildas).values(GUILDAS_INICIAIS).onConflictDoNothing();
  await semearProjetos(db);
  // O administrador não é semeado: ele é criado na tela de primeiro acesso, com o código de
  // instalação (lib/acesso.ts), para que a senha nunca passe por variável de ambiente.
}

/**
 * Primeira vez sem projetos numa guilda: cria os que as variáveis antigas já apontavam
 * (pasta do escriba e vault). Os caminhos vêm do ambiente desta máquina, nunca do código.
 */
async function semearProjetos(db: Db) {
  const env = (nome: string, guilda: string) => process.env[`${nome}_${guilda.toUpperCase().replace(/-/g, "_")}`]?.trim();
  const iniciais: Record<string, { nome: string; variavel: string; descricao: string }[]> = {
    "trabalho": [
      { nome: "Workspace", variavel: "GUILDBOARD_ESCRIBA_PASTA", descricao: "Repositório principal do trabalho" },
      { nome: "Vault", variavel: "GUILDBOARD_VAULT", descricao: "Obsidian do trabalho" },
    ],
    pessoal: [
      { nome: "Projeto pessoal", variavel: "GUILDBOARD_ESCRIBA_PASTA", descricao: "Repositório pessoal" },
      { nome: "Vault pessoal", variavel: "GUILDBOARD_VAULT", descricao: "Obsidian pessoal" },
    ],
  };
  for (const [guilda, lista] of Object.entries(iniciais)) {
    const ja = await db.select({ id: schema.projetos.id }).from(schema.projetos).where(eq(schema.projetos.guilda, guilda)).limit(1);
    if (ja.length) continue;
    const valores = lista
      .map((p, i) => ({ guilda, nome: p.nome, descricao: p.descricao, pasta: env(p.variavel, guilda) ?? "", ordem: i }))
      .filter((p) => p.pasta);
    if (valores.length) await db.insert(schema.projetos).values(valores);
  }
}

const global_ = globalThis as unknown as { __guildboardDb?: Instancia };
/** Banco pronto para uso (migrações aplicadas e guildas semeadas). Uma falha na abertura é refeita na próxima chamada. */
export async function banco(): Promise<Db> {
  const instancia = (global_.__guildboardDb ??= criar());
  // O Next preserva a conexão durante a recarga em desenvolvimento.
  if (instancia.versao !== versao) {
    instancia.pronto = instancia.pronto.then(() => migrar(instancia.db));
    instancia.versao = versao;
  }
  try {
    await instancia.pronto;
  } catch (e) {
    if (global_.__guildboardDb === instancia) global_.__guildboardDb = undefined;
    throw e;
  }
  return instancia.db;
}

export { schema };
