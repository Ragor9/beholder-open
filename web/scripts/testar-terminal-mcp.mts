// Testa a ligação dos terminais Claude/Codex ao Guildboard (lib/terminal-mcp.ts): o token só vai no ambiente
// do processo, nunca na linha digitada nem no arquivo de configuração.
// Uso: npx tsx --conditions=react-server scripts/testar-terminal-mcp.mts
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const TOKEN = "t".repeat(24) + "SEGREDO" + "k".repeat(24);
process.env.MCP_TOKEN = TOKEN;
process.env.GUILDBOARD_DADOS = mkdtempSync(path.join(tmpdir(), "gb-mcp-"));
process.env.GUILDBOARD_URL_INTERNA = "http://localhost:3100";

const { ambienteExtra, arquivoMcpDoTerminal, comandoDoAgente, recadoDaGuilda, VARIAVEL_TOKEN } = await import("../src/lib/terminal-mcp");

let falhas = 0;
function caso(nome: string, ok: boolean) {
  if (!ok) falhas++;
  console.log(`${ok ? "ok  " : "FALHA"}  ${nome}`);
}

const arquivo = await arquivoMcpDoTerminal();
const conteudo = readFileSync(arquivo, "utf8");
const cfg = JSON.parse(conteudo) as { mcpServers: { guildboard: { type: string; url: string; headers: { Authorization: string } } } };
caso("o arquivo de configuração aponta para o MCP do Guildboard", cfg.mcpServers.guildboard.url === "http://localhost:3100/api/mcp" && cfg.mcpServers.guildboard.type === "http");
caso("o arquivo só tem o NOME da variável, não o token", cfg.mcpServers.guildboard.headers.Authorization === "Bearer ${GB_MCP_TOKEN}" && !conteudo.includes("SEGREDO"));

const claude = comandoDoAgente("claude", "trabalho", arquivo);
const codex = comandoDoAgente("codex", "trabalho", arquivo);
caso("a linha do Claude liga o MCP, libera as ferramentas do Guildboard e diz a guilda", claude.startsWith("claude --mcp-config ") && claude.includes("--allowedTools mcp__guildboard") && claude.includes("guilda=trabalho"));
caso("a linha do Codex liga o MCP pela variável e diz a guilda", codex.startsWith("codex ") && codex.includes("mcp_servers.guildboard.url=http://localhost:3100/api/mcp") && codex.includes(`bearer_token_env_var=${VARIAVEL_TOKEN}`) && codex.includes("guilda=trabalho"));
caso("o token NÃO aparece na linha digitada (tela e histórico)", !claude.includes("SEGREDO") && !codex.includes("SEGREDO"));
caso("a linha não tem caractere que quebra o PowerShell ($, crase, aspas dentro do recado)", [claude, codex].every((l) => !/[`$]/.test(l.replace(/\$\{[A-Z_]+\}/g, ""))) && !/["'`$]/.test(recadoDaGuilda("trabalho")));
caso("o recado é só ASCII", /^[\x20-\x7e]+$/.test(recadoDaGuilda("pessoal")));

caso("terminal Claude e Codex recebem o token no ambiente", ambienteExtra("claude")[VARIAVEL_TOKEN] === TOKEN && ambienteExtra("codex")[VARIAVEL_TOKEN] === TOKEN);
caso("terminal PowerShell comum NÃO recebe o token", Object.keys(ambienteExtra("shell")).length === 0);
caso("sem token configurado, ninguém recebe nada", Object.keys(ambienteExtra("claude", "")).length === 0);

console.log(falhas ? `\n${falhas} falha(s)` : "\nok: tudo como esperado");
process.exit(falhas ? 1 : 0);
