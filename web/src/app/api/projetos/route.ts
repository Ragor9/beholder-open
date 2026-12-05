import { mesmaOrigem, recusaDaRota } from "@/lib/acesso";
import { ehGuilda } from "@/lib/guildas";
import { atualizarProjeto, criarProjeto } from "@/lib/projetos";

// Projetos da guilda (administrador): criar, editar, arquivar. A pasta precisa existir nesta máquina.

function erro(e: unknown) {
  const msg = e && typeof e === "object" && "issues" in e ? ((e as { issues: { message: string }[] }).issues[0]?.message ?? "Dados inválidos") : e instanceof Error ? e.message : "Algo deu errado";
  return Response.json({ erro: msg }, { status: 400 });
}

type Corpo = { guilda?: unknown; id?: unknown; nome?: unknown; pasta?: unknown; descricao?: unknown; agentePadrao?: unknown; ativo?: unknown; modo?: unknown };
const texto = (v: unknown) => (typeof v === "string" ? v : undefined);

export async function POST(req: Request) {
  const recusa = await recusaDaRota("projetos.gerir");
  if (recusa) return recusa;
  if (!mesmaOrigem(req)) return Response.json({ erro: "Origem não permitida" }, { status: 403 });
  const c = ((await req.json().catch(() => null)) ?? {}) as Corpo;
  const guilda = String(c.guilda ?? "");
  if (!ehGuilda(guilda)) return Response.json({ erro: "Espaço de trabalho desconhecido" }, { status: 400 });
  try {
    const p = await criarProjeto(guilda, { nome: texto(c.nome) ?? "", pasta: texto(c.pasta) ?? "", descricao: texto(c.descricao), agentePadrao: texto(c.agentePadrao) as "claude-code" | "codex" | undefined, modo: c.modo === "edicao" ? "edicao" : "leitura" });
    return Response.json({ ok: true, id: p.id });
  } catch (e) {
    return erro(e);
  }
}

export async function PATCH(req: Request) {
  const recusa = await recusaDaRota("projetos.gerir");
  if (recusa) return recusa;
  if (!mesmaOrigem(req)) return Response.json({ erro: "Origem não permitida" }, { status: 403 });
  const c = ((await req.json().catch(() => null)) ?? {}) as Corpo;
  const guilda = String(c.guilda ?? "");
  const id = Number(c.id);
  if (!ehGuilda(guilda) || !Number.isInteger(id) || id <= 0) return Response.json({ erro: "Projeto inválido" }, { status: 400 });
  try {
    await atualizarProjeto(guilda, id, {
      nome: texto(c.nome),
      pasta: texto(c.pasta),
      descricao: texto(c.descricao),
      agentePadrao: texto(c.agentePadrao) as "claude-code" | "codex" | undefined,
      ativo: typeof c.ativo === "boolean" ? c.ativo : undefined,
      modo: c.modo === "leitura" || c.modo === "edicao" ? c.modo : undefined,
    });
    return Response.json({ ok: true });
  } catch (e) {
    return erro(e);
  }
}
