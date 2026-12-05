import { definirMeuEmail, mesmaOrigem, usuarioAtual } from "@/lib/acesso";

// O próprio usuário vincula ou troca o e-mail de recuperação. Exige estar logado e a senha.

export async function POST(req: Request) {
  if (!mesmaOrigem(req)) return Response.json({ erro: "Origem não permitida" }, { status: 403 });
  const u = await usuarioAtual();
  if (!u) return Response.json({ erro: "Entre com seu usuário e senha" }, { status: 401 });
  const c = (await req.json().catch(() => null)) as { email?: unknown; senha?: unknown } | null;
  try {
    await definirMeuEmail(u, typeof c?.email === "string" ? c.email : "", typeof c?.senha === "string" ? c.senha : "");
    return Response.json({ ok: true });
  } catch (e) {
    const msg = e && typeof e === "object" && "issues" in e ? ((e as { issues: { message: string }[] }).issues[0]?.message ?? "E-mail inválido") : e instanceof Error ? e.message : "Não foi possível salvar";
    return Response.json({ erro: msg }, { status: 400 });
  }
}
