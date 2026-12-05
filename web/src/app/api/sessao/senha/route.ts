import { cookies } from "next/headers";
import { COOKIE_SESSAO, mesmaOrigem, trocarSenha, usuarioAtual } from "@/lib/acesso";

// O próprio usuário troca a senha (inclusive a provisória). Exige estar logado, mas não exige
// permissão: quem está com senha provisória só consegue fazer isto.

export async function POST(req: Request) {
  if (!mesmaOrigem(req)) return Response.json({ erro: "Origem não permitida" }, { status: 403 });
  const u = await usuarioAtual();
  if (!u) return Response.json({ erro: "Entre com seu usuário e senha" }, { status: 401 });
  const c = (await req.json().catch(() => null)) as { atual?: unknown; nova?: unknown } | null;
  const atual = typeof c?.atual === "string" ? c.atual : "";
  const nova = typeof c?.nova === "string" ? c.nova : "";
  try {
    await trocarSenha(u, atual, nova, (await cookies()).get(COOKIE_SESSAO)?.value);
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ erro: e instanceof Error ? e.message : "Não foi possível trocar a senha" }, { status: 400 });
  }
}
