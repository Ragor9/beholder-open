import "server-only";

// Ambiente dos processos que o Guildboard abre (agentes e terminais).
//
// Se o servidor foi iniciado de dentro de uma sessão do Claude Code (app, CLI ou outro
// agente), ele herda as marcas dessa sessão: CLAUDECODE, CLAUDE_CODE_CHILD_SESSION, o socket e
// o token de mensagens do app, o proxy da API... Um `claude` aberto com essas marcas acha que é
// filho daquela sessão (desliga o histórico, tenta falar com um app que não existe mais). Aqui
// elas saem. Ficam as configurações do dono: CLAUDE_CONFIG_DIR, CODEX_HOME e, para os agentes,
// o CLAUDE_CODE_OAUTH_TOKEN (token de uso sem supervisão, se o dono configurar).

const MARCA_DE_SESSAO =
  /^(CLAUDECODE|CLAUDE_CODE_(?!OAUTH_TOKEN$).*|CLAUDE_AGENT_SDK.*|CLAUDE_PID|CLAUDE_EFFORT|CLAUDE_PREVIEW.*|ANTHROPIC_BASE_URL|MCP_CONNECTION_.*|MCP_SERVER_CONNECTION_.*|CODEX_THREAD_ID|CODEX_SANDBOX.*|CODEX_CI)$/;

/** process.env sem as marcas de uma sessão de agente que tenha iniciado o servidor. */
export function ambienteLimpo(extra: Record<string, string> = {}): NodeJS.ProcessEnv {
  const env: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) if (v !== undefined && !MARCA_DE_SESSAO.test(k)) env[k] = v;
  return { ...env, ...extra } as NodeJS.ProcessEnv;
}
