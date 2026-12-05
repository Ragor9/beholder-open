import "server-only";
import { spawn } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { ambienteLimpo } from "../ambiente";
import { arquivoMcp, instrucoes, NOMES_FERRAMENTA, pastaDaGuilda } from "../escriba-local";
import { pastaDosPergaminhos } from "../pergaminhos";
import { pastaDoVault } from "../vault";
import type { EventoAgente, PedidoAgente, ProvedorAgente } from "./tipos";

// Claude Code OFICIAL, sem modificação, em modo não interativo (claude -p), com o login do
// dono nesta máquina. Travas: só Read, Grep, Glob e as ferramentas do MCP do Guildboard;
// modo dontAsk (o que pediria permissão é negado).

type Bloco = { type?: string; name?: string; input?: Record<string, unknown> };

/** O que mostrar ao lado do nome da ferramenta (arquivo lido, termo buscado, chamado…). */
function detalheDa(nome: string, e: Record<string, unknown> = {}): string | undefined {
  const s = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v) : undefined);
  switch (nome) {
    case "Read":
      return s(e.file_path);
    case "Grep":
      return [s(e.pattern), s(e.path)].filter(Boolean).join(" em ") || undefined;
    case "Glob":
      return s(e.pattern);
    case "Edit":
    case "Write":
    case "MultiEdit":
      return s(e.file_path);
    case "Bash":
    case "PowerShell":
      return s(e.command);
    case "glpi_chamado":
      return e.numero ? `#${s(e.numero)}` : undefined;
    case "notas_buscar":
      return s(e.termos);
    case "notas_ler":
      return s(e.caminho);
    case "missao_criar":
      return s(e.titulo);
    case "missao_ler":
    case "missao_atualizar":
    case "missao_concluir":
    case "missao_apagar":
    case "missao_resumo_salvar":
      return e.id ? `#${s(e.id)}` : undefined;
    default:
      return undefined;
  }
}

export const claudeCode: ProvedorAgente = {
  id: "claude-code",
  rotulo: "Claude",
  async executar(p: PedidoAgente, emitir: (e: EventoAgente) => void) {
    const cwd = p.projeto?.pasta ?? pastaDaGuilda(p.guilda) ?? process.cwd();
    const vault = pastaDoVault(p.guilda);
    const modo = p.projeto?.modo ?? "leitura";
    const configMcp = await arquivoMcp(p.execucaoId);
    // leitura: só ler, e o que pediria permissão é negado (dontAsk).
    // edicao: o mesmo contexto do CLI (CLAUDE.md, memória e regras de permissão do dono) e
    // cada edição ou comando que as regras não liberam pergunta ao dono pela ferramenta
    // mcp__guildboard__aprovar, que espera o Permitir/Negar na tela. Sem --restricted: ele
    // descarta o CLAUDE.md e a memória automática (conferido em 2026-11-11, D-29).
    const permissoes =
      modo === "edicao"
        ? ["--tools", "Read,Grep,Glob,Edit,Write,Bash", "--allowedTools", "mcp__guildboard", "Read", "Grep", "Glob", "--permission-mode", "manual", "--permission-prompt-tool", "mcp__guildboard__aprovar"]
        : ["--tools", "Read,Grep,Glob", "--allowedTools", "mcp__guildboard", "--permission-mode", "dontAsk"];
    const args = [
      "-p",
      ...(p.modelo ? ["--model", p.modelo] : []),
      "--output-format",
      "stream-json",
      "--verbose",
      "--include-partial-messages",
      "--mcp-config",
      configMcp,
      "--strict-mcp-config",
      ...permissoes,
      "--max-turns",
      "60",
      "--append-system-prompt",
      instrucoes(p.guilda, p.projeto?.nome ?? null, modo),
    ];
    if (vault) args.push("--add-dir", vault);
    const pergaminhos = pastaDosPergaminhos(p.guilda);
    await mkdir(pergaminhos, { recursive: true });
    args.push("--add-dir", pergaminhos);
    if (p.sessaoExterna) args.push("--resume", p.sessaoExterna);

    // a ferramenta de aprovação espera o dono: o MCP não pode desistir antes (10 min)
    const filho = spawn(process.env.CLAUDE_BIN ?? "claude", args, { cwd, windowsHide: true, stdio: ["pipe", "pipe", "pipe"], env: ambienteLimpo({ MCP_TOOL_TIMEOUT: String(11 * 60_000) }) });
    const parar = () => filho.kill();
    p.sinal.addEventListener("abort", parar);
    const limite = setTimeout(parar, 12 * 60_000); // relatório lê muita coisa
    filho.stdin.end(p.mensagem, "utf8");

    let resto = "";
    let erro: string | undefined;
    let depoisDeFerramenta = false;
    let stderr = "";

    filho.stdout.setEncoding("utf8");
    filho.stdout.on("data", (pedaco: string) => {
      resto += pedaco;
      const linhas = resto.split("\n");
      resto = linhas.pop() ?? "";
      for (const l of linhas) {
        if (!l.trim()) continue;
        let o: Record<string, unknown>;
        try {
          o = JSON.parse(l);
        } catch {
          continue;
        }
        if (o.type === "system" && o.subtype === "init" && typeof o.session_id === "string") {
          emitir({ t: "sessao", id: o.session_id });
        } else if (o.type === "stream_event") {
          const ev = o.event as { type?: string; delta?: { type?: string; text?: string } };
          if (ev?.type === "content_block_delta" && ev.delta?.type === "text_delta" && ev.delta.text) {
            if (depoisDeFerramenta) {
              emitir({ t: "texto", v: "\n\n" });
              depoisDeFerramenta = false;
            }
            emitir({ t: "texto", v: ev.delta.text });
          }
        } else if (o.type === "assistant") {
          // a mensagem completa traz as ferramentas com os parâmetros (para o detalhe)
          const conteudo = ((o.message as { content?: Bloco[] })?.content ?? []).filter((b) => b.type === "tool_use" && b.name);
          for (const b of conteudo) {
            const curto = b.name!.replace(/^mcp__guildboard__/, "");
            emitir({ t: "ferramenta", nome: curto, rotulo: NOMES_FERRAMENTA[curto] ?? curto, detalhe: detalheDa(curto, b.input) });
            depoisDeFerramenta = true;
          }
        } else if (o.type === "rate_limit_event") {
          const janelas = ((o.rate_limit_info as { unifiedWindows?: Record<string, { utilization?: number; resetsAt?: number; status?: string }> })?.unifiedWindows ?? {}) as Record<string, { utilization?: number; resetsAt?: number; status?: string }>;
          for (const [nome, j] of Object.entries(janelas)) {
            emitir({
              t: "limite",
              janela: nome === "five_hour" ? "5h" : nome === "seven_day" ? "7d" : nome,
              utilizacao: typeof j?.utilization === "number" ? j.utilization : null,
              renovaEm: typeof j?.resetsAt === "number" ? new Date(j.resetsAt * 1000).toISOString() : null,
              estado: j?.status,
            });
          }
        } else if (o.type === "result") {
          const uso = (o.modelUsage ?? {}) as Record<string, { inputTokens?: number; outputTokens?: number; cacheReadInputTokens?: number; cacheCreationInputTokens?: number; costUSD?: number }>;
          for (const [modelo, u] of Object.entries(uso)) {
            emitir({
              t: "uso",
              modelo,
              entrada: u.inputTokens ?? 0,
              saida: u.outputTokens ?? 0,
              cacheLeitura: u.cacheReadInputTokens ?? 0,
              cacheCriacao: u.cacheCreationInputTokens ?? 0,
              custoEquivUsd: u.costUSD,
            });
          }
          if (o.is_error) erro = typeof o.result === "string" ? o.result.slice(0, 300) : "O escriba não conseguiu responder";
        }
      }
    });
    filho.stderr.setEncoding("utf8");
    filho.stderr.on("data", (t: string) => {
      stderr = (stderr + t).slice(-2000);
    });

    await new Promise<void>((resolve) => {
      filho.on("error", (e) => {
        erro = (e as NodeJS.ErrnoException).code === "ENOENT" ? "Não encontrei o Claude Code nesta máquina (comando claude)" : e.message;
        resolve();
      });
      filho.on("close", (codigo) => {
        if (codigo !== 0 && !erro && !p.sinal.aborted) erro = stderr.trim().split("\n").pop()?.slice(0, 300) || `O Claude Code saiu com código ${codigo}`;
        resolve();
      });
    });
    clearTimeout(limite);
    p.sinal.removeEventListener("abort", parar);
    await rm(configMcp, { force: true }).catch(() => {});
    emitir(p.sinal.aborted ? { t: "fim", erro: "Parado pelo dono" } : erro ? { t: "fim", erro } : { t: "fim" });
  },
};
