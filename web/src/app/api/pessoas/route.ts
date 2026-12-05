import { atualizarUsuario, criarUsuario, mesmaOrigem, recusaDaRota, redefinirSenha } from "@/lib/acesso";
import { PAPEIS, type Papel } from "@/db/schema";

// Gestão de pessoas (administrador): criar com senha provisória, mudar papel, desativar,
// redefinir senha.

function erro(e: unknown, status = 400) {
  const msg = e && typeof e === "object" && "issues" in e ? ((e as { issues: { message: string }[] }).issues[0]?.message ?? "Dados inválidos") : e instanceof Error ? e.message : "Algo deu errado";
  return Response.json({ erro: msg }, { status });
}

export async function POST(req: Request) {
  const recusa = await recusaDaRota("usuarios.gerir");
  if (recusa) return recusa;
  if (!mesmaOrigem(req)) return Response.json({ erro: "Origem não permitida" }, { status: 403 });
  const c = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  try {
    const u = await criarUsuario({
      login: String(c?.login ?? ""),
      nome: String(c?.nome ?? ""),
      email: String(c?.email ?? ""),
      papel: (PAPEIS as readonly string[]).includes(String(c?.papel)) ? (c?.papel as Papel) : "visualizador",
      senha: String(c?.senha ?? ""),
    });
    return Response.json({ ok: true, id: u.id });
  } catch (e) {
    return erro(e);
  }
}

export async function PATCH(req: Request) {
  const recusa = await recusaDaRota("usuarios.gerir");
  if (recusa) return recusa;
  if (!mesmaOrigem(req)) return Response.json({ erro: "Origem não permitida" }, { status: 403 });
  const c = (await req.json().catch(() => null)) as { id?: unknown; papel?: unknown; ativo?: unknown; senha?: unknown; email?: unknown } | null;
  const id = Number(c?.id);
  if (!Number.isInteger(id) || id <= 0) return Response.json({ erro: "Usuário inválido" }, { status: 400 });
  try {
    if (typeof c?.senha === "string") await redefinirSenha(id, c.senha);
    const dados: { papel?: Papel; ativo?: boolean; email?: string } = {};
    if (typeof c?.email === "string") dados.email = c.email;
    if ((PAPEIS as readonly string[]).includes(String(c?.papel))) dados.papel = c?.papel as Papel;
    if (typeof c?.ativo === "boolean") dados.ativo = c.ativo;
    if (Object.keys(dados).length) await atualizarUsuario(id, dados);
    return Response.json({ ok: true });
  } catch (e) {
    return erro(e);
  }
}
