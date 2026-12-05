import "server-only";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { cache } from "react";
import { and, asc, count, eq, gt, isNull, ne, or, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { forbidden, redirect } from "next/navigation";
import { connection } from "next/server";
import { z } from "zod";
import { banco, schema } from "@/db";
import { PAPEIS, type Papel } from "@/db/schema";
import { pastaDeDados } from "./dados";
import { enderecoPublico, enviarEmail } from "./email";
import { pode, type Permissao } from "./permissoes";
import { conferirContraNinguem, conferirSenha, gerarHash, hashDoToken, novoToken, problemaDaSenha } from "./senha";

// Quem está usando o Beholder e o que pode fazer. Login e senha do próprio aplicativo.
//
// - Sessão: cookie COOKIE_SESSAO (httpOnly) com um token aleatório; no banco fica só o SHA-256.
//   Vale 30 dias e renova com o uso. Trocar a senha, ser desativado ou ter a senha redefinida
//   encerra as sessões.
// - Tentativas: 5 erros seguidos bloqueiam o usuário por 15 min; 20 erros em 15 min bloqueiam o
//   endereço de origem. A resposta de erro é a mesma para usuário inexistente e senha errada.
// - Primeiro acesso: sem administrador, a tela de entrar pede o código de instalação, gravado em
//   <dados>/codigo-instalacao.txt (só quem tem acesso à máquina lê). Assim a primeira senha nunca
//   passa por variável de ambiente nem por terceiros.
// - "Ver como visualizador": o cookie COOKIE_VER_COMO só REBAIXA o papel, nunca promove.

export const COOKIE_SESSAO = "gb-sessao";
export const COOKIE_VER_COMO = "gb-ver-como";
const VALIDADE_MS = 30 * 24 * 3600_000;
const MAX_FALHAS = 5;
const BLOQUEIO_MS = 15 * 60_000;

export class ErroAcesso extends Error {
  constructor(public readonly motivo: "sem_login" | "sem_permissao" | "trocar_senha", mensagem: string) {
    super(mensagem);
  }
}

export type UsuarioAtual = {
  id: number;
  login: string;
  nome: string;
  /** e-mail de recuperação de senha */
  email: string | null;
  /** papel em vigor nesta requisição (pode ser o rebaixado de "ver como") */
  papel: Papel;
  papelReal: Papel;
  simulando: boolean;
  /** senha provisória: só pode trocar a senha até resolver */
  trocarSenha: boolean;
};

export const opcoesCookieSessao = () => ({
  httpOnly: true,
  sameSite: "lax" as const,
  path: "/",
  secure: process.env.NODE_ENV === "production",
  maxAge: VALIDADE_MS / 1000,
});

/** Usuário desta requisição (uma consulta por requisição). */
export const usuarioAtual = cache(async (): Promise<UsuarioAtual | null> => {
  await connection(); // identidade é sempre da requisição, nunca pré-renderizada
  const jar = await cookies();
  const token = jar.get(COOKIE_SESSAO)?.value;
  if (!token) return null;
  const db = await banco();
  const [linha] = await db
    .select({ s: schema.sessoes, u: schema.usuarios })
    .from(schema.sessoes)
    .innerJoin(schema.usuarios, eq(schema.usuarios.id, schema.sessoes.usuarioId))
    .where(and(eq(schema.sessoes.tokenHash, hashDoToken(token)), gt(schema.sessoes.expiraEm, sql`now()`)));
  if (!linha || !linha.u.ativo) return null;
  const { s, u } = linha;
  if (Date.now() - s.ultimoUsoEm.getTime() > 5 * 60_000) {
    await db
      .update(schema.sessoes)
      .set({ ultimoUsoEm: sql`now()`, expiraEm: new Date(Date.now() + VALIDADE_MS) })
      .where(eq(schema.sessoes.tokenHash, s.tokenHash));
    await db.update(schema.usuarios).set({ ultimoAcessoEm: sql`now()` }).where(eq(schema.usuarios.id, u.id));
  }
  const simulando = u.papel === "administrador" && jar.get(COOKIE_VER_COMO)?.value === "visualizador";
  return {
    id: u.id,
    login: u.login,
    nome: u.nome,
    email: u.email,
    papel: simulando ? "visualizador" : u.papel,
    papelReal: u.papel,
    simulando,
    trocarSenha: u.trocarSenha,
  };
});

/** Para ações e rotas: devolve o usuário ou lança ErroAcesso. */
export async function exigir(p: Permissao): Promise<UsuarioAtual> {
  const u = await usuarioAtual();
  if (!u) throw new ErroAcesso("sem_login", "Entre com seu usuário e senha");
  if (u.trocarSenha) throw new ErroAcesso("trocar_senha", "Troque a senha provisória antes de continuar");
  if (!pode(u.papel, p)) throw new ErroAcesso("sem_permissao", "Seu perfil não pode fazer isso");
  return u;
}

/** Para páginas: sem sessão → tela de entrar; senha provisória → troca; sem permissão → "proibido". */
export async function exigirNaPagina(p: Permissao): Promise<UsuarioAtual> {
  const u = await usuarioAtual();
  if (!u) redirect("/entrar");
  if (u.trocarSenha) redirect("/trocar-senha");
  if (!pode(u.papel, p)) forbidden();
  return u;
}

/** Para rotas de API: resposta 401/403 pronta, ou null se pode seguir. */
export async function recusaDaRota(p: Permissao): Promise<Response | null> {
  try {
    await exigir(p);
    return null;
  } catch (e) {
    if (e instanceof ErroAcesso) return Response.json({ erro: e.message }, { status: e.motivo === "sem_login" ? 401 : 403 });
    throw e;
  }
}

/** Endereço de quem fez o pedido (atrás do túnel da Cloudflare vem em cf-connecting-ip). */
export function origemDoPedido(req: Request): string {
  return req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
}

/** Pedido que muda estado precisa vir da própria página (defesa contra CSRF nas rotas). */
export function mesmaOrigem(req: Request): boolean {
  const origem = req.headers.get("origin");
  if (!origem) return false;
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  try {
    return new URL(origem).host === host;
  } catch {
    return false;
  }
}

// ---- entrar, sair, senha ----

export const LOGIN = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9]+([._-][a-z0-9]+)*$/, "Usuário: letras minúsculas e números, separados por ponto (ex.: nome.sobrenome)")
  .min(3, "Usuário curto demais")
  .max(40, "Usuário longo demais");

export const EMAIL = z.string().trim().toLowerCase().pipe(z.email("E-mail inválido").max(200));

/** O banco recusou por e-mail ou usuário repetido: mensagem para gente. */
function repetido(e: unknown): Error {
  const texto = String((e as { cause?: { message?: string } })?.cause?.message ?? (e as Error)?.message ?? "");
  if (texto.includes("usuarios_email_unique")) return new Error("Esse e-mail já está vinculado a outro usuário");
  if (texto.includes("usuarios_login_unique")) return new Error("Esse usuário já existe");
  return e instanceof Error ? e : new Error("Algo deu errado");
}

/** Aviso por e-mail de que a senha mudou (melhor esforço: falha no envio não desfaz a troca). */
async function avisarSenhaTrocada(email: string | null, nome: string) {
  if (!email) return;
  await enviarEmail({
    para: email,
    assunto: "Sua senha do Beholder foi alterada",
    texto: `Olá, ${nome}.\n\nA senha do seu acesso ao Beholder acabou de ser alterada. Se não foi você, avise o administrador agora.\n\nBeholder`,
  }).catch(() => {});
}

const falhasPorOrigem = new Map<string, number[]>();
function origemBloqueada(origem: string): boolean {
  const agora = Date.now();
  const lista = (falhasPorOrigem.get(origem) ?? []).filter((t) => agora - t < BLOQUEIO_MS);
  falhasPorOrigem.set(origem, lista);
  return lista.length >= 20;
}
function anotarFalhaDaOrigem(origem: string) {
  falhasPorOrigem.set(origem, [...(falhasPorOrigem.get(origem) ?? []), Date.now()]);
}

async function abrirSessao(usuarioId: number, aparelho: string | null): Promise<string> {
  const token = novoToken();
  const db = await banco();
  await db.insert(schema.sessoes).values({
    tokenHash: hashDoToken(token),
    usuarioId,
    expiraEm: new Date(Date.now() + VALIDADE_MS),
    aparelho: aparelho?.slice(0, 200) ?? null,
  });
  await db.update(schema.usuarios).set({ ultimoAcessoEm: sql`now()` }).where(eq(schema.usuarios.id, usuarioId));
  return token;
}

const ERRO_LOGIN = "Usuário ou senha incorretos";

export async function entrar(dados: { login: string; senha: string; aparelho: string | null; origem: string }) {
  if (origemBloqueada(dados.origem)) throw new Error("Muitas tentativas. Espere 15 minutos.");
  const login = LOGIN.safeParse(dados.login);
  const db = await banco();
  const [u] = login.success ? await db.select().from(schema.usuarios).where(eq(schema.usuarios.login, login.data)) : [];
  if (!u || !u.ativo) {
    await conferirContraNinguem(dados.senha);
    anotarFalhaDaOrigem(dados.origem);
    throw new Error(ERRO_LOGIN);
  }
  if (u.bloqueadoAte && u.bloqueadoAte.getTime() > Date.now()) {
    const hora = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" }).format(u.bloqueadoAte);
    throw new Error(`Usuário bloqueado por tentativas erradas. Tente de novo às ${hora}.`);
  }
  if (!(await conferirSenha(dados.senha, u.senhaHash))) {
    anotarFalhaDaOrigem(dados.origem);
    const falhas = u.falhas + 1;
    await db
      .update(schema.usuarios)
      .set({ falhas: falhas >= MAX_FALHAS ? 0 : falhas, bloqueadoAte: falhas >= MAX_FALHAS ? new Date(Date.now() + BLOQUEIO_MS) : u.bloqueadoAte })
      .where(eq(schema.usuarios.id, u.id));
    throw new Error(falhas >= MAX_FALHAS ? "Usuário bloqueado por 15 minutos por tentativas erradas." : ERRO_LOGIN);
  }
  await db.update(schema.usuarios).set({ falhas: 0, bloqueadoAte: null }).where(eq(schema.usuarios.id, u.id));
  return { token: await abrirSessao(u.id, dados.aparelho), trocarSenha: u.trocarSenha };
}

export async function sair(token: string | undefined) {
  if (!token) return;
  const db = await banco();
  await db.delete(schema.sessoes).where(eq(schema.sessoes.tokenHash, hashDoToken(token)));
}

/** O próprio usuário troca a senha. Encerra as outras sessões dele. */
export async function trocarSenha(u: UsuarioAtual, atual: string, nova: string, tokenAtual: string | undefined) {
  const db = await banco();
  const [linha] = await db.select().from(schema.usuarios).where(eq(schema.usuarios.id, u.id));
  if (!linha || !(await conferirSenha(atual, linha.senhaHash))) throw new Error("A senha atual não confere");
  const problema = problemaDaSenha(nova, linha.login);
  if (problema) throw new Error(problema);
  if (atual === nova) throw new Error("A senha nova precisa ser diferente da atual");
  await db.update(schema.usuarios).set({ senhaHash: await gerarHash(nova), trocarSenha: false }).where(eq(schema.usuarios.id, u.id));
  const manter = tokenAtual ? hashDoToken(tokenAtual) : "";
  await db.delete(schema.sessoes).where(and(eq(schema.sessoes.usuarioId, u.id), ne(schema.sessoes.tokenHash, manter)));
  await avisarSenhaTrocada(linha.email, linha.nome);
}

/** O próprio usuário vincula ou troca o e-mail de recuperação (exige a senha). */
export async function definirMeuEmail(u: UsuarioAtual, email: string, senha: string) {
  const db = await banco();
  const [linha] = await db.select().from(schema.usuarios).where(eq(schema.usuarios.id, u.id));
  if (!linha || !(await conferirSenha(senha, linha.senhaHash))) throw new Error("A senha não confere");
  const novo = EMAIL.parse(email);
  try {
    await db.update(schema.usuarios).set({ email: novo }).where(eq(schema.usuarios.id, u.id));
  } catch (e) {
    throw repetido(e);
  }
  if (linha.email && linha.email !== novo) {
    await enviarEmail({
      para: linha.email,
      assunto: "Seu e-mail de recuperação do Beholder mudou",
      texto: `Olá, ${linha.nome}.\n\nO e-mail de recuperação do seu acesso ao Beholder foi trocado para ${novo}. Se não foi você, avise o administrador agora.\n\nBeholder`,
    }).catch(() => {});
  }
}

// ---- esqueci a senha ----

const RECUPERACAO_MS = 30 * 60_000;
const pedidosPorOrigem = new Map<string, number[]>();

/**
 * Manda o link de recuperação para o e-mail vinculado. A resposta é sempre a mesma, exista ou
 * não o usuário (não revela quem está cadastrado). Limites: 5 pedidos por origem a cada 15 min;
 * um e-mail por usuário a cada 2 min.
 */
export async function pedirRecuperacao(identificador: string, origem: string) {
  const agora = Date.now();
  const lista = (pedidosPorOrigem.get(origem) ?? []).filter((t) => agora - t < BLOQUEIO_MS);
  if (lista.length >= 5) throw new Error("Muitos pedidos. Espere 15 minutos.");
  pedidosPorOrigem.set(origem, [...lista, agora]);

  const id = identificador.trim().toLowerCase();
  if (!id) return;
  const db = await banco();
  const [u] = await db
    .select()
    .from(schema.usuarios)
    .where(or(eq(schema.usuarios.login, id), eq(schema.usuarios.email, id)));
  if (!u || !u.ativo || !u.email) return;
  const [recente] = await db
    .select({ n: count() })
    .from(schema.recuperacoes)
    .where(and(eq(schema.recuperacoes.usuarioId, u.id), gt(schema.recuperacoes.criadaEm, new Date(agora - 2 * 60_000))));
  if (recente.n > 0) return;
  await db.delete(schema.recuperacoes).where(eq(schema.recuperacoes.usuarioId, u.id)); // só o link mais novo vale
  const token = novoToken();
  await db.insert(schema.recuperacoes).values({ tokenHash: hashDoToken(token), usuarioId: u.id, expiraEm: new Date(agora + RECUPERACAO_MS) });
  await enviarEmail({
    para: u.email,
    assunto: "Recuperar a senha do Beholder",
    texto: [
      `Olá, ${u.nome}.`,
      "",
      `Alguém pediu para redefinir a senha do usuário ${u.login} no Beholder. Para criar uma senha nova, abra o link abaixo (vale por 30 minutos e uma vez só):`,
      "",
      `${enderecoPublico()}/redefinir-senha?t=${token}`,
      "",
      "Se não foi você, ignore este e-mail: a sua senha continua a mesma.",
      "",
      "Beholder",
    ].join("\n"),
  });
}

/** Link válido? (para a tela mostrar o formulário ou o aviso de link vencido) */
export async function recuperacaoValida(token: string): Promise<boolean> {
  if (!token) return false;
  const db = await banco();
  const [r] = await db
    .select({ id: schema.recuperacoes.usuarioId })
    .from(schema.recuperacoes)
    .where(and(eq(schema.recuperacoes.tokenHash, hashDoToken(token)), isNull(schema.recuperacoes.usadaEm), gt(schema.recuperacoes.expiraEm, sql`now()`)));
  return Boolean(r);
}

/** Define a senha nova pelo link. Derruba as sessões antigas e abre uma nova. */
export async function redefinirComLink(dados: { token: string; nova: string; aparelho: string | null; origem: string }) {
  if (origemBloqueada(dados.origem)) throw new Error("Muitas tentativas. Espere 15 minutos.");
  const db = await banco();
  const [r] = await db
    .select({ rec: schema.recuperacoes, u: schema.usuarios })
    .from(schema.recuperacoes)
    .innerJoin(schema.usuarios, eq(schema.usuarios.id, schema.recuperacoes.usuarioId))
    .where(and(eq(schema.recuperacoes.tokenHash, hashDoToken(dados.token)), isNull(schema.recuperacoes.usadaEm), gt(schema.recuperacoes.expiraEm, sql`now()`)));
  if (!r || !r.u.ativo) {
    anotarFalhaDaOrigem(dados.origem);
    throw new Error('Link vencido ou já usado. Peça outro em "Esqueci a senha".');
  }
  const problema = problemaDaSenha(dados.nova, r.u.login);
  if (problema) throw new Error(problema);
  await db.update(schema.recuperacoes).set({ usadaEm: sql`now()` }).where(eq(schema.recuperacoes.tokenHash, r.rec.tokenHash));
  await db
    .update(schema.usuarios)
    .set({ senhaHash: await gerarHash(dados.nova), trocarSenha: false, falhas: 0, bloqueadoAte: null })
    .where(eq(schema.usuarios.id, r.u.id));
  await db.delete(schema.sessoes).where(eq(schema.sessoes.usuarioId, r.u.id));
  await avisarSenhaTrocada(r.u.email, r.u.nome);
  return { token: await abrirSessao(r.u.id, dados.aparelho) };
}

// ---- primeiro acesso ----

const arquivoCodigo = () => path.join(pastaDeDados(), "codigo-instalacao.txt");

export async function precisaConfigurar(): Promise<boolean> {
  const db = await banco();
  const [{ n }] = await db.select({ n: count() }).from(schema.usuarios).where(eq(schema.usuarios.papel, "administrador"));
  return n === 0;
}

/** Garante o código de instalação em disco e devolve ONDE ele está (nunca o código). */
export async function prepararCodigoDeInstalacao(): Promise<string> {
  const arquivo = arquivoCodigo();
  try {
    await readFile(arquivo, "utf8");
  } catch {
    await mkdir(path.dirname(arquivo), { recursive: true });
    const codigo = randomBytes(9).toString("base64url").toUpperCase().match(/.{1,4}/g)!.join("-");
    await writeFile(arquivo, `${codigo}\n`, { mode: 0o600 });
  }
  return arquivo;
}

export async function configurarAdministrador(dados: { codigo: string; login: string; nome: string; email: string; senha: string; aparelho: string | null; origem: string }) {
  if (origemBloqueada(dados.origem)) throw new Error("Muitas tentativas. Espere 15 minutos.");
  if (!(await precisaConfigurar())) throw new Error("O Beholder já tem administrador");
  let esperado = "";
  try {
    esperado = (await readFile(arquivoCodigo(), "utf8")).trim();
  } catch {
    throw new Error("Código de instalação não encontrado; recarregue a página");
  }
  const a = Buffer.from(dados.codigo.trim().toUpperCase());
  const b = Buffer.from(esperado);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    anotarFalhaDaOrigem(dados.origem);
    throw new Error("Código de instalação incorreto");
  }
  const login = LOGIN.parse(dados.login);
  const nome = z.string().trim().min(1, "Informe o nome").max(120).parse(dados.nome);
  const email = EMAIL.parse(dados.email);
  const problema = problemaDaSenha(dados.senha, login);
  if (problema) throw new Error(problema);
  const db = await banco();
  const [u] = await db
    .insert(schema.usuarios)
    .values({ login, nome, email, papel: "administrador", senhaHash: await gerarHash(dados.senha), trocarSenha: false })
    .returning();
  await rm(arquivoCodigo(), { force: true });
  return { token: await abrirSessao(u.id, dados.aparelho) };
}

// ---- gestão de pessoas (só administrador; quem chama confere com exigir("usuarios.gerir")) ----

export const novoUsuarioSchema = z.object({
  login: LOGIN,
  nome: z.string().trim().min(1, "Informe o nome").max(120),
  email: EMAIL,
  papel: z.enum(PAPEIS),
  senha: z.string(),
});

export async function listarUsuarios() {
  const db = await banco();
  return db
    .select({
      id: schema.usuarios.id,
      login: schema.usuarios.login,
      nome: schema.usuarios.nome,
      email: schema.usuarios.email,
      papel: schema.usuarios.papel,
      ativo: schema.usuarios.ativo,
      trocarSenha: schema.usuarios.trocarSenha,
      bloqueadoAte: schema.usuarios.bloqueadoAte,
      ultimoAcessoEm: schema.usuarios.ultimoAcessoEm,
    })
    .from(schema.usuarios)
    .orderBy(asc(schema.usuarios.criadoEm));
}

/** Cria com senha PROVISÓRIA: a pessoa troca no primeiro acesso. */
export async function criarUsuario(dados: z.input<typeof novoUsuarioSchema>) {
  const v = novoUsuarioSchema.parse(dados);
  const problema = problemaDaSenha(v.senha, v.login);
  if (problema) throw new Error(problema);
  const db = await banco();
  try {
    const [u] = await db
      .insert(schema.usuarios)
      .values({ login: v.login, nome: v.nome, email: v.email, papel: v.papel, senhaHash: await gerarHash(v.senha), trocarSenha: true })
      .returning({ id: schema.usuarios.id });
    return u;
  } catch (e) {
    throw repetido(e);
  }
}

/** Muda papel ou ativo. Recusa deixar o Beholder sem nenhum administrador ativo. */
export async function atualizarUsuario(id: number, dados: { papel?: Papel; ativo?: boolean; email?: string }) {
  if (dados.email !== undefined) dados = { ...dados, email: EMAIL.parse(dados.email) };
  const db = await banco();
  const todos = await db.select().from(schema.usuarios);
  if (!todos.some((u) => u.id === id)) throw new Error("Usuário não encontrado");
  const adminsDepois = todos
    .map((u) => (u.id === id ? { ...u, ...dados } : u))
    .filter((u) => u.papel === "administrador" && u.ativo);
  if (adminsDepois.length === 0) throw new Error("Precisa sobrar pelo menos um administrador ativo");
  try {
    await db.update(schema.usuarios).set(dados).where(eq(schema.usuarios.id, id));
  } catch (e) {
    throw repetido(e);
  }
  if (dados.ativo === false) await db.delete(schema.sessoes).where(eq(schema.sessoes.usuarioId, id));
}

/** Administrador define uma senha provisória (esqueceu a senha). Encerra as sessões da pessoa. */
export async function redefinirSenha(id: number, provisoria: string) {
  const db = await banco();
  const [u] = await db.select().from(schema.usuarios).where(eq(schema.usuarios.id, id));
  if (!u) throw new Error("Usuário não encontrado");
  const problema = problemaDaSenha(provisoria, u.login);
  if (problema) throw new Error(problema);
  await db
    .update(schema.usuarios)
    .set({ senhaHash: await gerarHash(provisoria), trocarSenha: true, falhas: 0, bloqueadoAte: null })
    .where(eq(schema.usuarios.id, id));
  await db.delete(schema.sessoes).where(eq(schema.sessoes.usuarioId, id));
}
