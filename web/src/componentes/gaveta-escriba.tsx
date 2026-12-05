"use client";

import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { IconMinus, IconPaperclip, IconPlus, IconTerminal2, IconX } from "@tabler/icons-react";
import { guildaPorSlug } from "@/lib/guildas-dados";
import { useAcesso } from "./acesso";
import { EVENTO_ESCRIBA } from "./botoes-topo";
import { Markdown } from "./markdown";
import { EVENTO_ABRIR_CONVERSA, escolherProjeto, useProjetoAtivo, useProjetos, type PedidoConversa, type ProjetoBarra } from "./projetos";
import { MODELOS } from "@/lib/agentes/modelos";
import { MarcaDoAgente } from "./marcas-agentes";
import { TerminalXterm } from "./terminal-xterm";

// Escriba como console (PLANO-V2, etapa 4). A gaveta não roda nada: manda o pedido para a fila
// do servidor (/api/escriba), acompanha a execução (/api/execucoes/<id>/eventos) e lê o histórico.
// Fechar a gaveta, a aba ou o navegador não para o agente; reabrir retoma do último evento.
//
// - Abas: várias conversas abertas ao mesmo tempo (cada uma com seu projeto).
// - Passos do agente como linhas de terminal; pedidos de permissão com Permitir / Negar.
// - Comandos: /ajuda /nova /projeto /parar /consumo /fechar /agente.

type Anexo = { id: string; nome: string; temTexto: boolean };
type Passo = { rotulo: string; detalhe?: string };
type Aprovacao = { id: number; ferramenta: string; resumo: string; estado: string };
type Item = {
  execucaoId: number;
  pedido: string;
  anexos: string[];
  texto: string;
  ferramentas: Passo[];
  aprovacoes: Aprovacao[];
  estado: "na_fila" | "rodando" | "concluida" | "erro" | "parada";
  erro: string | null;
  ultimoSeq: number;
};
type Agente = "claude-code" | "codex";
/** agente: o da conversa (nova: o escolhido). retomar: id de uma sessão do CLI a continuar. */
type Aba = { sessaoId: number | null; projetoId: number | null; titulo: string; agente?: Agente; modelo?: string | null; retomar?: string | null; tipo?: "terminal"; terminalId?: string };
type Inicio = "shell" | "claude" | "codex";
const NOVAS: { inicio: Inicio | null; rotulo: string; dica: string }[] = [
  { inicio: null, rotulo: "Conversa do escriba", dica: "ligada às atividades, anexos e aprovações" },
  { inicio: "shell", rotulo: "PowerShell", dica: "terminal de verdade na pasta do projeto" },
  { inicio: "claude", rotulo: "Claude (CLI)", dica: "abre o claude num terminal" },
  { inicio: "codex", rotulo: "Codex (CLI)", dica: "abre o codex num terminal" },
];
const NOME_AGENTE: Record<Agente, string> = { "claude-code": "Claude", codex: "Codex" };

const ACEITOS = ".md,.txt,.csv,.html,.htm,.docx,.pdf,.png,.jpg,.jpeg,.webp";
const PEDIDOS_ANEXO = [
  { rotulo: "Tirar as tarefas", texto: "Tira deste arquivo as tarefas que são minhas e cria as tasks, com a procedência." },
  { rotulo: "Resumir", texto: "Resume este arquivo em até 5 pontos." },
  { rotulo: "Só guardar", texto: "Só guarda no conhecimento. Se for PDF ou imagem, grava a transcrição. Responda em uma linha." },
];
const COMANDOS: { nome: string; ajuda: string }[] = [
  { nome: "/ajuda", ajuda: "mostra os comandos" },
  { nome: "/nova", ajuda: "abre uma conversa nova (a atual continua no servidor)" },
  { nome: "/projeto", ajuda: "lista os projetos; /projeto <nome> troca o projeto" },
  { nome: "/parar", ajuda: "para o que o agente está fazendo" },
  { nome: "/consumo", ajuda: "tokens de hoje e as janelas de limite da assinatura" },
  { nome: "/agente", ajuda: "mostra o agente; /agente claude ou /agente codex troca (conversa nova)" },
  { nome: "/resume", ajuda: "lista as conversas do projeto; /resume <n> abre; /resume <id> continua uma sessão do CLI" },
  { nome: "/fechar", ajuda: "fecha esta aba (a conversa continua na barra lateral)" },
  { nome: "/terminal", ajuda: "abre um PowerShell na pasta do projeto; /terminal claude ou /terminal codex já abre o CLI" },
];
const SUGESTOES = ["Organiza o meu dia", "O que é mais urgente agora?", "Resume o que está em atendimento", "Quais sugestões vale aceitar?"];
const ativo = (e: Item["estado"]) => e === "na_fila" || e === "rodando";

// abas abertas ficam neste navegador; o conteúdo vem do servidor
const chave = (guilda: string) => `gb-escriba-abas-${guilda}`;
function lerAbas(guilda: string): { abas: Aba[]; ativa: number } {
  try {
    const s = JSON.parse(localStorage.getItem(chave(guilda)) ?? "") as { abas: Aba[]; ativa: number };
    if (Array.isArray(s.abas) && s.abas.length) return { abas: s.abas, ativa: Math.min(Math.max(0, s.ativa | 0), s.abas.length - 1) };
  } catch {}
  return { abas: [{ sessaoId: null, projetoId: null, titulo: "Nova conversa" }], ativa: 0 };
}
function guardarAbas(guilda: string, abas: Aba[], ativa: number) {
  try {
    localStorage.setItem(chave(guilda), JSON.stringify({ abas, ativa }));
  } catch {}
}

/** Abre o escriba já mandando um pedido: window.dispatchEvent(new CustomEvent(EVENTO_PEDIDO, { detail: "…" })). */
export const EVENTO_PEDIDO = "gb:escriba-pedir";

/** Só quem pode usar os agentes tem o escriba. */
export function GavetaEscriba(props: { modo: "chat" | "terminal" | null; urlTerminal: string | null }) {
  const { pode } = useAcesso();
  return pode("escriba.usar") ? <GavetaAtiva {...props} /> : null;
}

function GavetaAtiva({ modo, urlTerminal }: { modo: "chat" | "terminal" | null; urlTerminal: string | null }) {
  const { guilda } = useParams<{ guilda: string }>();
  const nomeGuilda = guildaPorSlug(guilda)?.nome ?? guilda;
  const [aberta, setAberta] = useState(false);
  const [minimizada, setMinimizada] = useState(false);
  const [pedido, setPedido] = useState<{ texto: string; n: number } | null>(null);
  const [abrir, setAbrir] = useState<(PedidoConversa & { n: number }) | null>(null);

  useEffect(() => {
    const alternar = () => {
      if (minimizada) setMinimizada(false);
      else setAberta((a) => !a);
    };
    const pedir = (e: Event) => {
      const texto = (e as CustomEvent<string>).detail;
      if (typeof texto !== "string" || !texto) return;
      setMinimizada(false);
      setAberta(true);
      setPedido((p) => ({ texto, n: (p?.n ?? 0) + 1 }));
    };
    const abrirConversa = (e: Event) => {
      const d = (e as CustomEvent<PedidoConversa>).detail;
      if (!d || !Number.isInteger(d.projetoId)) return;
      setMinimizada(false);
      setAberta(true);
      setAbrir((a) => ({ ...d, n: (a?.n ?? 0) + 1 }));
    };
    window.addEventListener(EVENTO_ESCRIBA, alternar);
    window.addEventListener(EVENTO_PEDIDO, pedir);
    window.addEventListener(EVENTO_ABRIR_CONVERSA, abrirConversa);
    return () => {
      window.removeEventListener(EVENTO_ESCRIBA, alternar);
      window.removeEventListener(EVENTO_PEDIDO, pedir);
      window.removeEventListener(EVENTO_ABRIR_CONVERSA, abrirConversa);
    };
  }, [minimizada]);

  if (!aberta) return null;

  return (
    <>
      {minimizada && (
        <button type="button" className="gb-botao fixed right-4 bottom-10 z-50" onClick={() => setMinimizada(false)} aria-label="Restaurar o escriba" title="Restaurar o escriba">
          <IconTerminal2 size={16} stroke={1.75} aria-hidden /> Escriba
        </button>
      )}
      <section
        style={minimizada ? { display: "none" } : undefined}
        aria-label="Escriba"
        // no computador ocupa a área de conteúdo, entre a barra de título, o trilho e a barra de status
        className="gb-terminal gb-terminal--pagina fixed inset-x-0 z-40 flex flex-col"
      >
        {modo === "chat" ? (
          <Console key={guilda} guilda={guilda} visivel={!minimizada} minimizar={() => setMinimizada(true)} fechar={() => setAberta(false)} pedido={pedido} abrir={abrir} />
        ) : (
          <>
            <div className="flex items-center gap-2 px-3 py-2 gb-terminal__barra">
              <IconTerminal2 size={16} stroke={1.75} aria-hidden />
              <span className="flex-1">Escriba · {nomeGuilda}</span>
              <button type="button" className="gb-terminal__botao" onClick={() => setMinimizada(true)} aria-label="Minimizar o escriba" title="Minimizar">
                <IconMinus size={16} stroke={1.75} aria-hidden />
              </button>
              <button type="button" className="gb-terminal__botao" onClick={() => setAberta(false)} aria-label="Fechar o escriba">
                <IconX size={16} stroke={1.75} aria-hidden />
              </button>
            </div>
            {modo === "terminal" && urlTerminal ? (
              <iframe title={`Escriba · ${nomeGuilda}`} src={`${urlTerminal}/?arg=${encodeURIComponent(guilda)}`} className="flex-1 w-full border-0" />
            ) : (
              <div className="flex-1 overflow-auto px-4 py-3">
                <p className="mt-0"># O escriba não está ligado neste servidor. Coloque no .env.local:</p>
                <pre>GUILDBOARD_ESCRIBA=cli</pre>
                <p># e reinicie. Ele usa o Claude Code desta máquina, com o seu login.</p>
              </div>
            )}
          </>
        )}
      </section>
    </>
  );
}

function Console({
  visivel,
  minimizar,
  guilda,
  fechar,
  pedido,
  abrir,
}: {
  guilda: string;
  visivel: boolean;
  minimizar: () => void;
  fechar: () => void;
  pedido: { texto: string; n: number } | null;
  abrir: (PedidoConversa & { n: number }) | null;
}) {
  const router = useRouter();
  const { nome: nomeDono, login } = useAcesso();
  const [{ abas, ativa }, setAbasEstado] = useState(() => lerAbas(guilda));
  const aba = abas[ativa] ?? abas[0];
  const [itens, setItens] = useState<Item[]>([]);
  const [sistema, setSistema] = useState<string[]>([]);
  const [carregando, setCarregando] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [texto, setTexto] = useState("");
  const [anexos, setAnexos] = useState<Anexo[]>([]);
  const [subindo, setSubindo] = useState(false);
  const [arrastando, setArrastando] = useState(false);
  const [rodandoEm, setRodandoEm] = useState<Record<number, boolean>>({});
  const [menuNova, setMenuNova] = useState(false);
  const [encerrados, setEncerrados] = useState<Record<string, boolean>>({});
  const podeTerminal = useAcesso().pode("terminal.usar");
  const seletor = useRef<HTMLInputElement>(null);
  const fim = useRef<HTMLDivElement>(null);
  const fonte = useRef<EventSource | null>(null);

  const projetosDaGuilda = useProjetos().guildas.find((g) => g.slug === guilda)?.projetos ?? [];
  const projetoAtivo = useProjetoAtivo(guilda);
  const projeto: ProjetoBarra | null = projetosDaGuilda.find((p) => p.id === aba?.projetoId) ?? projetoAtivo;
  const agente: Agente = aba?.agente ?? projeto?.agentePadrao ?? "claude-code";
  const emAndamento = itens.find((i) => ativo(i.estado)) ?? null;
  const pendente = emAndamento?.aprovacoes.find((a) => a.estado === "pendente") ?? null;

  const setAbas = useCallback(
    (fn: (s: { abas: Aba[]; ativa: number }) => { abas: Aba[]; ativa: number }) =>
      setAbasEstado((s) => {
        const n = fn(s);
        guardarAbas(guilda, n.abas, n.ativa);
        return n;
      }),
    [guilda],
  );
  const mudarAba = useCallback((dados: Partial<Aba>) => setAbas((s) => ({ ...s, abas: s.abas.map((a, i) => (i === s.ativa ? { ...a, ...dados } : a)) })), [setAbas]);
  const dizer = (t: string) => setSistema((l) => [...l, t]);

  useEffect(() => {
    fim.current?.scrollIntoView({ block: "end" });
  }, [itens, status, sistema]);

  const mudar = (execucaoId: number, fn: (i: Item) => Item) => setItens((l) => l.map((i) => (i.execucaoId === execucaoId ? fn(i) : i)));

  /** Acompanha a execução ao vivo; se a conexão cair, o navegador reconecta e o servidor manda o que faltou. */
  const acompanhar = useCallback(
    (execucaoId: number, desde: number, sessaoId: number | null) => {
      fonte.current?.close();
      const es = new EventSource(`/api/execucoes/${execucaoId}/eventos?desde=${desde}`);
      fonte.current = es;
      if (sessaoId) setRodandoEm((r) => ({ ...r, [sessaoId]: true }));
      const terminar = () => {
        es.close();
        if (fonte.current === es) fonte.current = null;
        setStatus(null);
        if (sessaoId) setRodandoEm((r) => ({ ...r, [sessaoId]: false }));
      };
      es.onmessage = (m) => {
        const ev = JSON.parse(m.data) as { seq: number; tipo: string; dados: Record<string, unknown> };
        if (ev.tipo === "encerrado") {
          terminar();
          mudar(execucaoId, (i) => (ativo(i.estado) ? { ...i, estado: (ev.dados.estado as Item["estado"]) ?? "concluida" } : i));
          return;
        }
        mudar(execucaoId, (i) => {
          if (ev.seq <= i.ultimoSeq) return i;
          const n: Item = { ...i, ultimoSeq: ev.seq, estado: i.estado === "na_fila" ? "rodando" : i.estado };
          if (ev.tipo === "texto") n.texto = i.texto + String(ev.dados.v ?? "");
          if (ev.tipo === "ferramenta") n.ferramentas = [...i.ferramentas, { rotulo: String(ev.dados.rotulo ?? ""), ...(ev.dados.detalhe ? { detalhe: String(ev.dados.detalhe) } : {}) }];
          if (ev.tipo === "aprovacao")
            n.aprovacoes = [...i.aprovacoes, { id: Number(ev.dados.id), ferramenta: String(ev.dados.ferramenta), resumo: String(ev.dados.resumo ?? ""), estado: "pendente" }];
          if (ev.tipo === "aprovacao-decidida") n.aprovacoes = i.aprovacoes.map((a) => (a.id === Number(ev.dados.id) ? { ...a, estado: String(ev.dados.estado) } : a));
          if (ev.tipo === "fim") {
            n.estado = (ev.dados.estado as Item["estado"]) ?? "concluida";
            n.erro = (ev.dados.erro as string) ?? null;
          }
          return n;
        });
        if (ev.tipo === "ferramenta") setStatus(String(ev.dados.rotulo ?? ""));
        if (ev.tipo === "aprovacao") setStatus("esperando a sua permissão");
        if (ev.tipo === "texto") setStatus("escrevendo");
        if (ev.tipo === "fim") {
          terminar();
          router.refresh(); // o escriba pode ter mexido no quadro; a barra lateral também atualiza
        }
      };
    },
    [router],
  );

  /** Abre a conversa da aba (histórico do servidor) e volta a acompanhar o que ainda estiver rodando. */
  const carregar = useCallback(
    async (sessaoId: number | null) => {
      fonte.current?.close();
      fonte.current = null;
      setItens([]);
      setSistema([]);
      setStatus(null);
      if (!sessaoId) return;
      setCarregando(true);
      try {
        const r = await fetch(`/api/sessoes-agente/${sessaoId}?guilda=${encodeURIComponent(guilda)}`);
        if (r.status === 404) return mudarAba({ sessaoId: null, titulo: "Nova conversa" });
        const j = (await r.json()) as { itens?: Item[]; sessao?: { projetoId: number; titulo: string; provedor?: Agente; modelo?: string | null }; erro?: string };
        if (!r.ok) throw new Error(j.erro ?? `HTTP ${r.status}`);
        setItens(j.itens ?? []);
        if (j.sessao) mudarAba({ projetoId: j.sessao.projetoId, titulo: j.sessao.titulo, modelo: j.sessao.modelo ?? null, retomar: null, ...(j.sessao.provedor ? { agente: j.sessao.provedor } : {}) });
        const rodando = (j.itens ?? []).find((i) => ativo(i.estado));
        setRodandoEm((x) => ({ ...x, [sessaoId]: Boolean(rodando) }));
        if (rodando) acompanhar(rodando.execucaoId, rodando.ultimoSeq, sessaoId);
      } catch (e) {
        dizer(`erro: ${e instanceof Error ? e.message : "não consegui abrir a conversa"}`);
      } finally {
        setCarregando(false);
      }
    },
    [guilda, acompanhar, mudarAba],
  );

  // trocar de aba recarrega a conversa dela (fora do corpo do efeito: carregar mexe no estado)
  const sessaoDaAba = aba?.sessaoId ?? null;
  const carregada = useRef<{ ativa: number; sessao: number | null } | null>(null);
  useEffect(() => {
    // conversa nova que acabou de ganhar número: já está na tela, não recarrega
    const antes = carregada.current;
    carregada.current = { ativa, sessao: sessaoDaAba };
    if (antes && antes.ativa === ativa && antes.sessao === null && sessaoDaAba !== null) return;
    const t = setTimeout(() => void carregar(sessaoDaAba), 0);
    return () => clearTimeout(t);
  }, [ativa, sessaoDaAba, carregar]);
  useEffect(() => () => fonte.current?.close(), []); // fechar a gaveta não para o agente

  /** Abre (ou ativa) uma aba para a conversa pedida. */
  const abrirAba = useCallback(
    (projetoId: number | null, sessaoId: number | null, titulo = "Nova conversa", extra: Partial<Aba> = {}) =>
      setAbas((s) => {
        const ja = sessaoId ? s.abas.findIndex((a) => a.sessaoId === sessaoId) : -1;
        if (ja >= 0) return { ...s, ativa: ja };
        const vazia = s.abas.findIndex((a) => !a.sessaoId && !a.retomar && !a.tipo && a.projetoId === projetoId);
        if (!sessaoId && vazia >= 0) return { abas: s.abas.map((a, i) => (i === vazia ? { ...a, titulo, ...extra } : a)), ativa: vazia };
        const abas = [...s.abas, { sessaoId, projetoId, titulo, ...extra }].slice(-8);
        return { abas, ativa: abas.length - 1 };
      }),
    [setAbas],
  );

  // conversa pedida pela barra lateral
  const abertaPor = useRef(0);
  useEffect(() => {
    if (!abrir || abrir.n === abertaPor.current) return;
    const n = abrir.n;
    const d = { projetoId: abrir.projetoId, sessaoId: abrir.sessaoId, titulo: abrir.titulo };
    const t = setTimeout(() => {
      abertaPor.current = n;
      escolherProjeto(guilda, d.projetoId);
      abrirAba(d.projetoId, d.sessaoId, d.titulo ?? "Nova conversa");
    }, 0);
    return () => clearTimeout(t);
  }, [abrir, guilda, abrirAba]);

  function fecharAba(i: number) {
    const alvo = abas[i];
    if (alvo?.tipo === "terminal" && alvo.terminalId) {
      if (!encerrados[alvo.terminalId] && !window.confirm("Fechar a aba encerra o terminal e o que estiver rodando nele. Fechar?")) return;
      void fetch(`/api/terminais/${alvo.terminalId}`, { method: "DELETE" }).catch(() => {});
    }
    setAbas((s) => {
      const abas = s.abas.filter((_, k) => k !== i);
      if (!abas.length) return { abas: [{ sessaoId: null, projetoId: projeto?.id ?? null, titulo: "Nova conversa" }], ativa: 0 };
      return { abas, ativa: Math.min(s.ativa > i ? s.ativa - 1 : s.ativa, abas.length - 1) };
    });
  }

  async function subir(arquivos: FileList | File[]) {
    const lista = [...arquivos].slice(0, 5 - anexos.length);
    if (!lista.length) return;
    setSubindo(true);
    for (const a of lista) {
      const corpo = new FormData();
      corpo.set("guilda", guilda);
      corpo.set("arquivo", a);
      try {
        const r = await fetch("/api/pergaminho", { method: "POST", body: corpo });
        const j = (await r.json()) as Anexo & { erro?: string };
        if (!r.ok) throw new Error(j.erro ?? `HTTP ${r.status}`);
        setAnexos((x) => [...x, { id: j.id, nome: j.nome, temTexto: j.temTexto }]);
      } catch (e) {
        dizer(`erro no anexo ${a.name}: ${e instanceof Error ? e.message : "não consegui enviar"}`);
      }
    }
    setSubindo(false);
  }

  async function enviar(mensagem: string) {
    const m = mensagem.trim();
    const indo = anexos;
    if ((!m && !indo.length) || emAndamento || subindo) return;
    setTexto("");
    setAnexos([]);
    setStatus("na fila");
    try {
      const r = await fetch("/api/escriba", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ guilda, mensagem: m, sessaoId: aba?.sessaoId ?? null, projetoId: projeto?.id ?? null, anexos: indo.map((a) => a.id), agente, modelo: aba?.modelo ?? null, retomar: aba?.sessaoId ? null : (aba?.retomar ?? null) }),
      });
      const j = (await r.json().catch(() => ({}))) as { sessaoId?: number; execucaoId?: number; projetoId?: number; provedor?: Agente; modelo?: string | null; erro?: string };
      if (!r.ok || !j.execucaoId || !j.sessaoId) throw new Error(j.erro ?? `HTTP ${r.status}`);
      setItens((l) => [
        ...l,
        { execucaoId: j.execucaoId!, pedido: m || `(anexo: ${indo.map((a) => a.nome).join(", ")})`, anexos: indo.map((a) => a.nome), texto: "", ferramentas: [], aprovacoes: [], estado: "na_fila", erro: null, ultimoSeq: 0 },
      ]);
      if (!aba?.sessaoId) mudarAba({ sessaoId: j.sessaoId, projetoId: j.projetoId ?? projeto?.id ?? null, titulo: m.slice(0, 40) || "Conversa", agente: j.provedor ?? agente, modelo: j.modelo ?? null, retomar: null });
      acompanhar(j.execucaoId, 0, j.sessaoId);
      router.refresh(); // a conversa nova aparece na barra lateral
    } catch (e) {
      setStatus(null);
      dizer(`erro: ${e instanceof Error ? e.message : "falha ao falar com o escriba"}`);
    }
  }

  /** Uma conversa fica com o agente em que começou: trocar abre conversa nova. */
  function trocarAgente(novo: Agente) {
    if (novo === agente && !aba?.sessaoId) return dizer(`agente: ${NOME_AGENTE[novo]}`);
    if (aba?.sessaoId || aba?.retomar) {
      abrirAba(projeto?.id ?? null, null, "Nova conversa", { agente: novo, retomar: null });
    } else {
      mudarAba({ agente: novo, modelo: null });
      dizer(`agente: ${NOME_AGENTE[novo]}`);
    }
  }

  async function abrirTerminal(inicio: Inicio) {
    setMenuNova(false);
    try {
      const r = await fetch("/api/terminais", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ guilda, projetoId: projeto?.id ?? null, inicio, cols: 120, rows: 30 }),
      });
      const j = (await r.json().catch(() => ({}))) as { terminal?: { id: string; titulo: string }; erro?: string };
      if (!r.ok || !j.terminal) throw new Error(j.erro ?? `HTTP ${r.status}`);
      setAbas((s) => {
        const abas = [...s.abas, { sessaoId: null, projetoId: projeto?.id ?? null, titulo: j.terminal!.titulo, tipo: "terminal" as const, terminalId: j.terminal!.id }].slice(-8);
        return { abas, ativa: abas.length - 1 };
      });
    } catch (e) {
      dizer(`erro: ${e instanceof Error ? e.message : "não consegui abrir o terminal"}`);
    }
  }

  function novaAba(inicio: Inicio | null) {
    setMenuNova(false);
    if (inicio) void abrirTerminal(inicio);
    else abrirAba(projeto?.id ?? null, null);
  }

  async function parar() {
    if (!emAndamento) return dizer("nada rodando nesta conversa");
    setStatus("parando");
    await fetch(`/api/execucoes/${emAndamento.execucaoId}/parar`, { method: "POST" }).catch(() => {});
  }

  async function decidir(a: Aprovacao, permitir: boolean) {
    const r = await fetch(`/api/aprovacoes/${a.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ permitir }) });
    if (!r.ok) dizer(`erro: ${((await r.json().catch(() => ({}))) as { erro?: string }).erro ?? "não consegui decidir"}`);
  }

  async function consumo() {
    try {
      const j = (await (await fetch("/api/consumo")).json()) as {
        hoje: { modelo: string; entrada: number; saida: number; cache: number; custo: number; execucoes: number }[];
        limites: { janela: string; utilizacao: number | null; renovaEm: string | null }[];
      };
      const fmt = (n: number) => n.toLocaleString("pt-BR");
      const hora = (s: string | null) => (s ? new Date(s).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "?");
      const pct = (u: number | null) => (u == null ? "?" : `${Math.round(u <= 1 ? u * 100 : u)}%`);
      dizer(
        [
          "consumo de hoje:",
          ...(j.hoje.length
            ? j.hoje.map((c) => `  ${c.modelo}: ${fmt(c.entrada + c.cache)} entrada · ${fmt(c.saida)} saída · ${c.execucoes} pedidos · ~US$ ${c.custo.toFixed(2)} (equivalente de API)`)
            : ["  nada ainda"]),
          "janelas da assinatura:",
          ...(j.limites.length ? j.limites.map((l) => `  ${l.janela}: ${pct(l.utilizacao)} usado · renova ${hora(l.renovaEm)}`) : ["  ainda sem leitura (aparece depois do primeiro pedido)"]),
        ].join("\n"),
      );
    } catch {
      dizer("erro: não consegui ler o consumo");
    }
  }

  /** Comandos com "/". Devolve true se tratou. */
  function comando(t: string): boolean {
    if (!t.startsWith("/")) return false;
    const [nome, ...resto] = t.split(/\s+/);
    const argBruto = resto.join(" ").trim();
    const arg = argBruto.toLowerCase();
    setTexto("");
    dizer(`› ${t}`);
    switch (nome) {
      case "/ajuda":
        dizer(COMANDOS.map((c) => `  ${c.nome.padEnd(9)} ${c.ajuda}`).join("\n"));
        return true;
      case "/nova":
        abrirAba(projeto?.id ?? null, null);
        return true;
      case "/parar":
        void parar();
        return true;
      case "/consumo":
        void consumo();
        return true;
      case "/fechar":
        fecharAba(ativa);
        return true;
      case "/agente": {
        if (!arg) {
          dizer(`agente: ${NOME_AGENTE[agente]}${aba?.sessaoId ? " (desta conversa)" : ""}. Troque com /agente claude ou /agente codex.`);
          return true;
        }
        const novo: Agente | null = arg.startsWith("codex") ? "codex" : arg.startsWith("claude") ? "claude-code" : null;
        if (!novo) dizer(`agente desconhecido: ${arg}. Use claude ou codex.`);
        else trocarAgente(novo);
        return true;
      }
      case "/terminal": {
        if (!podeTerminal) {
          dizer("o terminal é só do administrador");
          return true;
        }
        void abrirTerminal(arg.startsWith("claude") ? "claude" : arg.startsWith("codex") ? "codex" : "shell");
        return true;
      }
      case "/resume":
      case "/retomar": {
        const lista = projeto?.sessoes ?? [];
        if (!arg) {
          dizer(
            [
              `conversas recentes de ${projeto?.nome ?? "este projeto"}:`,
              ...(lista.length ? lista.map((c, k) => `  ${k + 1}. ${c.titulo} · ${NOME_AGENTE[c.provedor] ?? c.provedor} · ${c.ultimoUso}`) : ["  nenhuma ainda"]),
              "/resume <n> abre uma delas.",
              `/resume <id> continua uma sessão do CLI nesta pasta (no CLI, /status mostra o id). Agente: ${NOME_AGENTE[agente]}; troque antes com /agente se a sessão for do outro.`,
            ].join("\n"),
          );
          return true;
        }
        const n = Number(arg);
        if (Number.isInteger(n) && n >= 1 && n <= 50) {
          const c = lista[n - 1];
          if (!c) dizer(`não há conversa ${n} na lista. /resume mostra a lista.`);
          else abrirAba(projeto?.id ?? null, c.id, c.titulo);
          return true;
        }
        if (!/^[0-9A-Za-z][0-9A-Za-z-]{7,79}$/.test(argBruto)) {
          dizer("id inválido. Copie o id da sessão (no CLI, /status mostra).");
          return true;
        }
        abrirAba(projeto?.id ?? null, null, `↺ ${argBruto.slice(0, 8)}`, { agente, retomar: argBruto });
        return true;
      }
      case "/projeto": {
        if (!arg) {
          dizer(projetosDaGuilda.map((p) => `  ${p.id === projeto?.id ? "●" : " "} ${p.nome} · ${p.modo === "edicao" ? "edição" : "leitura"}`).join("\n") || "  nenhum projeto");
          return true;
        }
        const p = projetosDaGuilda.find((x) => x.nome.toLowerCase().includes(arg));
        if (!p) {
          dizer(`nenhum projeto com "${arg}"`);
          return true;
        }
        escolherProjeto(guilda, p.id);
        if (aba?.sessaoId) abrirAba(p.id, null);
        else mudarAba({ projetoId: p.id });
        dizer(`projeto: ${p.nome}`);
        return true;
      }
      default:
        dizer(`comando desconhecido: ${nome}. /ajuda mostra os comandos.`);
        return true;
    }
  }

  // pedido vindo de outra tela (ex.: Crônica → relatório): manda uma vez por pedido
  const pedidoFeito = useRef(0);
  useEffect(() => {
    if (!pedido || pedido.n === pedidoFeito.current || emAndamento) return;
    pedidoFeito.current = pedido.n;
    void enviar(pedido.texto);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pedido]);

  const prompt = `${login || nomeDono || "você"}@${(projeto?.nome ?? guilda).toLowerCase().replace(/[()]/g, "").replace(/\s+/g, "-")}`;
  const dicas = texto.startsWith("/") && !texto.includes(" ") ? COMANDOS.filter((c) => c.nome.startsWith(texto)) : [];

  return (
    <div
      className="flex flex-col flex-1 min-h-0"
      style={arrastando ? { outline: "2px dashed var(--ouro)", outlineOffset: -6 } : undefined}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setArrastando(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setArrastando(false);
      }}
      onDrop={(e) => {
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        setArrastando(false);
        if (!emAndamento) void subir(e.dataTransfer.files);
      }}
    >
      {/* abas */}
      <div className="flex items-stretch gb-terminal__barra">
        <div className="flex flex-1 min-w-0 overflow-x-auto" role="tablist" aria-label="Conversas abertas">
          {abas.map((a, i) => {
            const sel = i === ativa;
            const roda = a.sessaoId ? rodandoEm[a.sessaoId] : false;
            return (
              <div key={`${a.sessaoId ?? "nova"}-${i}`} className={`gb-terminal__aba${sel ? " gb-terminal__aba--ativa" : ""}`}>
                <button type="button" role="tab" aria-selected={sel} className="gb-terminal__aba-nome" onClick={() => setAbas((s) => ({ ...s, ativa: i }))} title={a.titulo}>
                  {roda && <span className="gb-terminal__ponto" aria-label="rodando" />}
                  {a.tipo === "terminal" && <IconTerminal2 size={13} stroke={1.75} aria-hidden style={{ display: "inline", verticalAlign: "-2px", marginRight: 4, opacity: a.terminalId && encerrados[a.terminalId] ? 0.4 : 1 }} />}
                  {a.titulo || "Nova conversa"}
                </button>
                <button type="button" className="gb-terminal__botao" aria-label={`Fechar a aba ${a.titulo}`} onClick={() => fecharAba(i)}>
                  <IconX size={12} stroke={2} aria-hidden />
                </button>
              </div>
            );
          })}
          <div className="relative flex">
            <button
              type="button"
              className="gb-terminal__botao px-2"
              aria-label="Nova aba"
              aria-haspopup={podeTerminal ? "menu" : undefined}
              aria-expanded={podeTerminal ? menuNova : undefined}
              title={podeTerminal ? "Nova aba: conversa do escriba ou terminal" : "Nova conversa (/nova)"}
              onClick={() => (podeTerminal ? setMenuNova((m) => !m) : abrirAba(projeto?.id ?? null, null))}
            >
              <IconPlus size={14} stroke={2} aria-hidden />
            </button>
          </div>
        </div>
        <div className="flex items-center gap-2 px-2 shrink-0">
          <div className={`flex items-center gap-1${aba?.tipo === "terminal" ? " hidden" : ""}`} role="group" aria-label="Agente">
            {(["claude-code", "codex"] as const).map((a) => (
              <button
                key={a}
                type="button"
                className={`gb-terminal__agente gb-terminal__agente--${a}${a === agente ? " gb-terminal__agente--ativo" : ""}`}
                aria-pressed={a === agente}
                onClick={() => trocarAgente(a)}
                title={
                  a === agente
                    ? `${NOME_AGENTE[a]}${aba?.sessaoId ? " (agente desta conversa)" : ""}`
                    : aba?.sessaoId
                      ? `Abrir conversa nova com o ${NOME_AGENTE[a]}`
                      : `Usar o ${NOME_AGENTE[a]}`
                }
              >
                <MarcaDoAgente agente={a} tamanho={13} />
                <span className="so-leitor">{NOME_AGENTE[a]}</span>
              </button>
            ))}
          </div>
          {projeto && (
            <span className={`gb-terminal__selo${projeto.modo === "edicao" ? " gb-terminal__selo--edicao" : ""}`} title={projeto.modo !== "edicao" ? "Só lê arquivos" : agente === "codex" ? "Codex: edita só dentro da pasta do projeto, sem pedir permissão (sandbox)" : "Edita e roda comandos; o que suas regras não liberam pede permissão"}>
              {projeto.nome} · {projeto.modo === "edicao" ? "edição" : "leitura"}
            </span>
          )}
          <button type="button" className="gb-terminal__botao" onClick={minimizar} aria-label="Minimizar o escriba" title="Minimizar">
            <IconMinus size={16} stroke={1.75} aria-hidden />
          </button>
          <button type="button" className="gb-terminal__botao" onClick={fechar} aria-label="Fechar o escriba">
            <IconX size={16} stroke={1.75} aria-hidden />
          </button>
        </div>
      </div>

      {menuNova && (
        <div role="menu" aria-label="Nova aba" className="gb-terminal__menu" onKeyDown={(e) => e.key === "Escape" && setMenuNova(false)}>
          {NOVAS.map((n) => (
            <button key={n.rotulo} type="button" role="menuitem" className="gb-terminal__menu-item" onClick={() => novaAba(n.inicio)}>
              {n.inicio === null ? <IconPlus size={14} stroke={2} aria-hidden /> : n.inicio === "shell" ? <IconTerminal2 size={14} stroke={1.75} aria-hidden /> : <MarcaDoAgente agente={n.inicio === "codex" ? "codex" : "claude-code"} tamanho={13} />}
              <span className="flex flex-col items-start">
                <span>{n.rotulo}</span>
                <span className="gb-terminal__dim" style={{ fontSize: 11 }}>{n.dica}</span>
              </span>
            </button>
          ))}
        </div>
      )}

      {aba?.tipo === "terminal" && aba.terminalId ? (
        <TerminalXterm
          key={aba.terminalId}
          id={aba.terminalId}
          ativo={visivel}
          aoEncerrar={() => setEncerrados((x) => ({ ...x, [aba.terminalId!]: true }))}
        />
      ) : (
      <>
      {/* saída */}
      <div className="flex-1 overflow-y-auto px-4 py-3" role="log" aria-live="polite">
        <div className="max-w-[920px] flex flex-col gap-2">
          {carregando && <p className="gb-terminal__dim m-0"># abrindo a conversa…</p>}
          {!carregando && itens.length === 0 && (
            <div className="flex flex-col gap-2">
              <p className="gb-terminal__dim m-0">
                # escriba do Beholder · {NOME_AGENTE[agente]} · {projeto?.nome ?? "sem projeto"} ·{" "}
                {projeto?.modo !== "edicao" ? "só leitura" : agente === "codex" ? "edita só na pasta do projeto, sem pedir permissão (sandbox do Codex)" : "pode editar e rodar comandos; o que suas regras não liberam pede permissão"}
                {aba?.retomar && (
                  <>
                    <br /># continuando a sessão {aba.retomar} do CLI ({NOME_AGENTE[agente]}): o agente lembra do que foi dito lá, mas o histórico anterior não aparece aqui. Mande a próxima mensagem.
                  </>
                )}
                <br /># pode fechar a gaveta enquanto ele trabalha: a resposta continua no servidor. /ajuda mostra os comandos.
              </p>
              <div className="flex flex-wrap gap-2">
                {SUGESTOES.map((s) => (
                  <button key={s} type="button" className="gb-terminal__sugestao" onClick={() => enviar(s)}>
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}
          {itens.map((i) => (
            <div key={i.execucaoId} className="flex flex-col gap-1">
              <p className="gb-terminal__pedido m-0">
                <span className="gb-terminal__prompt">{prompt} ›</span> {i.pedido}
                {i.anexos.map((n) => (
                  <span key={n} className="gb-terminal__dim">
                    {" "}
                    <IconPaperclip size={12} stroke={1.75} aria-hidden style={{ display: "inline", verticalAlign: "-2px" }} /> {n}
                  </span>
                ))}
              </p>
              {i.ferramentas.map((p, k) => (
                <p key={k} className="gb-terminal__passo m-0">
                  ▸ {p.rotulo}
                  {p.detalhe && <span className="gb-terminal__dim"> {p.detalhe}</span>}
                </p>
              ))}
              {i.aprovacoes.map((a) => (
                <div key={a.id} className={`gb-terminal__aprovacao gb-terminal__aprovacao--${a.estado}`}>
                  <span className="min-w-0">
                    ? permissão para <b>{a.ferramenta}</b>
                    {a.resumo && <code> {a.resumo}</code>}
                  </span>
                  {a.estado === "pendente" ? (
                    <span className="flex gap-2 shrink-0">
                      <button type="button" className="gb-terminal__permitir" onClick={() => decidir(a, true)}>
                        Permitir
                      </button>
                      <button type="button" className="gb-terminal__negar" onClick={() => decidir(a, false)}>
                        Negar
                      </button>
                    </span>
                  ) : (
                    <span className="gb-terminal__dim shrink-0">{a.estado === "permitida" ? "✓ permitido" : a.estado === "negada" ? "✗ negado" : "· expirou"}</span>
                  )}
                </div>
              ))}
              {i.texto && (
                <div className="gb-terminal__resposta">
                  <Markdown texto={i.texto} />
                </div>
              )}
              {i.estado === "na_fila" && <p className="gb-terminal__dim m-0">… na fila</p>}
              {i.erro && (
                <p className={`m-0 ${i.estado === "parada" ? "gb-terminal__dim" : "gb-terminal__erro"}`}>
                  {i.estado === "parada" ? "■ " : "✗ "}
                  {i.erro}
                </p>
              )}
            </div>
          ))}
          {sistema.map((l, k) => (
            <pre key={k} className="gb-terminal__sistema m-0">
              {l}
            </pre>
          ))}
          <div ref={fim} />
        </div>
      </div>

      {/* anexos */}
      {(anexos.length > 0 || subindo) && (
        <div className="flex flex-wrap items-center gap-2 px-4 pt-2 gb-terminal__dim">
          {anexos.map((a) => (
            <span key={a.id} className="gb-terminal__selo flex items-center gap-1">
              <IconPaperclip size={12} stroke={1.75} aria-hidden /> {a.nome}
              <button type="button" className="gb-terminal__botao" onClick={() => setAnexos((x) => x.filter((y) => y.id !== a.id))} aria-label={`Tirar ${a.nome}`}>
                <IconX size={11} stroke={2} aria-hidden />
              </button>
            </span>
          ))}
          {subindo && <span>enviando…</span>}
          {anexos.length > 0 && !emAndamento && (
            <>
              <span># já está no conhecimento. O que faço?</span>
              {PEDIDOS_ANEXO.map((p) => (
                <button key={p.rotulo} type="button" className="gb-terminal__sugestao" onClick={() => enviar(texto.trim() ? `${p.texto}\n\n${texto}` : p.texto)}>
                  {p.rotulo}
                </button>
              ))}
            </>
          )}
        </div>
      )}

      <label className="flex items-center gap-2 px-4 pt-1 gb-terminal__dim">
        Modelo
        <select
          value={aba?.modelo ?? ""}
          disabled={Boolean(aba?.sessaoId) || carregando}
          onChange={(e) => mudarAba({ agente, modelo: e.target.value || null })}
        >
          <option value="">Padrão do CLI</option>
          {MODELOS[agente].map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
        </select>
      </label>

      {/* status */}
      <div className="flex items-center gap-2 px-4 pt-1 gb-terminal__dim" role="status" style={{ minHeight: 18 }}>
        {emAndamento && (
          <>
            <span className="gb-terminal__giro" aria-hidden />
            <span>{pendente ? "esperando a sua permissão" : (status ?? "trabalhando")}…</span>
          </>
        )}
      </div>

      {/* linha de comando */}
      {dicas.length > 0 && (
        <ul className="m-0 px-4 pt-1 list-none gb-terminal__dim">
          {dicas.map((c) => (
            <li key={c.nome}>
              <b>{c.nome}</b> {c.ajuda}
            </li>
          ))}
        </ul>
      )}
      <form
        className="flex items-end gap-2 px-4 py-3"
        style={{ paddingBottom: "calc(12px + env(safe-area-inset-bottom, 0px))" }}
        onSubmit={(e) => {
          e.preventDefault();
          if (!comando(texto.trim())) void enviar(texto);
        }}
      >
        <input
          ref={seletor}
          type="file"
          accept={ACEITOS}
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files) void subir(e.target.files);
            e.target.value = "";
          }}
        />
        <span className="gb-terminal__prompt pb-2 hidden sm:inline whitespace-nowrap">{prompt} ›</span>
        <label htmlFor="escriba-msg" className="so-leitor">Mensagem ou comando para o escriba</label>
        <textarea
          id="escriba-msg"
          className="gb-terminal__entrada flex-1 resize-none"
          rows={2}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onPaste={(e) => {
            if (e.clipboardData.files.length) {
              e.preventDefault();
              void subir(e.clipboardData.files);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              if (!comando(texto.trim())) void enviar(texto);
            }
          }}
          placeholder={emAndamento ? "trabalhando… /parar interrompe; pode fechar e voltar depois" : "peça em linguagem normal, ou /ajuda"}
          autoFocus
        />
        <button
          type="button"
          className="gb-terminal__botao pb-2"
          onClick={() => seletor.current?.click()}
          disabled={Boolean(emAndamento) || subindo || anexos.length >= 5}
          title="Anexar arquivo (ata, PDF, HTML, print, planilha)"
          aria-label="Anexar arquivo"
        >
          <IconPaperclip size={18} stroke={1.75} aria-hidden />
        </button>
        {emAndamento ? (
          <button type="button" className="gb-terminal__negar" onClick={() => void parar()}>
            Parar
          </button>
        ) : (
          <button type="submit" className="gb-terminal__permitir" aria-label="Enviar">
            Enviar
          </button>
        )}
      </form>
      </>
      )}
    </div>
  );
}
