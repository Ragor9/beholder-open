import { timingSafeEqual } from "node:crypto";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { criarServidorEscriba } from "@/lib/escriba-mcp";

// Endpoint MCP do escriba. Sem sessão: cada requisição cria servidor e transporte.
// Protegido por token próprio (MCP_TOKEN), porque o escriba chama pela rede interna
// do Docker, sem passar pelo Cloudflare Access.

function autorizado(req: Request): boolean {
  const esperado = process.env.MCP_TOKEN;
  if (!esperado || esperado.length < 32) return false;
  const recebido = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const a = Buffer.from(recebido);
  const b = Buffer.from(esperado);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function tratar(req: Request): Promise<Response> {
  if (!autorizado(req)) {
    return Response.json({ erro: "não autorizado" }, { status: 401 });
  }
  const execucao = Number(req.headers.get("x-gb-execucao"));
  const servidor = criarServidorEscriba({ execucaoId: Number.isInteger(execucao) && execucao > 0 ? execucao : null, comAprovacao: req.headers.get("x-gb-agente") !== "codex" });
  const transporte = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  await servidor.connect(transporte);
  return transporte.handleRequest(req);
}

export const POST = tratar;
export const GET = tratar;
export const DELETE = tratar;
