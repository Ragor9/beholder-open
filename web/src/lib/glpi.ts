import "server-only";

// Cliente SOMENTE LEITURA da API v1 do GLPI (apirest.php), com user_token.
// Só faz GET; cada operação abre uma sessão e sempre a encerra (killSession).
// Nada daqui vai para log: chamados têm dados pessoais.

const BASE = process.env.GLPI_URL ? `${process.env.GLPI_URL.replace(/\/+$/, "")}/apirest.php` : null;
const TOKEN = process.env.GLPI_USER_TOKEN;
const APP_TOKEN = process.env.GLPI_APP_TOKEN;

/** O GLPI pertence a esta guilda; nas outras ele não existe (ver lib/guildas-dados.ts). */
export { GUILDA_GLPI } from "./guildas-dados";

export function glpiConfigurado(): boolean {
  return Boolean(BASE && TOKEN);
}

export { STATUS_GLPI } from "./status";

/** Prioridade do GLPI (1 muito baixa … 5 muito alta, 6 maior) → rank sugerido. */
export function rankDaPrioridade(p: number): "S" | "A" | "B" | "C" {
  if (p >= 5) return "S";
  if (p === 4) return "A";
  if (p === 3) return "B";
  return "C";
}

class ErroGlpi extends Error {}

type Get = <T>(caminho: string, binario?: false) => Promise<T>;
type GetBin = (caminho: string) => Promise<{ bytes: ArrayBuffer; mime: string }>;

async function comSessao<T>(fn: (get: Get, getBin: GetBin) => Promise<T>): Promise<T> {
  if (!BASE || !TOKEN) throw new ErroGlpi("GLPI não configurado");
  const base: Record<string, string> = APP_TOKEN ? { "App-Token": APP_TOKEN } : {};
  const ini = await fetch(`${BASE}/initSession`, {
    headers: { ...base, Authorization: `user_token ${TOKEN}` },
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });
  if (!ini.ok) throw new ErroGlpi(`GLPI recusou a sessão (HTTP ${ini.status})`);
  const { session_token } = (await ini.json()) as { session_token: string };
  const h = { ...base, "Session-Token": session_token };

  const get: Get = async (caminho) => {
    const r = await fetch(`${BASE}/${caminho}`, { headers: h, cache: "no-store", signal: AbortSignal.timeout(30_000) });
    if (r.status === 404) throw new ErroGlpi(`não encontrado no GLPI: ${caminho.split("?")[0]}`);
    // 206 = resposta parcial (paginada): o corpo é válido
    if (!r.ok && r.status !== 206) throw new ErroGlpi(`GLPI respondeu HTTP ${r.status}`);
    return (await r.json()) as never;
  };
  const getBin: GetBin = async (caminho) => {
    const r = await fetch(`${BASE}/${caminho}`, {
      headers: { ...h, Accept: "application/octet-stream" },
      cache: "no-store",
      signal: AbortSignal.timeout(60_000),
    });
    if (!r.ok) throw new ErroGlpi(`GLPI respondeu HTTP ${r.status}`);
    return { bytes: await r.arrayBuffer(), mime: r.headers.get("content-type") ?? "application/octet-stream" };
  };

  try {
    return await fn(get, getBin);
  } finally {
    fetch(`${BASE}/killSession`, { headers: h, cache: "no-store" }).catch(() => {});
  }
}

// ---------- texto ----------

const ENTIDADES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

function decodificar(s: string): string {
  return s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    return ENTIDADES[e.toLowerCase()] ?? m;
  });
}

/** O GLPI guarda HTML codificado em entidades: vira texto simples, com quebras de linha. */
export function textoDoHtml(html: string | null | undefined): string {
  if (!html) return "";
  const h = decodificar(html);
  const t = h
    .replace(/<(br|\/p|\/div|\/li|\/tr|\/h\d)\s*\/?>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<[^>]+>/g, "");
  return decodificar(t)
    .replace(/[ \t ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** "2026-11-08 10:15:00" (horário do servidor do GLPI, Brasília) → Date. */
function dataGlpi(s: string | null | undefined): Date | null {
  if (!s) return null;
  const d = new Date(`${s.replace(" ", "T")}-03:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

function primeiro(v: unknown): string | null {
  if (Array.isArray(v)) return v.length ? String(v[0]) : null;
  if (v === null || v === undefined || v === "") return null;
  return String(v);
}

type Item = Record<string, unknown>;
const lista = (v: unknown): Item[] => (Array.isArray(v) ? (v as Item[]) : []);
const nome = (v: unknown): string | null => (typeof v === "string" && v && v !== "0" ? decodificar(v) : null);

// ---------- consultas ----------

export type ChamadoResumo = {
  numero: number;
  titulo: string;
  status: number;
  prioridade: number;
  abertoEm: Date | null;
  atualizadoEm: Date | null;
  requerente: string | null;
  categoria: string | null;
  /** true = atribuído ao dono; false = na fila, ainda sem técnico. */
  meu: boolean;
};

let meuIdCache: number | null = null;

/**
 * Categoria que a guilda acompanha (com subcategorias), por GLPI_CATEGORIA_ID.
 * Sem ela, só os chamados atribuídos ao dono, de qualquer categoria.
 */
const CATEGORIA = Number(process.env.GLPI_CATEGORIA_ID) || null;

/** Agrupa a expressão original antes do AND para preservar filtros salvos com OR. */
function daFilaTi(original: URLSearchParams): URLSearchParams {
  const grupo = process.env.GLPI_GRUPO_TECNICO_ID?.trim();
  if (!grupo || !/^[1-9]\d*$/.test(grupo)) throw new ErroGlpi("Configure o grupo técnico da aba Chamados (GLPI_GRUPO_TECNICO_ID).");
  const q = new URLSearchParams();
  const excluidos = (process.env.GLPI_GRUPOS_EXCLUIDOS?.trim() || undefined)?.split(",").map((s) => s.trim()) ?? [];
  if (excluidos.length === 0) {
    // Instalações configuradas apenas com o grupo técnico mantêm esse recorte.
    q.set("criteria[0][field]", "8");
    q.set("criteria[0][searchtype]", "equals");
    q.set("criteria[0][value]", grupo);
  } else {
    let i = 0;
    const regra = (campo: string, operador: string, id: string, link: string) => {
      const prefixo = `criteria[0][criteria][${i++}]`;
      q.set(prefixo + "[link]", link);
      q.set(prefixo + "[field]", campo);
      q.set(prefixo + "[searchtype]", operador);
      q.set(prefixo + "[value]", id);
    };
    for (const id of excluidos) {
      if (!/^[1-9]\d*$/.test(id)) throw new ErroGlpi("Grupo inválido em GLPI_GRUPOS_EXCLUIDOS.");
      regra("71", "notequals", id, "AND");
      regra("8", "notequals", id, "AND");
    }
    regra("71", "equals", grupo, "OR");
  }
  q.set("criteria[1][link]", "AND");
  const meta = new Map<string, number>();
  let proximo = 1 + Math.max(-1, ...Array.from(original.keys(), (k) => Number(/^criteria\[(\d+)\]/.exec(k)?.[1] ?? -1)));
  for (const [k, v] of original) {
    const m = /^metacriteria\[(\d+)\](.*)$/.exec(k);
    if (m) {
      if (!meta.has(m[1])) meta.set(m[1], proximo++);
      const prefixo = `criteria[1][criteria][${meta.get(m[1])}]`;
      q.set(`${prefixo}[meta]`, "1");
      q.append(prefixo + m[2], v);
    } else {
      q.append(k.replace(/^criteria\[/, "criteria[1][criteria]["), v);
    }
  }
  return q;
}

/**
 * Chamados não solucionados que o dono deve ver: os atribuídos a ele e, quando há
 * categoria configurada, também os da categoria que ainda não têm técnico.
 */
export async function chamadosAbertos(): Promise<ChamadoResumo[]> {
  return comSessao(async (get) => {
    if (!meuIdCache) {
      const s = await get<{ session: { glpiID: number } }>("getFullSession");
      meuIdCache = s.session.glpiID;
    }
    const buscar = async (tecnico: { searchtype: string; value: string }) => {
      const q = new URLSearchParams({
        "criteria[0][field]": "12",
        "criteria[0][searchtype]": "equals",
        "criteria[0][value]": "notold",
        "criteria[1][link]": "AND",
        "criteria[1][field]": "5",
        "criteria[1][searchtype]": tecnico.searchtype,
        "criteria[1][value]": tecnico.value,
        range: "0-199",
      });
      if (CATEGORIA) {
        q.set("criteria[2][link]", "AND");
        q.set("criteria[2][field]", "7");
        q.set("criteria[2][searchtype]", "under");
        q.set("criteria[2][value]", String(CATEGORIA));
      }
      ["2", "1", "12", "3", "15", "19", "4", "7"].forEach((c, i) => q.set(`forcedisplay[${i}]`, c));
      const r = await get<{ totalcount: number; data?: Record<string, unknown>[] }>(`search/Ticket?${q}`);
      return r.data ?? [];
    };

    const meus = await buscar({ searchtype: "equals", value: String(meuIdCache) });
    // "contains ^$" = campo técnico vazio
    const semDono = CATEGORIA ? await buscar({ searchtype: "contains", value: "^$" }) : [];
    const meusNumeros = new Set(meus.map((l) => Number(l["2"])));
    const linhas = [...meus, ...semDono.filter((l) => !meusNumeros.has(Number(l["2"])))];

    // a busca devolve o id do requerente (e às vezes da categoria): troca por nomes
    const ehId = (v: string | null): v is string => !!v && /^\d+$/.test(v);
    const idsUsuario = [...new Set(linhas.map((l) => primeiro(l["4"])).filter(ehId))];
    const idsCategoria = [...new Set(linhas.map((l) => primeiro(l["7"])).filter(ehId))];
    const nomes = await resolverNomes(get, [
      ...idsUsuario.map((id) => ({ tipo: "User", id })),
      ...idsCategoria.map((id) => ({ tipo: "ITILCategory", id })),
    ]);
    const traduzir = (tipo: string, v: string | null) => (ehId(v) ? (nomes.get(`${tipo}:${v}`) ?? null) : v ? decodificar(v) : null);

    return linhas.map((l) => ({
      numero: Number(l["2"]),
      titulo: decodificar(String(l["1"] ?? "")),
      status: Number(l["12"]),
      prioridade: Number(l["3"]),
      abertoEm: dataGlpi(primeiro(l["15"])),
      atualizadoEm: dataGlpi(primeiro(l["19"])),
      requerente: traduzir("User", primeiro(l["4"])),
      categoria: traduzir("ITILCategory", primeiro(l["7"])),
      meu: meusNumeros.has(Number(l["2"])),
    }));
  });
}

export type ChamadoDoPeriodo = {
  numero: number;
  titulo: string;
  status: number;
  /** data da solução (encerrados) ou da última atualização (abertos) */
  data: Date | null;
  categoria: string | null;
};

/**
 * Para o relatório: chamados atribuídos ao dono, de qualquer categoria, que foram
 * solucionados no período (campo 17 = data da solução) e os que seguem abertos.
 */
export async function chamadosDoPeriodo(de: string, ate: string): Promise<{ encerrados: ChamadoDoPeriodo[]; abertos: ChamadoDoPeriodo[] }> {
  return comSessao(async (get) => {
    if (!meuIdCache) {
      const s = await get<{ session: { glpiID: number } }>("getFullSession");
      meuIdCache = s.session.glpiID;
    }
    const buscar = async (criterios: [string, string, string][], campoData: string) => {
      const q = new URLSearchParams({ range: "0-399" });
      criterios.forEach(([campo, tipo, valor], i) => {
        if (i) q.set(`criteria[${i}][link]`, "AND");
        q.set(`criteria[${i}][field]`, campo);
        q.set(`criteria[${i}][searchtype]`, tipo);
        q.set(`criteria[${i}][value]`, valor);
      });
      ["2", "1", "12", campoData, "7"].forEach((c, i) => q.set(`forcedisplay[${i}]`, c));
      const r = await get<{ data?: Record<string, unknown>[] }>(`search/Ticket?${q}`);
      return (r.data ?? []).map((l) => ({ l, data: dataGlpi(primeiro(l[campoData])) }));
    };
    const eu = String(meuIdCache);
    const [enc, abe] = await Promise.all([
      buscar([["5", "equals", eu], ["17", "morethan", `${de} 00:00:00`], ["17", "lessthan", `${ate} 23:59:59`]], "17"),
      buscar([["12", "equals", "notold"], ["5", "equals", eu]], "19"),
    ]);
    const ehId = (v: string | null): v is string => !!v && /^\d+$/.test(v);
    const idsCategoria = [...new Set([...enc, ...abe].map(({ l }) => primeiro(l["7"])).filter(ehId))];
    const nomes = await resolverNomes(get, idsCategoria.map((id) => ({ tipo: "ITILCategory", id })));
    const montar = ({ l, data }: { l: Record<string, unknown>; data: Date | null }): ChamadoDoPeriodo => {
      const c = primeiro(l["7"]);
      return {
        numero: Number(l["2"]),
        titulo: decodificar(String(l["1"] ?? "")),
        status: Number(l["12"]),
        data,
        categoria: ehId(c) ? (nomes.get(`ITILCategory:${c}`) ?? null) : c ? decodificar(c) : null,
      };
    };
    const porData = (a: ChamadoDoPeriodo, b: ChamadoDoPeriodo) => (a.data?.getTime() ?? 0) - (b.data?.getTime() ?? 0);
    return { encerrados: enc.map(montar).sort(porData), abertos: abe.map(montar).sort((a, b) => a.numero - b.numero) };
  });
}

// ---------- GLPI real e filtros por link (D-37) ----------

const RAIZ = process.env.GLPI_URL ? process.env.GLPI_URL.replace(/\/+$/, "") : null;

/** Endereços do GLPI de verdade, vindos da configuração (nunca inventados nem com credencial). */
export function enderecosGlpi(): { lista: string; chamado: string } | null {
  if (!RAIZ) return null;
  // `chamado` termina em "id=": a tela completa com o número
  return { lista: `${RAIZ}/front/ticket.php`, chamado: `${RAIZ}/front/ticket.form.php?id=` };
}

const CHAVE_PERMITIDA = /^(criteria|metacriteria)(\[\d{1,3}\])(\[[a-z_]{1,20}\]|\[\d{1,3}\]){1,4}$/;

/**
 * Do endereço da lista de chamados do GLPI (com os filtros que a pessoa montou lá), tira só os
 * critérios da busca. Recusa outro host, outra tela e qualquer chave fora da lista: o que sai daqui
 * vai para a API e para o banco.
 */
export function criteriosDoLink(link: string): string {
  let u: URL;
  try {
    u = new URL(link.trim());
  } catch {
    throw new ErroGlpi("Isso não parece um endereço. Copie da barra do navegador, na lista de chamados do GLPI.");
  }
  if (RAIZ && u.host !== new URL(RAIZ).host) throw new ErroGlpi("O endereço não é do GLPI configurado.");
  if (!/\/front\/ticket\.php$/.test(u.pathname)) throw new ErroGlpi("Use o endereço da lista de chamados do GLPI (…/front/ticket.php com os filtros).");
  const q = new URLSearchParams();
  for (const [k, v] of u.searchParams) {
    if (v.length > 200) continue;
    if (CHAVE_PERMITIDA.test(k) || ((k === "sort" || k === "order") && /^[A-Za-z0-9]{1,10}$/.test(v))) q.append(k, v);
  }
  if (![...q.keys()].some((k) => k.startsWith("criteria") || k.startsWith("metacriteria")))
    throw new ErroGlpi("O endereço não tem filtro. No GLPI, monte a busca, clique em Pesquisar e copie o endereço de novo.");
  return q.toString();
}

/** Converte linhas da busca de chamados em resumos, com nomes no lugar dos ids. */
async function resumir(get: Get, linhas: Record<string, unknown>[], meuId: number | null): Promise<ChamadoResumo[]> {
  const ehId = (v: string | null): v is string => !!v && /^\d+$/.test(v);
  const idsUsuario = [...new Set(linhas.map((l) => primeiro(l["4"])).filter(ehId))];
  const idsCategoria = [...new Set(linhas.map((l) => primeiro(l["7"])).filter(ehId))];
  const nomes = await resolverNomes(get, [
    ...idsUsuario.map((id) => ({ tipo: "User", id })),
    ...idsCategoria.map((id) => ({ tipo: "ITILCategory", id })),
  ]);
  const traduzir = (tipo: string, v: string | null) => (ehId(v) ? (nomes.get(`${tipo}:${v}`) ?? null) : v ? decodificar(v) : null);
  const tecnicos = (v: unknown) => (Array.isArray(v) ? v.map(String) : v == null ? [] : [String(v)]);
  return linhas.map((l) => ({
    numero: Number(l["2"]),
    titulo: decodificar(String(l["1"] ?? "")),
    status: Number(l["12"]),
    prioridade: Number(l["3"]),
    abertoEm: dataGlpi(primeiro(l["15"])),
    atualizadoEm: dataGlpi(primeiro(l["19"])),
    requerente: traduzir("User", primeiro(l["4"])),
    categoria: traduzir("ITILCategory", primeiro(l["7"])),
    meu: meuId != null && tecnicos(l["5"]).includes(String(meuId)),
  }));
}

/** Roda pela API (só leitura) a mesma busca de um filtro salvo. Até 200 chamados. */
export async function buscarPorCriterios(criterios: string): Promise<{ total: number; chamados: ChamadoResumo[] }> {
  return comSessao(async (get) => {
    if (!meuIdCache) {
      const s = await get<{ session: { glpiID: number } }>("getFullSession");
      meuIdCache = s.session.glpiID;
    }
    const q = new URLSearchParams(criterios);
    q.set("range", "0-199");
    ["2", "1", "12", "3", "15", "19", "4", "7", "5"].forEach((c, i) => q.set(`forcedisplay[${i}]`, c));
    const r = await get<{ totalcount: number; data?: Record<string, unknown>[] }>(`search/Ticket?${daFilaTi(q)}`);
    const linhas = (r.data ?? []).filter((l) => Number.isInteger(Number(l["2"])));
    return { total: r.totalcount ?? linhas.length, chamados: await resumir(get, linhas, meuIdCache) };
  });
}

export type GrupoPainel = "novos" | "atendimento" | "pendentes";

/**
 * Termos que, no título ou na descrição, trazem para a triagem um chamado fora da categoria
 * acompanhada (GLPI_TERMOS_TRIAGEM, separados por vírgula; vazio = nenhum).
 */
const TERMOS_TRIAGEM = (process.env.GLPI_TERMOS_TRIAGEM ?? "").split(",").map((s) => s.trim()).filter(Boolean);

/**
 * Painel de chamados (só leitura):
 * Novos = status Novo e (categoria acompanhada ou menção a um dos termos de triagem);
 * Em atendimento = Atribuído ou Planejado em que o dono é
 * técnico, requerente ou observador; Pendentes = status Pendente na categoria acompanhada ou
 * vinculados ao dono.
 */
export async function chamadosDoPainel(): Promise<Record<GrupoPainel, { total: number; chamados: ChamadoResumo[] }>> {
  return comSessao(async (get) => {
    if (!meuIdCache) {
      const s = await get<{ session: { glpiID: number } }>("getFullSession");
      meuIdCache = s.session.glpiID;
    }
    const eu = String(meuIdCache);
    type Crit = [string, string, string];
    const buscarLinhas = async (criterios: Crit[]) => {
      const q = new URLSearchParams({ range: "0-199", sort: "19", order: "DESC" });
      criterios.forEach(([campo, tipo, valor], i) => {
        if (i) q.set(`criteria[${i}][link]`, "AND");
        q.set(`criteria[${i}][field]`, campo);
        q.set(`criteria[${i}][searchtype]`, tipo);
        q.set(`criteria[${i}][value]`, valor);
      });
      ["2", "1", "12", "3", "15", "19", "4", "7", "5"].forEach((c, i) => q.set(`forcedisplay[${i}]`, c));
      const r = await get<{ data?: Record<string, unknown>[] }>(`search/Ticket?${daFilaTi(q)}`);
      return (r.data ?? []).filter((l) => Number.isInteger(Number(l["2"])));
    };
    // união de várias buscas (o GLPI não faz OR entre campos de forma simples), sem repetir número
    const uniao = async (buscas: Crit[][]) => {
      const porNumero = new Map<number, Record<string, unknown>>();
      for (const linhas of await Promise.all(buscas.map(buscarLinhas))) for (const l of linhas) porNumero.set(Number(l["2"]), l);
      const linhas = [...porNumero.values()];
      return { total: linhas.length, chamados: (await resumir(get, linhas, meuIdCache)).sort((x, y) => (y.atualizadoEm?.getTime() ?? 0) - (x.atualizadoEm?.getTime() ?? 0)) };
    };
    const comCategoria = (c: Crit[]): Crit[] => (CATEGORIA ? [...c, ["7", "under", String(CATEGORIA)]] : c);
    const vinculos = (status: string): Crit[][] => ["5", "4", "66"].map((campo) => [["12", "equals", status], [campo, "equals", eu]] as Crit[]);

    const [novos, a2, a3, pend] = await Promise.all([
      uniao([
        ...(CATEGORIA ? [comCategoria([["12", "equals", "1"]])] : []),
        ...TERMOS_TRIAGEM.flatMap((t) => (["1", "21"] as const).map((campo): Crit[] => [["12", "equals", "1"], [campo, "contains", t]])),
      ]),
      uniao(vinculos("2")),
      uniao(vinculos("3")),
      uniao([comCategoria([["12", "equals", "4"]]), ...vinculos("4")]),
    ]);
    const porData = (x: ChamadoResumo, y: ChamadoResumo) => (y.atualizadoEm?.getTime() ?? 0) - (x.atualizadoEm?.getTime() ?? 0);
    const atendimento = new Map([...a2.chamados, ...a3.chamados].map((c) => [c.numero, c]));
    return { novos, atendimento: { total: atendimento.size, chamados: [...atendimento.values()].sort(porData) }, pendentes: pend };
  });
}

/** Status atual no GLPI de chamados escolhidos (inclusive solucionados e fechados). */
export async function statusDosChamados(numeros: number[]): Promise<Map<number, number>> {
  const mapa = new Map<number, number>();
  const unicos = [...new Set(numeros.filter((n) => Number.isInteger(n) && n > 0))];
  if (!unicos.length) return mapa;
  return comSessao(async (get) => {
    for (let i = 0; i < unicos.length; i += 40) {
      const q = new URLSearchParams();
      unicos.slice(i, i + 40).forEach((n, j) => {
        if (j) q.set(`criteria[${j}][link]`, "OR");
        q.set(`criteria[${j}][field]`, "2");
        q.set(`criteria[${j}][searchtype]`, "equals");
        q.set(`criteria[${j}][value]`, String(n));
      });
      q.set("range", "0-49");
      q.set("forcedisplay[0]", "2");
      q.set("forcedisplay[1]", "12");
      const r = await get<{ data?: Record<string, unknown>[] }>(`search/Ticket?${q}`);
      for (const l of r.data ?? []) mapa.set(Number(l["2"]), Number(l["12"]));
    }
    return mapa;
  });
}

/** Nomes legíveis de usuários ("Nome Sobrenome") e categorias (caminho completo), numa só chamada. */
async function resolverNomes(get: Get, itens: { tipo: string; id: string }[]): Promise<Map<string, string>> {
  const mapa = new Map<string, string>();
  if (!itens.length) return mapa;
  const q = new URLSearchParams();
  itens.forEach((it, i) => {
    q.set(`items[${i}][itemtype]`, it.tipo);
    q.set(`items[${i}][items_id]`, it.id);
  });
  try {
    const r = await get<Item[]>(`getMultipleItems?${q}`);
    lista(r).forEach((o, i) => {
      const it = itens[i];
      if (!it || !o) return;
      const n =
        it.tipo === "User"
          ? [o.firstname, o.realname].filter((x) => typeof x === "string" && x).join(" ") || String(o.name ?? "")
          : String(o.completename ?? o.name ?? "");
      if (n) mapa.set(`${it.tipo}:${it.id}`, decodificar(n));
    });
  } catch {
    // sem nomes, a tela mostra só o que já tem
  }
  return mapa;
}

export type Lancamento = {
  tipo: "abertura" | "acompanhamento" | "tarefa" | "solucao";
  data: Date | null;
  autor: string | null;
  texto: string;
  privado: boolean;
};

export type DocumentoGlpi = { id: number; nome: string; mime: string; imagem: boolean };

export type ChamadoCompleto = {
  numero: number;
  titulo: string;
  status: number;
  prioridade: number;
  categoria: string | null;
  abertoEm: Date | null;
  requerentes: string[];
  linha: Lancamento[];
  documentos: DocumentoGlpi[];
};

const cache = new Map<number, { quando: number; valor: ChamadoCompleto }>();
const VALIDADE_MS = 2 * 60_000;

/** Chamado, linha do tempo (acompanhamentos, tarefas, solução) e anexos. Guardado por 2 minutos. */
export async function chamadoCompleto(numero: number, forcar = false): Promise<ChamadoCompleto> {
  const c = cache.get(numero);
  if (!forcar && c && Date.now() - c.quando < VALIDADE_MS) return c.valor;

  const valor = await comSessao(async (get) => {
    const t = await get<Item>(`Ticket/${numero}?expand_dropdowns=true`);
    const [usuarios, acomp, tarefas, solucoes, docsChamado] = await Promise.all([
      get<unknown>(`Ticket/${numero}/Ticket_User?expand_dropdowns=true`).catch(() => []),
      get<unknown>(`Ticket/${numero}/ITILFollowup?expand_dropdowns=true&range=0-199`).catch(() => []),
      get<unknown>(`Ticket/${numero}/TicketTask?expand_dropdowns=true&range=0-199`).catch(() => []),
      get<unknown>(`Ticket/${numero}/ITILSolution?expand_dropdowns=true`).catch(() => []),
      get<unknown>(`Ticket/${numero}/Document_Item?range=0-199`).catch(() => []),
    ]);

    // anexos dos acompanhamentos também contam como evidência do chamado
    const docsAcomp = await Promise.all(
      lista(acomp).map((a) => get<unknown>(`ITILFollowup/${a.id}/Document_Item`).catch(() => [])),
    );
    const idsDocs = [...new Set([...lista(docsChamado), ...docsAcomp.flatMap(lista)].map((d) => Number(d.documents_id)).filter(Boolean))];
    const documentos = (
      await Promise.all(idsDocs.map((id) => get<Item>(`Document/${id}`).catch(() => null)))
    )
      .filter((d): d is Item => d !== null)
      .map((d) => {
        const mime = String(d.mime ?? "application/octet-stream");
        return { id: Number(d.id), nome: decodificar(String(d.filename ?? d.name ?? `documento-${d.id}`)), mime, imagem: /^image\/(png|jpe?g|gif|webp)$/i.test(mime) };
      });

    const linha: Lancamento[] = [
      { tipo: "abertura" as const, data: dataGlpi(t.date as string), autor: nome(t.users_id_recipient), texto: textoDoHtml(t.content as string), privado: false },
      ...lista(acomp).map((a) => ({
        tipo: "acompanhamento" as const,
        data: dataGlpi(a.date as string),
        autor: nome(a.users_id),
        texto: textoDoHtml(a.content as string),
        privado: Number(a.is_private) === 1,
      })),
      ...lista(tarefas).map((a) => ({
        tipo: "tarefa" as const,
        data: dataGlpi(a.date as string),
        autor: nome(a.users_id_tech) ?? nome(a.users_id),
        texto: textoDoHtml(a.content as string),
        privado: Number(a.is_private) === 1,
      })),
      ...lista(solucoes).map((a) => ({
        tipo: "solucao" as const,
        data: dataGlpi(a.date_creation as string),
        autor: nome(a.users_id),
        texto: textoDoHtml(a.content as string),
        privado: false,
      })),
    ].sort((a, b) => (a.data?.getTime() ?? 0) - (b.data?.getTime() ?? 0));

    return {
      numero,
      titulo: decodificar(String(t.name ?? "")),
      status: Number(t.status),
      prioridade: Number(t.priority),
      categoria: nome(t.itilcategories_id),
      abertoEm: dataGlpi(t.date as string),
      requerentes: lista(usuarios).filter((u) => Number(u.type) === 1).map((u) => nome(u.users_id)).filter((n): n is string => !!n),
      linha,
      documentos,
    };
  });

  cache.set(numero, { quando: Date.now(), valor });
  return valor;
}

/** Baixa um anexo, conferindo antes que ele pertence ao chamado. */
export async function baixarDocumento(numero: number, docId: number): Promise<{ bytes: ArrayBuffer; mime: string; nome: string }> {
  const c = await chamadoCompleto(numero);
  const doc = c.documentos.find((d) => d.id === docId);
  if (!doc) throw new ErroGlpi("anexo não pertence a este chamado");
  const { bytes } = await comSessao((_get, getBin) => getBin(`Document/${docId}`));
  return { bytes, mime: doc.mime, nome: doc.nome };
}
