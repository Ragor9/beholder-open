import { mesmaOrigem, recusaDaRota, usuarioAtual } from "@/lib/acesso";
import { decidirAprovacao, obterAprovacao } from "@/lib/runtime";

// O dono decide um pedido de permissão do agente (Permitir / Negar).

export async function POST(req: Request, { params }: RouteContext<"/api/aprovacoes/[id]">) {
  const recusa = await recusaDaRota("escriba.usar");
  if (recusa) return recusa;
  if (!mesmaOrigem(req)) return Response.json({ erro: "Origem não permitida" }, { status: 403 });
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0 || !(await obterAprovacao(id))) return Response.json({ erro: "Pedido não encontrado" }, { status: 404 });
  const c = (await req.json().catch(() => null)) as { permitir?: unknown } | null;
  if (typeof c?.permitir !== "boolean") return Response.json({ erro: "Diga permitir: true ou false" }, { status: 400 });
  const u = await usuarioAtual();
  const ok = await decidirAprovacao(id, c.permitir, u?.id ?? null);
  return ok ? Response.json({ ok: true }) : Response.json({ erro: "Esse pedido já foi decidido ou expirou" }, { status: 409 });
}
