import { mesmaOrigem, recusaDaRota, usuarioAtual } from "@/lib/acesso";
import { ehGuilda } from "@/lib/guildas";
import { obterProjeto, projetoPadrao } from "@/lib/projetos";
import { criarTerminal, listarTerminais, type Inicio } from "@/lib/terminais";

// Terminais de verdade (PowerShell) abertos no servidor. Só o administrador (terminal.usar).

export async function GET() {
  const recusa = await recusaDaRota("terminal.usar");
  if (recusa) return recusa;
  return Response.json({ terminais: listarTerminais() });
}

const NOME: Record<Inicio, string> = { shell: "PowerShell", claude: "Claude", codex: "Codex" };

export async function POST(req: Request) {
  const recusa = await recusaDaRota("terminal.usar");
  if (recusa) return recusa;
  if (!mesmaOrigem(req)) return Response.json({ erro: "Origem não permitida" }, { status: 403 });
  const usuario = await usuarioAtual();
  const c = (await req.json().catch(() => null)) as { guilda?: string; projetoId?: unknown; inicio?: unknown; cols?: unknown; rows?: unknown } | null;
  const guilda = c?.guilda ?? "";
  if (!ehGuilda(guilda)) return Response.json({ erro: "Espaço de trabalho desconhecido" }, { status: 400 });
  const idProjeto = Number(c?.projetoId);
  const projeto = (Number.isInteger(idProjeto) && idProjeto > 0 ? await obterProjeto(guilda, idProjeto) : null) ?? (await projetoPadrao(guilda));
  if (!projeto) return Response.json({ erro: "Este espaço de trabalho ainda não tem projeto" }, { status: 400 });
  if (!projeto.ativo) return Response.json({ erro: "Projeto arquivado" }, { status: 400 });
  const inicio: Inicio = c?.inicio === "claude" || c?.inicio === "codex" ? c.inicio : "shell";
  try {
    const t = await criarTerminal({
      pasta: projeto.pasta,
      titulo: `${NOME[inicio]} · ${projeto.nome}`,
      inicio,
      cols: Number(c?.cols) || 100,
      rows: Number(c?.rows) || 30,
      usuarioId: usuario!.id,
      guilda,
    });
    return Response.json({ ok: true, terminal: t });
  } catch (e) {
    return Response.json({ erro: e instanceof Error ? e.message : "Não consegui abrir o terminal" }, { status: 400 });
  }
}
