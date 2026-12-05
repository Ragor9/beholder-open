import { mesmaOrigem, recusaDaRota, usuarioAtual } from "@/lib/acesso";
import { escribaLocalLigado } from "@/lib/escriba-local";
import { ehGuilda } from "@/lib/guildas";
import { arquivoParaLer, lerPergaminho } from "@/lib/pergaminhos";
import { PROVEDORES, type Provedor } from "@/db/schema";
import { obterProjeto, obterSessao, projetoPadrao, sessaoPorIdExterno } from "@/lib/projetos";
import { MODELOS } from "@/lib/agentes/modelos";
import { enfileirar } from "@/lib/runtime";

// Pedido ao escriba: entra na FILA e a resposta devolve os números da conversa e da execução.
// Quem roda é o trabalhador do servidor (lib/runtime.ts); o navegador acompanha por
// /api/execucoes/<id>/eventos e pode fechar e voltar sem perder nada.

export async function POST(req: Request) {
  const recusa = await recusaDaRota("escriba.usar");
  if (recusa) return recusa;
  if (!mesmaOrigem(req)) return Response.json({ erro: "Origem não permitida" }, { status: 403 });
  if (!escribaLocalLigado() && process.env.GUILDBOARD_AGENTE_FALSO !== "1") {
    return Response.json({ erro: "O escriba não está ligado neste servidor" }, { status: 503 });
  }
  const usuario = await usuarioAtual();

  const corpo = (await req.json().catch(() => null)) as { guilda?: string; mensagem?: string; sessaoId?: unknown; projetoId?: unknown; anexos?: unknown; agente?: unknown; modelo?: unknown; retomar?: unknown } | null;
  const guilda = corpo?.guilda ?? "";
  const pedido = (corpo?.mensagem ?? "").trim();
  const idsAnexos = Array.isArray(corpo?.anexos) ? corpo.anexos.filter((x): x is string => typeof x === "string").slice(0, 5) : [];
  if (!ehGuilda(guilda)) return Response.json({ erro: "Espaço de trabalho desconhecido" }, { status: 400 });

  // Conversa existente: o projeto é o dela. Nova: o escolhido, senão o padrão da guilda.
  const idSessao = Number(corpo?.sessaoId);
  const sessao = Number.isInteger(idSessao) && idSessao > 0 ? await obterSessao(guilda, idSessao) : null;
  if (Number.isInteger(idSessao) && idSessao > 0 && !sessao) return Response.json({ erro: "Conversa não encontrada neste espaço de trabalho" }, { status: 400 });
  const idPedido = Number(corpo?.projetoId);
  const projeto = sessao?.p ?? (Number.isInteger(idPedido) && idPedido > 0 ? await obterProjeto(guilda, idPedido) : null) ?? (await projetoPadrao(guilda));
  if (!projeto) return Response.json({ erro: "Este espaço de trabalho ainda não tem projeto. Crie um em Gerenciar projetos." }, { status: 400 });
  if (!projeto.ativo) return Response.json({ erro: "Projeto arquivado" }, { status: 400 });

  // Conversa nova: o agente escolhido (senão o padrão do projeto). Conversa existente: o dela.
  const agente: Provedor = sessao?.s.provedor ?? (PROVEDORES.includes(corpo?.agente as Provedor) ? (corpo!.agente as Provedor) : projeto.agentePadrao);
  // /resume <id>: continua uma sessão aberta no CLI (Claude Code ou Codex) desta máquina
  const retomar = !sessao && typeof corpo?.retomar === "string" ? corpo.retomar.trim() : "";
  if (retomar && !/^[0-9A-Za-z][0-9A-Za-z-]{7,79}$/.test(retomar)) return Response.json({ erro: "Id de sessão inválido" }, { status: 400 });
  const jaRetomada = retomar ? await sessaoPorIdExterno(guilda, agente, retomar) : null;

  const existente = sessao ?? jaRetomada;
  const modelo = existente ? existente.s.modelo : corpo?.modelo ?? null;
  if (!existente && modelo !== null && !MODELOS[agente].some((m) => m.id === modelo)) {
    return Response.json({ erro: "Modelo inválido para o agente escolhido" }, { status: 400 });
  }

  let mensagem = pedido;
  const nomesAnexos: string[] = [];
  if (idsAnexos.length) {
    const linhas: string[] = [];
    for (const id of idsAnexos) {
      const p = await lerPergaminho(guilda, id);
      if (!p) continue;
      nomesAnexos.push(p.nome);
      linhas.push(`- "${p.nome}" (pergaminho ${p.id}${p.temTexto ? "" : ", ainda sem texto: PDF ou imagem"}). Leia com Read em: ${arquivoParaLer(p)}`);
    }
    if (linhas.length) {
      const cabeca = `[O dono anexou ${linhas.length === 1 ? "um arquivo" : "arquivos"}, já guardado(s) no grimório, na estante de pergaminhos]`;
      mensagem = [cabeca, ...linhas, "", pedido || "Leia o anexo e me diga em duas linhas do que se trata e o que posso fazer com ele."].join("\n");
    }
  }
  if (!mensagem || mensagem.length > 12000) return Response.json({ erro: "Mensagem vazia ou longa demais" }, { status: 400 });

  const r = await enfileirar({
    projetoId: projeto.id,
    sessaoId: sessao?.s.id ?? jaRetomada?.s.id ?? null,
    provedor: agente,
    modelo: typeof modelo === "string" ? modelo : null,
    idExterno: retomar || null,
    pedido: pedido || (nomesAnexos.length ? `(anexo: ${nomesAnexos.join(", ")})` : mensagem),
    anexos: nomesAnexos,
    mensagem,
    usuarioId: usuario?.id ?? null,
  });
  return Response.json({ ok: true, ...r, projetoId: jaRetomada?.p.id ?? projeto.id, provedor: agente, modelo });
}
