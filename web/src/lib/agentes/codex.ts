import "server-only";
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { ambienteLimpo } from "../ambiente";
import { instrucoes, NOMES_FERRAMENTA, pastaDaGuilda, urlInterna } from "../escriba-local";
import { pastaDosPergaminhos } from "../pergaminhos";
import { pastaDoVault } from "../vault";
import type { EventoAgente, PedidoAgente, ProvedorAgente } from "./tipos";

// Codex OFICIAL, sem modificação, em modo não interativo (codex exec --json), com o login do
// dono nesta máquina. Conversa nova: `codex exec`; continuação: `codex exec resume <id>`.
// O pedido vai pela entrada padrão (nunca na linha de comando).
//
// Permissões (PLANO-V2 §5.3): leitura = sandbox read-only; edição = sandbox workspace-write
// (escreve só na pasta do projeto e nas pastas extras). O `exec` não tem pedido de permissão
// pela tela: em edição o Codex age sem perguntar, preso ao sandbox. O console avisa.
//
// MCP do Beholder: configurado por -c, com o token lido de variável de ambiente
// (bearer_token_env_var), nunca escrito na linha de comando.

type Item = { id?: string; type?: string; text?: string; command?: string; server?: string; tool?: string; arguments?: unknown; changes?: { path?: string; kind?: string }[]; query?: string; message?: string };

const toml = (s: string) => JSON.stringify(s); // string TOML básica = string JSON (aspas e escapes)

function detalheDoMcp(ferramenta: string, args: unknown): string | undefined {
  const a = (args && typeof args === "object" ? args : {}) as Record<string, unknown>;
  const s = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v) : undefined);
  if (a.numero) return `#${s(a.numero)}`;
  if (a.id && ferramenta.startsWith("missao")) return `#${s(a.id)}`;
  return s(a.titulo) ?? s(a.termos) ?? s(a.caminho);
}

export const codex: ProvedorAgente = {
  id: "codex",
  rotulo: "Codex",
  async executar(p: PedidoAgente, emitir: (e: EventoAgente) => void) {
    const cwd = p.projeto?.pasta ?? pastaDaGuilda(p.guilda) ?? process.cwd();
    const modo = p.projeto?.modo ?? "leitura";
    const pergaminhos = pastaDosPergaminhos(p.guilda);
    await mkdir(pergaminhos, { recursive: true });
    const token = process.env.MCP_TOKEN;

    const config: string[] = [];
    const c = (chave: string, valor: string) => config.push("-c", `${chave}=${valor}`);
    if (p.modelo) c("model", toml(p.modelo));
    c("sandbox_mode", toml(modo === "edicao" ? "workspace-write" : "read-only"));
    c("approval_policy", toml("never"));
    if (token) {
      c("mcp_servers.guildboard.url", toml(`${urlInterna()}/api/mcp`));
      c("mcp_servers.guildboard.bearer_token_env_var", toml("GB_MCP_TOKEN"));
      // as ferramentas do Beholder rodam sem pedir (como o mcp__guildboard liberado no Claude)
      c("mcp_servers.guildboard.default_tools_approval_mode", toml("approve"));
      c("mcp_servers.guildboard.http_headers", `{ "X-Gb-Execucao" = ${toml(String(p.execucaoId))}, "X-Gb-Agente" = "codex" }`);
    }
    // em edição, o sandbox também deixa escrever nos pergaminhos (o vault, não)
    const vault = pastaDoVault(p.guilda);
    if (modo === "edicao") c("sandbox_workspace_write.writable_roots", `[${toml(pergaminhos)}]`);

    const args = p.sessaoExterna
      ? ["exec", "resume", "--json", "--skip-git-repo-check", ...config, p.sessaoExterna, "-"]
      : ["exec", "--json", "--skip-git-repo-check", "-C", cwd, ...config, "-"];

    // o Codex não tem "system prompt" no exec: as instruções do escriba vão junto do pedido
    const cabecalho = [
      "[Instruções do Beholder — valem para toda a conversa]",
      instrucoes(p.guilda, p.projeto?.nome ?? null, modo),
      ...(vault ? [`Notas da guilda (somente leitura): ${vault}`] : []),
      `Pergaminhos (anexos do dono): ${pergaminhos}`,
      ...(modo === "edicao" ? ["Neste agente (Codex) não há botão de permissão: antes de editar ou rodar algo que mude arquivos, explique em uma linha o que vai fazer."] : []),
      "[Pedido do dono]",
    ].join("\n");
    const entrada = `${cabecalho}\n${p.mensagem}`;

    const filho = spawn(process.env.CODEX_BIN ?? "codex", args, {
      cwd,
      windowsHide: true,
      stdio: ["pipe", "pipe", "pipe"],
      env: ambienteLimpo(token ? { GB_MCP_TOKEN: token } : {}),
    });
    const parar = () => filho.kill();
    p.sinal.addEventListener("abort", parar);
    const limite = setTimeout(parar, 12 * 60_000);
    filho.stdin.end(entrada, "utf8");

    let resto = "";
    let erro: string | undefined;
    let jaEscreveu = false;
    let stderr = "";

    filho.stdout.setEncoding("utf8");
    filho.stdout.on("data", (pedaco: string) => {
      resto += pedaco;
      const linhas = resto.split("\n");
      resto = linhas.pop() ?? "";
      for (const l of linhas) {
        if (!l.trim()) continue;
        let o: { type?: string; thread_id?: string; item?: Item; usage?: Record<string, number>; error?: { message?: string }; message?: string };
        try {
          o = JSON.parse(l);
        } catch {
          continue;
        }
        if (o.type === "thread.started" && o.thread_id) {
          emitir({ t: "sessao", id: o.thread_id });
        } else if (o.type === "item.started" && o.item) {
          const it = o.item;
          if (it.type === "command_execution") emitir({ t: "ferramenta", nome: "comando", rotulo: "rodando comando", detalhe: it.command?.slice(0, 200) });
          else if (it.type === "mcp_tool_call" && it.tool) emitir({ t: "ferramenta", nome: it.tool, rotulo: NOMES_FERRAMENTA[it.tool] ?? (it.tool === "js" ? "rodando código" : it.tool), detalhe: detalheDoMcp(it.tool, it.arguments) });
          else if (it.type === "web_search") emitir({ t: "ferramenta", nome: "web", rotulo: "pesquisando na web", detalhe: it.query });
        } else if (o.type === "item.completed" && o.item) {
          const it = o.item;
          if (it.type === "agent_message" && it.text) {
            emitir({ t: "texto", v: (jaEscreveu ? "\n\n" : "") + it.text });
            jaEscreveu = true;
          } else if (it.type === "file_change") {
            for (const m of it.changes ?? []) emitir({ t: "ferramenta", nome: "arquivo", rotulo: m.kind === "add" ? "criou arquivo" : m.kind === "delete" ? "apagou arquivo" : "editou arquivo", detalhe: m.path });
          } else if (it.type === "error" && it.message) {
            stderr = (stderr + "\n" + it.message).slice(-2000);
          }
        } else if (o.type === "turn.completed" && o.usage) {
          const u = o.usage;
          const cache = u.cached_input_tokens ?? 0;
          emitir({
            t: "uso",
            modelo: p.modelo ?? process.env.CODEX_MODELO_ROTULO ?? "codex",
            entrada: Math.max(0, (u.input_tokens ?? 0) - cache),
            saida: (u.output_tokens ?? 0) + (u.reasoning_output_tokens ?? 0),
            cacheLeitura: cache,
            cacheCriacao: u.cache_write_input_tokens ?? 0,
          });
        } else if (o.type === "turn.failed") {
          erro = (o.error?.message ?? "O Codex não conseguiu responder").slice(0, 300);
        } else if (o.type === "error" && o.message) {
          erro = o.message.slice(0, 300);
        }
      }
    });
    filho.stderr.setEncoding("utf8");
    filho.stderr.on("data", (t: string) => {
      stderr = (stderr + t).slice(-2000);
    });

    await new Promise<void>((resolve) => {
      filho.on("error", (e) => {
        erro = (e as NodeJS.ErrnoException).code === "ENOENT" ? "Não encontrei o Codex nesta máquina (comando codex)" : e.message;
        resolve();
      });
      filho.on("close", (codigo) => {
        if (codigo !== 0 && !erro && !p.sinal.aborted) {
          const ultima = stderr.trim().split("\n").filter((x) => x.trim() && !x.startsWith("Reading")).pop();
          erro = ultima?.slice(0, 300) || `O Codex saiu com código ${codigo}`;
        }
        resolve();
      });
    });
    clearTimeout(limite);
    p.sinal.removeEventListener("abort", parar);
    emitir(p.sinal.aborted ? { t: "fim", erro: "Parado pelo dono" } : erro ? { t: "fim", erro } : { t: "fim" });
  },
};
