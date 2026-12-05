import { mesmaOrigem, recusaDaRota } from "@/lib/acesso";
import { ehGuilda } from "@/lib/guildas";
import { esquecerSessao, renomearSessao } from "@/lib/projetos";

// Sessões de agente da barra lateral: renomear (PATCH) e tirar da lista (DELETE).

async function ler(req: Request) {
  const c = ((await req.json().catch(() => null)) ?? {}) as { guilda?: unknown; id?: unknown; titulo?: unknown };
  const guilda = String(c.guilda ?? "");
  const id = Number(c.id);
  return { guilda, id, titulo: typeof c.titulo === "string" ? c.titulo : "", ok: ehGuilda(guilda) && Number.isInteger(id) && id > 0 };
}

function erro(e: unknown) {
  const msg = e && typeof e === "object" && "issues" in e ? ((e as { issues: { message: string }[] }).issues[0]?.message ?? "Dados inválidos") : e instanceof Error ? e.message : "Algo deu errado";
  return Response.json({ erro: msg }, { status: 400 });
}

export async function PATCH(req: Request) {
  const recusa = await recusaDaRota("escriba.usar");
  if (recusa) return recusa;
  if (!mesmaOrigem(req)) return Response.json({ erro: "Origem não permitida" }, { status: 403 });
  const d = await ler(req);
  if (!d.ok) return Response.json({ erro: "Sessão inválida" }, { status: 400 });
  try {
    await renomearSessao(d.guilda, d.id, d.titulo);
    return Response.json({ ok: true });
  } catch (e) {
    return erro(e);
  }
}

export async function DELETE(req: Request) {
  const recusa = await recusaDaRota("escriba.usar");
  if (recusa) return recusa;
  if (!mesmaOrigem(req)) return Response.json({ erro: "Origem não permitida" }, { status: 403 });
  const d = await ler(req);
  if (!d.ok) return Response.json({ erro: "Sessão inválida" }, { status: 400 });
  try {
    await esquecerSessao(d.guilda, d.id);
    return Response.json({ ok: true });
  } catch (e) {
    return erro(e);
  }
}
