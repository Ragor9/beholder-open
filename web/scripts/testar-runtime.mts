// Runtime de agentes (etapa 3), de ponta a ponta, com o AGENTE FALSO (não gasta assinatura):
//   servidor de teste com GUILDBOARD_AGENTE_FALSO=1 e banco vazio, depois de testar-acesso.mts
//   (que cria o administrador e grava a sessão em GB_TESTE_SESSAO):
//   npx tsx scripts/testar-runtime.mts http://localhost:3200 <arquivo-da-sessao>
import { readFileSync } from "node:fs";

const [base = "http://localhost:3200", arquivoSessao = ""] = process.argv.slice(2);
const token = readFileSync(arquivoSessao, "utf8").trim();
const COOKIE = { Cookie: `gb-sessao=${token}` };
const ORIGEM = { Origin: base, ...COOKIE };
let falhas = 0;

async function caso(nome: string, fn: () => Promise<boolean>) {
  let ok = false;
  try {
    ok = await fn();
  } catch (e) {
    console.log(`  erro: ${e instanceof Error ? e.message : e}`);
  }
  console.log(`${ok ? "ok   " : "FALHA"} ${nome}`);
  if (!ok) falhas++;
}
const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Ev = { seq: number; tipo: string; dados: Record<string, unknown> };

/** Lê o SSE até o "fim" ou até `ms` (simula fechar o navegador no meio). */
async function ouvir(execucaoId: number, desde = 0, ms = 30_000, cabecalhos: Record<string, string> = {}): Promise<Ev[]> {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  const evs: Ev[] = [];
  try {
    const r = await fetch(`${base}/api/execucoes/${execucaoId}/eventos?desde=${desde}`, { headers: { ...COOKIE, ...cabecalhos }, signal: ac.signal });
    if (!r.ok || !r.body) throw new Error(`HTTP ${r.status}`);
    const leitor = r.body.pipeThrough(new TextDecoderStream()).getReader();
    let resto = "";
    for (;;) {
      const { value, done } = await leitor.read();
      if (done) break;
      resto += value;
      const blocos = resto.split("\n\n");
      resto = blocos.pop() ?? "";
      for (const b of blocos) {
        const dado = b.split("\n").find((l) => l.startsWith("data: "));
        if (!dado) continue;
        const ev = JSON.parse(dado.slice(6)) as Ev;
        evs.push(ev);
        if (ev.tipo === "fim" || ev.tipo === "encerrado") {
          ac.abort();
          return evs;
        }
      }
    }
  } catch (e) {
    if (!ac.signal.aborted) throw e;
  } finally {
    clearTimeout(t);
  }
  return evs;
}

async function pedir(mensagem: string, sessaoId: number | null = null) {
  const r = await fetch(`${base}/api/escriba`, { method: "POST", headers: { ...ORIGEM, "Content-Type": "application/json" }, body: JSON.stringify({ guilda: "trabalho", mensagem, sessaoId }) });
  const j = (await r.json()) as { sessaoId: number; execucaoId: number; erro?: string };
  if (!r.ok) throw new Error(j.erro ?? `HTTP ${r.status}`);
  return j;
}
async function historico(sessaoId: number) {
  const r = await fetch(`${base}/api/sessoes-agente/${sessaoId}?guilda=trabalho`, { headers: COOKIE });
  return ((await r.json()) as { itens: { execucaoId: number; estado: string; texto: string; erro: string | null; ferramentas: unknown[] }[] }).itens;
}
const textoDe = (evs: Ev[]) => evs.filter((e) => e.tipo === "texto").map((e) => String(e.dados.v)).join("");
const fimDe = (evs: Ev[]) => evs.find((e) => e.tipo === "fim")?.dados ?? null;

// 1. pedido simples
const a = await pedir("olá, teste");
const evA = await ouvir(a.execucaoId);
await caso("pedido entra na fila e o agente responde até o fim", async () => fimDe(evA)?.estado === "concluida" && textoDe(evA) === "parte 1 parte 2 parte 3 ");
await caso("eventos chegam em ordem, com sessão, passo e consumo", async () => {
  const tipos = evA.map((e) => e.tipo);
  return evA.every((e, i) => e.seq === i + 1) && tipos[0] === "sessao" && tipos.includes("ferramenta") && tipos.includes("uso");
});
await caso("histórico da conversa vem do servidor", async () => {
  const h = await historico(a.sessaoId);
  return h.length === 1 && h[0].estado === "concluida" && h[0].texto === "parte 1 parte 2 parte 3 " && h[0].ferramentas.length === 1;
});

// 2. fechar no meio e voltar: a execução continua sem ninguém olhando
const b = await pedir("devagar, por favor", a.sessaoId);
const parcial = await ouvir(b.execucaoId, 0, 2000);
await caso("fechei no meio: tinha só parte da resposta", async () => !fimDe(parcial) && textoDe(parcial).length > 0);
await dormir(6500);
await caso("sem ninguém olhando, a execução terminou no servidor", async () => (await historico(a.sessaoId)).find((i) => i.execucaoId === b.execucaoId)?.estado === "concluida");
const resto = await ouvir(b.execucaoId, parcial.at(-1)!.seq);
await caso("ao voltar, recebo só o que faltou e a resposta fecha inteira", async () => {
  const todo = textoDe(parcial) + textoDe(resto);
  return resto[0].seq === parcial.at(-1)!.seq + 1 && fimDe(resto)?.estado === "concluida" && todo === Array.from({ length: 12 }, (_, i) => `parte ${i + 1} `).join("");
});
await caso("retomada também pelo Last-Event-ID (reconexão do navegador)", async () => {
  const r = await ouvir(b.execucaoId, 0, 5000, { "Last-Event-ID": String(parcial.at(-1)!.seq) });
  return r[0]?.seq === parcial.at(-1)!.seq + 1;
});

// 3. parar
const c = await pedir("devagar, vou parar");
await dormir(1200);
await caso("parar mata o agente e fecha como parada", async () => {
  const r = await fetch(`${base}/api/execucoes/${c.execucaoId}/parar`, { method: "POST", headers: ORIGEM });
  const evs = await ouvir(c.execucaoId);
  const h = await historico(c.sessaoId);
  return r.ok && fimDe(evs)?.estado === "parada" && h[0].estado === "parada" && textoDe(evs).split("parte").length - 1 < 12;
});

// 4. fila: uma por conversa, duas no total
const d1 = await pedir("devagar 1");
const d2 = await pedir("devagar 2, mesma conversa", d1.sessaoId);
await dormir(800);
await caso("na mesma conversa, o segundo pedido espera o primeiro", async () => {
  const h = await historico(d1.sessaoId);
  return h[0].estado === "rodando" && h[1].estado === "na_fila";
});
const e1 = await pedir("devagar 3, outra conversa");
const e2 = await pedir("devagar 4, mais outra");
await dormir(800);
await caso("no máximo 2 rodando ao mesmo tempo; a terceira espera", async () => {
  const estados = [(await historico(d1.sessaoId))[0].estado, (await historico(e1.sessaoId))[0].estado, (await historico(e2.sessaoId))[0].estado];
  return estados.filter((s) => s === "rodando").length === 2 && estados.includes("na_fila");
});
await caso("a fila anda até o fim, na ordem", async () => {
  const fins = await Promise.all([d2, e1, e2].map((x) => ouvir(x.execucaoId, 0, 40_000)));
  const h = await historico(d1.sessaoId);
  return fins.every((f) => fimDe(f)?.estado === "concluida") && h.map((i) => i.estado).join() === "concluida,concluida";
});

// 5. erro e acesso
const f = await pedir("falhe, por favor");
await caso("falha do agente fecha como erro, com a mensagem", async () => {
  const evs = await ouvir(f.execucaoId);
  return fimDe(evs)?.estado === "erro" && fimDe(evs)?.erro === "Falha simulada";
});
await caso("sem sessão não acompanha execução", async () => (await fetch(`${base}/api/execucoes/${a.execucaoId}/eventos`, { redirect: "manual" })).status === 401);
await caso("parar exige pedido da própria página", async () => (await fetch(`${base}/api/execucoes/${a.execucaoId}/parar`, { method: "POST", headers: COOKIE })).status === 403);
await caso("conversa de outra guilda não abre", async () => (await fetch(`${base}/api/sessoes-agente/${a.sessaoId}?guilda=pessoal`, { headers: COOKIE })).status === 404);
// a barra mostra as 5 mais recentes de cada projeto: a última conversa criada tem de estar lá
await caso("a conversa aparece na barra lateral com o título do pedido", async () => (await (await fetch(`${base}/trabalho/quadro`, { headers: COOKIE })).text()).includes("falhe, por favor"));

// 6. aprovações (etapa 4): o agente pede permissão e espera o dono
/** Ouve até aparecer um pedido de permissão; devolve o id. */
async function esperarPedido(execucaoId: number): Promise<number> {
  for (let i = 0; i < 40; i++) {
    const evs = await ouvir(execucaoId, 0, 700);
    const p = evs.find((e) => e.tipo === "aprovacao");
    if (p) return Number(p.dados.id);
  }
  throw new Error("o pedido de permissão não chegou");
}
const decidir = (id: number, permitir: boolean, cab: Record<string, string> = ORIGEM) =>
  fetch(`${base}/api/aprovacoes/${id}`, { method: "POST", headers: { ...cab, "Content-Type": "application/json" }, body: JSON.stringify({ permitir }) });

const g1 = await pedir("preciso de permissão para rodar o comando");
const id1 = await esperarPedido(g1.execucaoId);
await caso("agente fica esperando enquanto o pedido está aberto", async () => (await historico(g1.sessaoId))[0].estado === "rodando");
await caso("decidir exige pedido da própria página", async () => (await decidir(id1, true, COOKIE)).status === 403);
await caso("permitir libera o agente, que segue e termina", async () => {
  const r = await decidir(id1, true);
  const evs = await ouvir(g1.execucaoId);
  return r.ok && textoDe(evs).includes("comando permitido") && fimDe(evs)?.estado === "concluida" && evs.some((e) => e.tipo === "aprovacao-decidida" && e.dados.estado === "permitida");
});
await caso("decidir de novo o mesmo pedido é recusado", async () => (await decidir(id1, false)).status === 409);
const g2 = await pedir("permissão de novo, por favor");
const id2 = await esperarPedido(g2.execucaoId);
await caso("negar faz o agente seguir sem a ação", async () => {
  await decidir(id2, false);
  const evs = await ouvir(g2.execucaoId);
  return textoDe(evs).includes("comando negado (O dono negou)") && fimDe(evs)?.estado === "concluida";
});
const g3 = await pedir("permissão, mas vou parar");
await esperarPedido(g3.execucaoId);
await caso("parar com pedido aberto encerra e o pedido expira", async () => {
  await fetch(`${base}/api/execucoes/${g3.execucaoId}/parar`, { method: "POST", headers: ORIGEM });
  const evs = await ouvir(g3.execucaoId);
  const h = await historico(g3.sessaoId);
  const ap = (h[0] as unknown as { aprovacoes: { estado: string }[] }).aprovacoes;
  return fimDe(evs)?.estado === "parada" && ap.length === 1 && ap[0].estado === "expirada";
});
await caso("histórico guarda as decisões", async () => {
  const h1 = (await historico(g1.sessaoId))[0] as unknown as { aprovacoes: { estado: string; ferramenta: string; resumo: string }[] };
  return h1.aprovacoes[0].estado === "permitida" && h1.aprovacoes[0].ferramenta === "Bash" && h1.aprovacoes[0].resumo === "echo teste";
});
await caso("sem sessão não decide pedido", async () => (await fetch(`${base}/api/aprovacoes/${id1}`, { method: "POST", headers: { Origin: base, "Content-Type": "application/json" }, body: "{}" })).status === 401);

// 7. consumo
await caso("/consumo soma os tokens de hoje e traz as janelas", async () => {
  const j = (await (await fetch(`${base}/api/consumo`, { headers: COOKIE })).json()) as { hoje: { modelo: string; saida: number }[]; limites: { janela: string; utilizacao: number }[] };
  return j.hoje.some((c) => c.modelo === "modelo-de-teste" && c.saida >= 20) && j.limites.some((l) => l.janela === "5h" && l.utilizacao === 0.42);
});

// 8. agente por conversa e /resume (etapa 5)
async function pedirCom(corpo: Record<string, unknown>) {
  const r = await fetch(`${base}/api/escriba`, { method: "POST", headers: { ...ORIGEM, "Content-Type": "application/json" }, body: JSON.stringify({ guilda: "trabalho", ...corpo }) });
  return { status: r.status, j: (await r.json()) as { sessaoId: number; execucaoId: number; provedor?: string; erro?: string } };
}
async function sessaoDe(id: number) {
  const r = await fetch(`${base}/api/sessoes-agente/${id}?guilda=trabalho`, { headers: COOKIE });
  return ((await r.json()) as { sessao: { provedor: string; idExterno: string | null } }).sessao;
}
const cx = await pedirCom({ mensagem: "oi pelo codex", agente: "codex" });
await caso("conversa nova com o Codex fica marcada como Codex", async () => {
  await ouvir(cx.j.execucaoId);
  return cx.status === 200 && cx.j.provedor === "codex" && (await sessaoDe(cx.j.sessaoId)).provedor === "codex";
});
await caso("continuar a conversa mantém o agente dela (mesmo pedindo outro)", async () => {
  const r = await pedirCom({ mensagem: "de novo", sessaoId: cx.j.sessaoId, agente: "claude-code" });
  await ouvir(r.j.execucaoId);
  return r.j.provedor === "codex";
});
await caso("consumo separa o Codex", async () => {
  const j = (await (await fetch(`${base}/api/consumo`, { headers: COOKIE })).json()) as { hoje: { provedor: string }[] };
  return j.hoje.some((c) => c.provedor === "codex") && j.hoje.some((c) => c.provedor === "claude-code");
});
await caso("agente desconhecido cai no padrão do projeto", async () => {
  const r = await pedirCom({ mensagem: "qual agente?", agente: "gemini" });
  await ouvir(r.j.execucaoId);
  return r.j.provedor === "claude-code";
});
const ID_CLI = "0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0";
const rs = await pedirCom({ mensagem: "continuando do CLI", retomar: ID_CLI });
await caso("/resume <id> continua a sessão do CLI (o agente recebe o id)", async () => {
  const evs = await ouvir(rs.j.execucaoId);
  return rs.status === 200 && (await sessaoDe(rs.j.sessaoId)).idExterno === ID_CLI && evs.some((e) => e.tipo === "sessao" && e.dados.id === ID_CLI);
});
await caso("retomar o mesmo id de novo abre a mesma conversa", async () => {
  const r = await pedirCom({ mensagem: "de novo do CLI", retomar: ID_CLI });
  await ouvir(r.j.execucaoId);
  return r.j.sessaoId === rs.j.sessaoId;
});
await caso("id de sessão inválido é recusado", async () => (await pedirCom({ mensagem: "x", retomar: "../etc;rm" })).status === 400);
await caso("id de sessão curto demais é recusado", async () => (await pedirCom({ mensagem: "x", retomar: "abc" })).status === 400);

console.log(falhas ? `\n${falhas} falha(s)` : "\nok: tudo como esperado");
process.exit(falhas ? 1 : 0);
