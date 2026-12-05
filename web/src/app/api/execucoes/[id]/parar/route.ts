import { mesmaOrigem, recusaDaRota } from "@/lib/acesso";
import { obterExecucao, parar } from "@/lib/runtime";

// Parar uma execução: tira da fila ou mata o agente que está rodando.

export async function POST(req: Request, { params }: RouteContext<"/api/execucoes/[id]/parar">) {
  const recusa = await recusaDaRota("escriba.usar");
  if (recusa) return recusa;
  if (!mesmaOrigem(req)) return Response.json({ erro: "Origem não permitida" }, { status: 403 });
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0 || !(await obterExecucao(id))) return Response.json({ erro: "Execução não encontrada" }, { status: 404 });
  await parar(id);
  return Response.json({ ok: true });
}
