import { recusaDaRota } from "@/lib/acesso";
import { ehGuilda } from "@/lib/guildas";
import { obterSessao } from "@/lib/projetos";
import { historico } from "@/lib/runtime";

// Histórico de uma conversa (do servidor): cada pedido com a resposta, as ferramentas usadas e
// o estado. É o que qualquer aparelho mostra ao reabrir a conversa.

export async function GET(req: Request, { params }: RouteContext<"/api/sessoes-agente/[id]">) {
  const recusa = await recusaDaRota("escriba.usar");
  if (recusa) return recusa;
  const id = Number((await params).id);
  const guilda = new URL(req.url).searchParams.get("guilda") ?? "";
  if (!ehGuilda(guilda) || !Number.isInteger(id) || id <= 0) return Response.json({ erro: "Conversa inválida" }, { status: 400 });
  const achada = await obterSessao(guilda, id);
  if (!achada) return Response.json({ erro: "Conversa não encontrada" }, { status: 404 });
  return Response.json({
    sessao: { id: achada.s.id, titulo: achada.s.titulo, projetoId: achada.p.id, projeto: achada.p.nome, provedor: achada.s.provedor, modelo: achada.s.modelo, idExterno: achada.s.idExterno },
    itens: await historico(id),
  });
}
