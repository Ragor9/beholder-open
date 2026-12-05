import "server-only";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { pastaDeDados } from "./dados";
import { urlInterna } from "./escriba-local";

// Terminal com Claude ou Codex já conectado ao Beholder (MCP), como o escriba.
//
// O token do MCP NUNCA é digitado no terminal (a linha de comando aparece na tela e no histórico) nem
// gravado em arquivo: o arquivo de configuração do Claude só tem o nome da variável (${GB_MCP_TOKEN},
// que a CLI expande) e o do Codex é dito por `bearer_token_env_var`. O valor vai no ambiente do
// processo, só para os terminais "claude" e "codex"; o terminal PowerShell comum continua sem segredo.
// Quem roda comandos dentro desses dois terminais herda a variável — por isso só o administrador abre
// terminais (terminal.usar), o mesmo que já controla o escriba pelo MCP.

export type InicioAgente = "claude" | "codex";
export const VARIAVEL_TOKEN = "GB_MCP_TOKEN";

/** Escreve (ou refaz) o arquivo de configuração do Claude para terminais: aponta para o MCP, sem segredo. */
export async function arquivoMcpDoTerminal(): Promise<string> {
  const pasta = pastaDeDados();
  await mkdir(pasta, { recursive: true });
  const arquivo = path.join(pasta, "mcp-terminal.json");
  await writeFile(
    arquivo,
    JSON.stringify({ mcpServers: { guildboard: { type: "http", url: `${urlInterna()}/api/mcp`, headers: { Authorization: `Bearer \${${VARIAVEL_TOKEN}}` } } } }),
  );
  return arquivo;
}

/** Recado curto para a IA saber onde está (só ASCII e sem aspas: vai dentro de uma linha do PowerShell). */
export function recadoDaGuilda(guilda: string): string {
  return `Voce esta dentro do Beholder, guilda ${guilda}. As ferramentas mcp__guildboard__* (ou o servidor MCP guildboard) sao do painel de missoes: use sempre guilda=${guilda}. Responda em portugues do Brasil, curto.`;
}

/** A linha que o terminal digita para abrir a IA já ligada ao Beholder. */
export function comandoDoAgente(inicio: InicioAgente, guilda: string, arquivoMcp: string): string {
  const recado = recadoDaGuilda(guilda);
  if (inicio === "claude") {
    return `claude --mcp-config "${arquivoMcp}" --allowedTools mcp__guildboard --append-system-prompt "${recado}"`;
  }
  // -c com valor que não é TOML vira texto puro, então não precisa de aspas internas (o PowerShell as come)
  return [
    "codex",
    `-c mcp_servers.guildboard.url=${urlInterna()}/api/mcp`,
    `-c mcp_servers.guildboard.bearer_token_env_var=${VARIAVEL_TOKEN}`,
    "-c mcp_servers.guildboard.default_tools_approval_mode=approve",
    `-c "developer_instructions=${recado}"`,
  ].join(" ");
}

/** Variáveis extras do shell: só os terminais das IAs levam o token do MCP. */
export function ambienteExtra(inicio: "shell" | InicioAgente, token = process.env.MCP_TOKEN): Record<string, string> {
  return inicio !== "shell" && token ? { [VARIAVEL_TOKEN]: token } : {};
}
