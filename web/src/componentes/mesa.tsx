"use client";

import { useRouter } from "next/navigation";
import { Component, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition, type ReactNode } from "react";
import {
  DockviewReact,
  type DockviewApi,
  type DockviewReadyEvent,
  type DockviewTheme,
  type IDockviewHeaderActionsProps,
  type IDockviewPanelHeaderProps,
  type IDockviewPanelProps,
  type SerializedDockview,
} from "dockview-react";
import "dockview-react/dist/styles/dockview.css";
import { createPortal } from "react-dom";
import { NOME_TERMINAL, QUADROS_PAGINA, caminhoValido, quadroDoCaminho, type DadosMesa, type Escritorio, type InicioTerminal, type QuadroPagina } from "@/lib/mesa-catalogo";
import { ID_ABAS_TITULO } from "./casca/barra-titulo";
import { ID_STATUS_MESA } from "./casca/barra-status";
import { EVENTO_MESA_ABRIR, EVENTO_MESA_ESTADO, EVENTO_MESA_TERMINAL, type EstadoMesa } from "./casca/eventos";
import { Botao, BotaoIcone, Icone, type NomeIcone } from "./ui/basicos";
import { Menu } from "./ui/interativos";
import { ContextoQuadro, type Quadro } from "./link-quadro";
import { useProjetoAtivo } from "./projetos";
import { TerminalXterm } from "./terminal-xterm";
import "./mesa.css";

// Área de trabalho (etapa 8 do PLANO-V2). Quadros com as telas de verdade (montadas no
// servidor, ver app/[guilda]/(painel)/mesa) e terminais, organizados pelo dockview:
// arrastar pelo cabeçalho, dividir, juntar em abas, ajustar as divisões. Cada escritório é
// uma organização; o terminal abre num escritório próprio, ocupando a tela como uma aba.
//
// O que cada quadro mostra mora no parâmetro `caminho` do painel. Mudar o caminho (filtro,
// missão, busca) grava a mesa e pede ao servidor a mesa de novo (router.refresh): o servidor
// lê a organização salva e monta só os quadros abertos.

type Params = { caminho?: string; inicio?: InicioTerminal; terminalId?: string };
type Estado = "salvo" | "salvando" | "pendente" | "falhou" | "conflito";

const ICONE_FLUENT: Record<QuadroPagina["icone"], NomeIcone> = {
  salao: "casa", quadro: "quadro", task: "certoCirculo", dev: "codigo", sessoes: "conversas", corvos: "corvo", calendario: "calendario", grimorio: "grimorio",
  glpi: "link", mapa: "grade", cronica: "cronica", pessoas: "pessoas", projetos: "pasta",
};
/** Ícone Fluent do quadro (barra de tarefas). */
function iconeFluent(params: Params): NomeIcone {
  if (params.inicio) return "terminal";
  const rota = (params.caminho ?? "").split("?")[0];
  if (rota.startsWith("/missao/")) return "bandeira";
  if (rota.startsWith("/desenvolvimento/")) return "codigo";
  if (rota.startsWith("/sessoes/")) return "conversa";
  if (rota === "/grimorio/nota") return "grimorio";
  const q = quadroDoCaminho(params.caminho ?? "");
  return q ? ICONE_FLUENT[q.icone] : "grade";
}
type Tarefa = { id: string; titulo: string; icone: NomeIcone; visivel: boolean; ativo: boolean };

const TEMA: DockviewTheme = { name: "guildboard", className: "gb-dockview", gap: 8, dndOverlayMounting: "absolute", dndPanelOverlay: "group" };

/** Título do quadro a partir do que ele mostra. */
function sobre(params: Params): { titulo: string } {
  if (params.inicio) return { titulo: NOME_TERMINAL[params.inicio] };
  const [rota, busca = ""] = (params.caminho ?? "").split("?");
  const numero = rota === "/glpi" && new URLSearchParams(busca).get("chamado");
  if (numero && /^[1-9]\d{0,9}$/.test(numero)) return { titulo: `GLPI #${numero}` };
  const missao = rota.match(/^\/missao\/(\d+)$/);
  if (missao) return { titulo: `#${missao[1]}` };
  const dev = rota.match(/^\/desenvolvimento\/(\d+)$/);
  if (dev) return { titulo: `Dev #${dev[1]}` };
  const ses = rota.match(/^\/sessoes\/(\d+)$/);
  if (ses) return { titulo: `Sessão #${ses[1]}` };
  if (rota === "/grimorio/nota") {
    const c = new URLSearchParams(busca).get("c") ?? "";
    return { titulo: c.split("/").pop()?.replace(/\.md$/i, "") || "Nota" };
  }
  return { titulo: quadroDoCaminho(params.caminho ?? "")?.titulo ?? (rota || "Quadro") };
}
const rotaDe = (caminho: string) => caminho.split("?")[0];
const novoId = (prefixo: string) => `${prefixo}-${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`;

// ---- contexto da mesa para os componentes do dockview ----

type Mesa = {
  guilda: string;
  conteudos: Record<string, ReactNode>;
  navegar: (painelId: string, href: string) => void;
  fecharPainel: (painelId: string) => void;
  terminalCriado: (painelId: string, terminalId: string) => void;
};
const ContextoMesa = createContext<Mesa | null>(null);
const useMesa = () => useContext(ContextoMesa)!;

/** Um quadro que falha mostra o erro só nele; os outros seguem. */
class ErroQuadro extends Component<{ children: ReactNode }, { erro: boolean }> {
  state = { erro: false };
  static getDerivedStateFromError() {
    return { erro: true };
  }
  render() {
    if (this.state.erro)
      return (
        <p className="apoio m-0" style={{ color: "var(--tinta-2)" }}>
          Não consegui abrir este quadro (talvez o item não exista mais).{" "}
          <button type="button" className="gb-botao gb-botao--discreto" onClick={() => this.setState({ erro: false })}>
            Tentar de novo
          </button>
        </p>
      );
    return this.props.children;
  }
}

function QuadroPaginaPainel({ api, params }: IDockviewPanelProps<Params>) {
  const mesa = useMesa();
  const quadro = useMemo<Quadro>(
    () => ({ navegar: (href) => mesa.navegar(api.id, href), fechar: () => mesa.fecharPainel(api.id) }),
    [mesa, api.id],
  );
  const conteudo = mesa.conteudos[api.id];
  return (
    <ContextoQuadro.Provider value={quadro}>
      <div className="gb-mesa__conteudo">
        <ErroQuadro key={params.caminho ?? ""}>{conteudo ?? <p className="apoio m-0" style={{ color: "var(--tinta-2)" }}>Abrindo…</p>}</ErroQuadro>
      </div>
    </ContextoQuadro.Provider>
  );
}

function QuadroTerminal({ api, params }: IDockviewPanelProps<Params>) {
  const mesa = useMesa();
  const projetoId = useProjetoAtivo(mesa.guilda)?.id ?? null;
  const [situacao, setSituacao] = useState<"abrindo" | "vivo" | "acabou" | "erro">(params.terminalId ? "vivo" : "abrindo");
  const [erro, setErro] = useState("");
  const [visivel, setVisivel] = useState(api.isVisible);
  const pedido = useRef(false);

  const abrir = useCallback(async () => {
    setSituacao("abrindo");
    try {
      const r = await fetch("/api/terminais", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ guilda: mesa.guilda, projetoId, inicio: params.inicio ?? "shell", cols: 120, rows: 32 }),
      });
      const j = (await r.json().catch(() => ({}))) as { terminal?: { id: string }; erro?: string };
      if (!r.ok || !j.terminal) throw new Error(j.erro ?? `HTTP ${r.status}`);
      mesa.terminalCriado(api.id, j.terminal.id);
      setSituacao("vivo");
    } catch (e) {
      setErro(e instanceof Error ? e.message : "não consegui abrir o terminal");
      setSituacao("erro");
    }
  }, [mesa, api.id, params.inicio, projetoId]);

  useEffect(() => {
    const d = api.onDidVisibilityChange((e) => setVisivel(e.isVisible));
    return () => d.dispose();
  }, [api]);

  useEffect(() => {
    if (params.terminalId) {
      // reabrindo a mesa: o terminal ainda existe? (o servidor reiniciado encerra todos)
      fetch(`/api/terminais/${params.terminalId}`).then((r) => r.status === 404 && setSituacao("acabou"), () => {});
    } else if (!pedido.current) {
      pedido.current = true;
      void abrir();
    }
  }, [params.terminalId, abrir]);

  if (situacao === "vivo" && params.terminalId)
    return (
      <div className="gb-mesa__terminal">
        <TerminalXterm id={params.terminalId} ativo={visivel} aoEncerrar={() => setSituacao("acabou")} />
      </div>
    );
  return (
    <div className="gb-mesa__terminal gb-mesa__terminal--aviso">
      <p>{situacao === "abrindo" ? "Abrindo o terminal…" : situacao === "erro" ? `Erro: ${erro}` : "Este terminal foi encerrado."}</p>
      {situacao !== "abrindo" && (
        <button type="button" className="gb-botao" onClick={() => void abrir()}>
          Abrir outro {NOME_TERMINAL[params.inicio ?? "shell"]}
        </button>
      )}
    </div>
  );
}

const COMPONENTES = { pagina: QuadroPaginaPainel, terminal: QuadroTerminal };

// ---- arranjos de encaixe (o "snap" do Windows 11, no ⤢ do quadro) ----

type Arranjo = "colunas" | "largo" | "tres" | "principal" | "grade" | "um";
const ARRANJOS: { id: Arranjo; rotulo: string; celulas: number }[] = [
  { id: "colunas", rotulo: "Dois lado a lado", celulas: 2 },
  { id: "largo", rotulo: "Um largo e um estreito", celulas: 2 },
  { id: "tres", rotulo: "Três colunas", celulas: 3 },
  { id: "principal", rotulo: "Um grande e dois ao lado", celulas: 3 },
  { id: "grade", rotulo: "Quatro em grade", celulas: 4 },
  { id: "um", rotulo: "Só este quadro", celulas: 1 },
];

const ICONE_ARRANJO: Record<Arranjo, NomeIcone> = { colunas: "layoutColunas", largo: "painelDireito", tres: "grade", principal: "painelEsquerdo", grade: "layoutQuatro", um: "expandir" };

/** Reorganiza os quadros do escritório: o quadro em foco vai para o primeiro espaço. */
function organizar(a: DockviewApi, arranjo: Arranjo, foco?: string) {
  if (a.hasMaximizedGroup()) a.exitMaximizedGroup();
  const primeiro = (foco ? a.getPanel(foco) : undefined) ?? a.activePanel ?? a.panels[0];
  if (!primeiro) return;
  if (arranjo === "um") {
    primeiro.api.setActive();
    primeiro.api.maximize();
    return;
  }
  const resto = a.panels.filter((p) => p !== primeiro);
  // junta tudo numa pilha e reparte a partir dela
  for (const p of resto) p.api.moveTo({ group: primeiro.group, position: "center" });
  const por = (i: number, ref: typeof primeiro, position: "right" | "bottom") => resto[i]?.api.moveTo({ group: ref.group, position });
  por(0, primeiro, "right");
  if (arranjo === "tres" && resto[0]) por(1, resto[0], "right");
  if (arranjo === "principal" && resto[0]) por(1, resto[0], "bottom");
  if (arranjo === "grade") {
    por(1, primeiro, "bottom");
    if (resto[0]) por(2, resto[0], "bottom");
  }
  // quadros além dos espaços viram abas do último espaço
  const espacos = ARRANJOS.find((x) => x.id === arranjo)!.celulas;
  const ultimo = resto[Math.min(espacos - 2, resto.length - 1)];
  if (ultimo) for (const p of resto.slice(espacos - 1)) p.api.moveTo({ group: ultimo.group, position: "center" });
  if (resto[0]) {
    const fracao = arranjo === "largo" || arranjo === "principal" ? 0.62 : arranjo === "tres" && resto[1] ? 1 / 3 : 0.5;
    primeiro.group.api.setSize({ width: Math.round(a.width * fracao) });
    if (arranjo === "tres" && resto[1]) resto[0].group.api.setSize({ width: Math.round(a.width / 3) });
  }
  primeiro.api.setActive();
}

/** Flyout preso a um botão, desenhado por cima de tudo (o quadro corta o que passa da borda dele). */
function Flutuante({ ancora, aoFechar, largura, children, ...resto }: { ancora: HTMLElement; aoFechar: () => void; largura: number; children: ReactNode } & React.ComponentProps<"div">) {
  const caixa = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const fora = (e: PointerEvent) => {
      const alvo = e.target as Node;
      if (!caixa.current?.contains(alvo) && !ancora.contains(alvo)) aoFechar();
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") aoFechar();
    };
    document.addEventListener("pointerdown", fora);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("pointerdown", fora);
      document.removeEventListener("keydown", tecla);
    };
  }, [ancora, aoFechar]);
  const r = ancora.getBoundingClientRect();
  return createPortal(
    <div
      ref={caixa}
      className="ui-flyout"
      style={{ position: "fixed", top: r.bottom + 4, left: Math.max(8, Math.min(r.right - largura, window.innerWidth - largura - 8)), width: largura, minWidth: 0 }}
      {...resto}
    >
      {children}
    </div>,
    ancora.closest(".gb-casca") ?? document.body,
  );
}

function Aba({ api, params }: IDockviewPanelHeaderProps<Params>) {
  const { titulo } = sobre(params);
  return (
    <div className="gb-mesa__aba" title={`${titulo} · arraste para mover`}>
      <Icone nome="alca" tamanho={14} className="gb-mesa__alca" />
      <Icone nome={iconeFluent(params)} tamanho={16} />
      <span className="gb-mesa__aba-titulo">{titulo}</span>
      <button
        type="button"
        className="gb-mesa__aba-fechar"
        aria-label={`Fechar ${titulo}`}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          api.close();
        }}
      >
        <Icone nome="fechar" tamanho={12} />
      </button>
    </div>
  );
}

function AcoesGrupo({ api, activePanel, containerApi }: IDockviewHeaderActionsProps) {
  const mesa = useMesa();
  const [max, setMax] = useState(api.isMaximized());
  const [encaixe, setEncaixe] = useState<HTMLElement | null>(null);
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    const d = containerApi.onDidMaximizedGroupChange(() => setMax(api.isMaximized()));
    return () => {
      d.dispose();
      if (espera.current) clearTimeout(espera.current);
    };
  }, [api, containerApi]);
  const fecharEncaixe = useCallback(() => setEncaixe(null), []);
  const fecharMenu = useCallback(() => setMenu(null), []);
  if (!activePanel) return null;
  const params = (activePanel.params ?? {}) as Params;
  const pagina = params.caminho != null;
  const titulo = sobre(params).titulo;

  const agendar = (fazer: () => void, ms: number) => {
    if (espera.current) clearTimeout(espera.current);
    espera.current = setTimeout(fazer, ms);
  };
  const escolher = (fazer: () => void) => () => {
    setMenu(null);
    fazer();
  };

  return (
    // o clique não pode ativar o grupo antes: o dockview refaz este cabeçalho e o clique se perde
    <div className="gb-mesa__acoes" onPointerDown={(e) => e.stopPropagation()} onMouseDown={(e) => e.stopPropagation()}>
      <button
        type="button"
        className="gb-mesa__icone"
        aria-label={max ? `Restaurar ${titulo}` : `Expandir ${titulo}`}
        aria-haspopup="menu"
        aria-expanded={Boolean(encaixe)}
        onClick={() => {
          setEncaixe(null);
          if (max) api.exitMaximized();
          else api.maximize();
        }}
        onMouseEnter={(e) => {
          const el = e.currentTarget;
          agendar(() => setEncaixe(el), 380);
        }}
        onMouseLeave={() => agendar(() => setEncaixe(null), 260)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setEncaixe(e.currentTarget);
          }
        }}
      >
        <Icone nome={max ? "recolher" : "expandir"} tamanho={16} />
      </button>
      {encaixe && (
        <Flutuante
          ancora={encaixe}
          aoFechar={fecharEncaixe}
          largura={236}
          role="menu"
          aria-label="Organizar os quadros"
          onMouseEnter={() => espera.current && clearTimeout(espera.current)}
          onMouseLeave={() => agendar(() => setEncaixe(null), 260)}
        >
          <div className="gb-encaixe">
            {ARRANJOS.map((x) => (
              <button
                key={x.id}
                type="button"
                role="menuitem"
                className={`gb-encaixe__arranjo gb-encaixe__arranjo--${x.id}`}
                aria-label={x.rotulo}
                title={x.rotulo}
                onClick={() => {
                  setEncaixe(null);
                  organizar(containerApi, x.id, activePanel.id);
                }}
              >
                {Array.from({ length: x.celulas }, (_, i) => (
                  <span key={i} />
                ))}
              </button>
            ))}
          </div>
          <p className="gb-encaixe__dica">Organizar: “{titulo}” vai para o espaço em destaque.</p>
        </Flutuante>
      )}

      <button type="button" className="gb-mesa__icone" aria-label={`Mais ações de ${titulo}`} aria-haspopup="menu" aria-expanded={Boolean(menu)} onClick={(e) => setMenu(menu ? null : e.currentTarget)}>
        <Icone nome="reticencias" tamanho={16} />
      </button>
      {menu && (
        <Flutuante ancora={menu} aoFechar={fecharMenu} largura={260} role="menu">
          {pagina && (
            <a role="menuitem" className="ui-menu__item" href={`/${mesa.guilda}${params.caminho}${params.caminho ? "" : "?salao"}`} target="_blank" rel="noreferrer" onClick={() => setMenu(null)}>
              <Icone nome="abrir" tamanho={16} /> Abrir como página
            </a>
          )}
          {pagina && (
            <button type="button" role="menuitem" className="ui-menu__item" onClick={escolher(() => mesa.navegar(activePanel.id, `/${mesa.guilda}${params.caminho}`))}>
              <Icone nome="atualizar" tamanho={16} /> Atualizar
            </button>
          )}
          <button type="button" role="menuitem" className="ui-menu__item" onClick={escolher(() => (max ? api.exitMaximized() : api.maximize()))}>
            <Icone nome={max ? "recolher" : "expandir"} tamanho={16} /> {max ? "Voltar à organização" : "Expandir"}
          </button>
          {containerApi.groups.length > 1 && (
            <button
              type="button"
              role="menuitem"
              className="ui-menu__item"
              onClick={escolher(() => {
                const outro = containerApi.groups.find((g) => g.id !== api.id);
                if (outro) activePanel.api.moveTo({ group: outro, position: "center" });
              })}
            >
              <Icone nome="layoutQuatro" tamanho={16} /> Juntar em abas com outro quadro
            </button>
          )}
          <hr className="ui-menu__sep" />
          {containerApi.panels.length > 1 && (
            <button
              type="button"
              role="menuitem"
              className="ui-menu__item"
              onClick={escolher(() => {
                for (const p of containerApi.panels.filter((x) => x.id !== activePanel.id)) p.api.close();
              })}
            >
              <span style={{ width: 16 }} /> Fechar os outros quadros
            </button>
          )}
          <button type="button" role="menuitem" className="ui-menu__item ui-menu__item--perigo" onClick={escolher(() => activePanel.api.close())}>
            <Icone nome="fechar" tamanho={16} /> Fechar quadro
          </button>
        </Flutuante>
      )}
    </div>
  );
}

function Vazio() {
  return (
    <div className="gb-mesa__vazio">
      <p className="corpo m-0">Escritório vazio.</p>
      <p className="apoio m-0">Abra uma tela pelo menu à esquerda ou por “Adicionar”, embaixo.</p>
    </div>
  );
}

// ---- tela pequena: os quadros um abaixo do outro, sem arrastar ----
function assinarLargura(avisar: () => void) {
  const m = window.matchMedia("(min-width: 768px)");
  m.addEventListener("change", avisar);
  return () => m.removeEventListener("change", avisar);
}
const semAssinatura = () => () => {};
const larga = () => window.matchMedia("(min-width: 768px)").matches;

export function MesaDeTrabalho({
  guilda,
  inicial,
  revisaoInicial,
  conteudos,
  catalogo,
  podeTerminal,
}: {
  guilda: string;
  inicial: DadosMesa;
  revisaoInicial: number;
  conteudos: Record<string, ReactNode>;
  /** ids do QUADROS_PAGINA que este perfil pode abrir */
  catalogo: string[];
  podeTerminal: boolean;
}) {
  const router = useRouter();
  const computador = useSyncExternalStore(assinarLargura, larga, () => true);
  const api = useRef<DockviewApi | null>(null);
  const dados = useRef<DadosMesa>(inicial);
  const revisao = useRef(revisaoInicial);
  const [escritorios, setEscritorios] = useState(() => inicial.escritorios.map(({ id, nome, fundo }) => ({ id, nome, fundo })));
  const [ativo, setAtivo] = useState(inicial.ativo);
  const [contagem, setContagem] = useState<Record<string, number>>({});
  const [estado, setEstado] = useState<Estado>("salvo");
  const [conflito, setConflito] = useState<{ revisao: number; dados: DadosMesa | null } | null>(null);
  const [tarefas, setTarefas] = useState<Tarefa[]>([]);
  const [arrastando, setArrastando] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const gravando = useRef<Promise<void> | null>(null);
  const aplicando = useRef(false);
  const [atualizando, iniciarAtualizacao] = useTransition();


  /** Copia a organização atual do dockview para o escritório ativo. */
  const capturar = useCallback(() => {
    const a = api.current;
    if (!a) return;
    const layout: SerializedDockview | null = a.panels.length ? a.toJSON() : null;
    dados.current = {
      ...dados.current,
      escritorios: dados.current.escritorios.map((e) => (e.id === dados.current.ativo ? { ...e, layout } : e)),
    };
    setContagem((c) => ({ ...c, [dados.current.ativo]: a.panels.length }));
  }, []);

  const gravar = useCallback(async (): Promise<boolean> => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    while (gravando.current) await gravando.current;
    let ok = false;
    const vez = (async () => {
      setEstado("salvando");
      try {
        const r = await fetch("/api/mesa", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ guilda, revisao: revisao.current, dados: dados.current }),
        });
        const j = (await r.json().catch(() => ({}))) as { revisao?: number; atual?: { revisao: number; dados: DadosMesa | null } };
        if (r.status === 409 && j.atual) {
          setConflito(j.atual);
          setEstado("conflito");
        } else if (!r.ok || !j.revisao) {
          setEstado("falhou");
        } else {
          revisao.current = j.revisao;
          setEstado("salvo");
          ok = true;
        }
      } catch {
        setEstado("falhou");
      }
    })();
    gravando.current = vez;
    await vez;
    gravando.current = null;
    return ok;
  }, [guilda]);

  /** Mudança só de organização: grava daqui a pouco, juntando as próximas. */
  const agendar = useCallback(() => {
    if (aplicando.current) return;
    capturar();
    setEstado((e) => (e === "conflito" ? e : "pendente"));
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void gravar(), 700);
  }, [capturar, gravar]);

  /** Mudança no que os quadros mostram: grava já e pede ao servidor os quadros de novo. */
  const gravarERecarregar = useCallback(async () => {
    capturar();
    if (await gravar()) iniciarAtualizacao(() => router.refresh());
  }, [capturar, gravar, router]);

  // falha de rede: tenta de novo a cada 15 s
  useEffect(() => {
    if (estado !== "falhou") return;
    const t = setInterval(() => void gravar(), 15_000);
    return () => clearInterval(t);
  }, [estado, gravar]);

  // não sair com mudança por gravar
  useEffect(() => {
    const antes = (e: BeforeUnloadEvent) => {
      if (timer.current || gravando.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", antes);
    return () => window.removeEventListener("beforeunload", antes);
  }, []);

  /** Põe o layout de um escritório no dockview (ou o deixa vazio). */
  const aplicar = useCallback((esc: Escritorio | undefined) => {
    const a = api.current;
    if (!a) return;
    aplicando.current = true;
    try {
      if (esc?.layout) a.fromJSON(esc.layout as SerializedDockview);
      else a.clear();
    } catch {
      a.clear();
    } finally {
      aplicando.current = false;
    }
    setContagem((c) => ({ ...c, [esc?.id ?? ""]: a.panels.length }));
  }, []);

  const adicionarPagina = useCallback(
    (caminho: string, junto?: string) => {
      const a = api.current;
      if (!a) return;
      const ja = a.panels.find((p) => (p.params as Params | undefined)?.caminho === caminho);
      if (ja) return ja.api.setActive();
      const ref = junto ? a.getPanel(junto) : a.activePanel;
      a.addPanel({
        id: novoId("q"),
        component: "pagina",
        tabComponent: "aba",
        params: { caminho } satisfies Params,
        title: sobre({ caminho }).titulo,
        renderer: "always",
        minimumWidth: 280,
        minimumHeight: 160,
        ...(ref ? { position: { referenceGroup: ref.group, direction: caminho.startsWith("/glpi?chamado=") ? "within" as const : "right" as const } } : {}),
      });
      void gravarERecarregar();
    },
    [gravarERecarregar],
  );

  const contexto = useMemo<Mesa>(
    () => ({
      guilda,
      conteudos,
      navegar(painelId, href) {
        const a = api.current;
        const p = a?.getPanel(painelId);
        if (!a || !p) return;
        const base = `/${guilda}`;
        if (href !== base && !href.startsWith(`${base}/`) && !href.startsWith(`${base}?`)) {
          window.location.assign(href);
          return;
        }
        const caminho = href.slice(base.length);
        const atual = ((p.params ?? {}) as Params).caminho ?? "";
        if (rotaDe(caminho) === rotaDe(atual)) {
          p.api.updateParameters({ caminho });
          p.api.setTitle(sobre({ caminho }).titulo);
          void gravarERecarregar();
        } else {
          adicionarPagina(caminho, painelId);
        }
      },
      fecharPainel(painelId) {
        api.current?.getPanel(painelId)?.api.close();
      },
      terminalCriado(painelId, terminalId) {
        const p = api.current?.getPanel(painelId);
        if (!p) return;
        p.api.updateParameters({ ...((p.params ?? {}) as Params), terminalId });
        agendar();
      },
    }),
    [guilda, conteudos, gravarERecarregar, adicionarPagina, agendar],
  );

  function aoFicarPronto(e: DockviewReadyEvent) {
    api.current = e.api;
    aplicar(dados.current.escritorios.find((x) => x.id === dados.current.ativo));
    const contar = () => setContagem((c) => ({ ...c, [dados.current.ativo]: e.api.panels.length }));
    contar();
    // barra de tarefas e trilho acompanham o que está aberto e em foco
    const acompanhar = () => {
      const ativoId = e.api.activePanel?.id;
      const lista = e.api.panels.map((p) => {
        const params = (p.params ?? {}) as Params;
        return { id: p.id, titulo: sobre(params).titulo, icone: iconeFluent(params), visivel: p.api.isVisible, ativo: p.id === ativoId };
      });
      setTarefas(lista);
      const caminhoDe = (id?: string) => ((e.api.getPanel(id ?? "")?.params ?? {}) as Params).caminho ?? null;
      const estado: EstadoMesa = { abertos: e.api.panels.map((p) => ((p.params ?? {}) as Params).caminho).filter((c): c is string => c != null), ativo: caminhoDe(ativoId) };
      window.dispatchEvent(new CustomEvent<EstadoMesa>(EVENTO_MESA_ESTADO, { detail: estado }));
    };
    acompanhar();
    e.api.onDidLayoutChange(() => {
      agendar();
      acompanhar();
    });
    e.api.onDidActivePanelChange(() => acompanhar());
    // arraste: a barra de tarefas explica onde soltar; Esc desiste (o drop é recusado)
    let desistiu = false;
    const comecou = () => {
      desistiu = false;
      setArrastando(true);
      const fim = () => {
        setArrastando(false);
        document.removeEventListener("dragend", fim, true);
        document.removeEventListener("drop", fim, true);
        document.removeEventListener("keydown", esc, true);
      };
      const esc = (k: KeyboardEvent) => {
        if (k.key === "Escape") desistiu = true;
      };
      document.addEventListener("dragend", fim, true);
      document.addEventListener("drop", fim, true);
      document.addEventListener("keydown", esc, true);
    };
    e.api.onWillDragPanel(comecou);
    e.api.onWillDragGroup(comecou);
    e.api.onWillDrop((d) => {
      if (desistiu) d.preventDefault();
    });
    e.api.onDidRemovePanel(() => contar());
    e.api.onDidAddPanel(() => contar());
    // primeira vez nesta guilda: começa com Salão + Quadro
    if (revisaoInicial === 0 && e.api.panels.length === 0) organizarPadrao();
    // pedido vindo de fora da mesa (trilho/paleta em outra página): ?abrir=<caminho> ou ?terminal=<inicio>
    const pedido = new URLSearchParams(window.location.search);
    const abrir = pedido.get("abrir");
    const terminal = pedido.get("terminal") as InicioTerminal | null;
    if (abrir != null || terminal) {
      window.history.replaceState(null, "", window.location.pathname);
      if (abrir != null && caminhoValido(abrir)) adicionarPagina(abrir);
      if (terminal && terminal in NOME_TERMINAL) novoEscritorio(NOME_TERMINAL[terminal].replace(" (CLI)", ""), terminal);
    }
  }

  async function trocarEscritorio(id: string) {
    if (id === dados.current.ativo) return;
    capturar();
    dados.current = { ...dados.current, ativo: id };
    setAtivo(id);
    const esc = dados.current.escritorios.find((x) => x.id === id);
    aplicar(esc);
    // os quadros de todos os escritórios já vêm do servidor; só recarrega se faltar algum
    const faltando = Object.entries(((esc?.layout as SerializedDockview | null)?.panels ?? {}) as Record<string, { params?: Params }>).some(
      ([pid, p]) => p.params?.caminho != null && !(pid in conteudos),
    );
    if (faltando) await gravarERecarregar();
    else void gravar();
  }

  function novoEscritorio(nome?: string, inicio?: InicioTerminal) {
    if (dados.current.escritorios.length >= 8) return window.alert("No máximo 8 escritórios.");
    const n = nome ?? window.prompt("Nome do novo escritório:", `Escritório ${dados.current.escritorios.length + 1}`)?.trim();
    if (!n) return;
    capturar();
    const esc: Escritorio = { id: novoId("e"), nome: n.slice(0, 40), fundo: "noite", layout: null };
    dados.current = { ...dados.current, ativo: esc.id, escritorios: [...dados.current.escritorios, esc] };
    setEscritorios((l) => [...l, { id: esc.id, nome: esc.nome, fundo: esc.fundo }]);
    setAtivo(esc.id);
    aplicar(esc);
    if (inicio) {
      api.current?.addPanel({ id: novoId("t"), component: "terminal", tabComponent: "aba", params: { inicio } satisfies Params, title: NOME_TERMINAL[inicio], renderer: "always" });
    }
    void gravarERecarregar();
  }

  function renomear(id: string) {
    const e = escritorios.find((x) => x.id === id);
    const n = window.prompt("Novo nome do escritório:", e?.nome)?.trim();
    if (!n) return;
    dados.current = { ...dados.current, escritorios: dados.current.escritorios.map((x) => (x.id === id ? { ...x, nome: n.slice(0, 40) } : x)) };
    setEscritorios((l) => l.map((x) => (x.id === id ? { ...x, nome: n.slice(0, 40) } : x)));
    void gravar();
  }

  async function apagar(id: string) {
    if (escritorios.length <= 1) return;
    const e = escritorios.find((x) => x.id === id);
    if (!window.confirm(`Fechar o escritório "${e?.nome}" com os quadros dele? Os terminais abertos nele continuam no servidor até você fechá-los no console.`)) return;
    capturar();
    const resto = dados.current.escritorios.filter((x) => x.id !== id);
    const novoAtivo = dados.current.ativo === id ? resto[0].id : dados.current.ativo;
    dados.current = { ...dados.current, ativo: novoAtivo, escritorios: resto };
    setEscritorios((l) => l.filter((x) => x.id !== id));
    if (novoAtivo !== ativo) {
      setAtivo(novoAtivo);
      aplicar(resto.find((x) => x.id === novoAtivo));
    }
    await gravarERecarregar();
  }

  function organizarPadrao() {
    const a = api.current;
    if (!a) return;
    if (a.panels.length && !window.confirm("Trocar a organização deste escritório por Hoje + Chamados lado a lado?")) return;
    aplicando.current = true;
    a.clear();
    aplicando.current = false;
    const salao = a.addPanel({ id: novoId("q"), component: "pagina", tabComponent: "aba", params: { caminho: "" }, title: "Hoje", renderer: "always" });
    a.addPanel({ id: novoId("q"), component: "pagina", tabComponent: "aba", params: { caminho: "/quadro?tipo=missoes" }, title: "Chamados", renderer: "always", position: { referenceGroup: salao.group, direction: "right" } });
    void gravarERecarregar();
  }

  function resolverConflito(usar: "deles" | "meu") {
    const c = conflito;
    setConflito(null);
    if (!c) return;
    revisao.current = c.revisao;
    if (usar === "meu" || !c.dados) return void gravar();
    dados.current = c.dados;
    setEscritorios(c.dados.escritorios.map(({ id, nome, fundo }) => ({ id, nome, fundo })));
    setAtivo(c.dados.ativo);
    aplicar(c.dados.escritorios.find((x) => x.id === c.dados!.ativo));
    setEstado("salvo");
    router.refresh();
  }

  const disponiveis = QUADROS_PAGINA.filter((q) => catalogo.includes(q.id));

  // moldura: abas na barra de título e salvamento na barra de status (portais nos espaços do layout)
  const alvoAbas = useSyncExternalStore(semAssinatura, () => document.getElementById(ID_ABAS_TITULO), () => null);
  const alvoStatus = useSyncExternalStore(semAssinatura, () => document.getElementById(ID_STATUS_MESA), () => null);

  // pedidos da moldura (trilho, paleta): abrir quadro e terminal
  const pedidos = useRef({ adicionarPagina, novoEscritorio });
  useEffect(() => {
    pedidos.current = { adicionarPagina, novoEscritorio };
  });
  useEffect(() => {
    const abrir = (e: Event) => {
      const c = (e as CustomEvent<{ caminho?: unknown }>).detail?.caminho;
      if (caminhoValido(c)) pedidos.current.adicionarPagina(c);
    };
    const terminal = (e: Event) => {
      const t = (e as CustomEvent<{ inicio?: InicioTerminal }>).detail?.inicio;
      if (t && t in NOME_TERMINAL) pedidos.current.novoEscritorio(NOME_TERMINAL[t].replace(" (CLI)", ""), t);
    };
    window.addEventListener(EVENTO_MESA_ABRIR, abrir);
    window.addEventListener(EVENTO_MESA_TERMINAL, terminal);
    return () => {
      window.removeEventListener(EVENTO_MESA_ABRIR, abrir);
      window.removeEventListener(EVENTO_MESA_TERMINAL, terminal);
    };
  }, []);

  if (!computador) {
    // celular: os quadros abertos, em coluna, sem arrastar
    const esc = inicial.escritorios.find((e) => e.id === inicial.ativo);
    const paineis = Object.entries(((esc?.layout as SerializedDockview | null)?.panels ?? {}) as Record<string, { params?: Params }>);
    return (
      <ContextoMesa.Provider value={contexto}>
        <div className="gb-mesa-pilha">
          {paineis
            .filter(([, p]) => p.params?.caminho != null)
            .map(([id, p]) => (
              <section key={id} className="gb-cartao flex flex-col gap-3">
                <h2 className="gb-rotulo m-0">{sobre(p.params ?? {}).titulo}</h2>
                <ContextoQuadro.Provider value={{ navegar: (href) => window.location.assign(href), fechar: () => {} }}>{conteudos[id]}</ContextoQuadro.Provider>
              </section>
            ))}
          {paineis.length === 0 && <p className="apoio">A área de trabalho se organiza no computador. Use as abas de baixo.</p>}
        </div>
      </ContextoMesa.Provider>
    );
  }

  const abas = (
    <div className="gb-esc" role="tablist" aria-label="Escritórios">
      {escritorios.map((e) => (
        <div
          key={e.id}
          role="tab"
          tabIndex={0}
          className="gb-esc__aba"
          aria-selected={e.id === ativo}
          title={`${e.nome} · clique duas vezes para renomear`}
          onClick={() => void trocarEscritorio(e.id)}
          onDoubleClick={() => renomear(e.id)}
          onKeyDown={(k) => {
            if (k.key === "Enter" || k.key === " ") {
              k.preventDefault();
              void trocarEscritorio(e.id);
            }
          }}
          onAuxClick={(m) => {
            if (m.button === 1 && escritorios.length > 1) void apagar(e.id);
          }}
        >
          <Icone nome={/claude|codex|powershell/i.test(e.nome) ? "terminal" : "grade"} tamanho={14} />
          <span className="gb-esc__nome">{e.nome}</span>
          <span className="ui-contador">{contagem[e.id] ?? (inicial.escritorios.find((x) => x.id === e.id)?.layout ? "·" : 0)}</span>
          {escritorios.length > 1 && (
            <span
              role="button"
              tabIndex={-1}
              className="gb-esc__fechar"
              aria-label={`Fechar o escritório ${e.nome}`}
              onClick={(c) => {
                c.stopPropagation();
                void apagar(e.id);
              }}
            >
              <Icone nome="fechar" tamanho={12} />
            </span>
          )}
        </div>
      ))}
      <BotaoIcone icone="mais" rotulo="Novo escritório" compacto className="gb-esc__novo" onClick={() => novoEscritorio()} />
    </div>
  );

  const textoEstado = atualizando
    ? "Atualizando os quadros…"
    : estado === "salvo"
      ? "Mesa salva na sua conta"
      : estado === "salvando"
        ? "Salvando a mesa…"
        : estado === "pendente"
          ? "Mudanças por salvar…"
          : estado === "falhou"
            ? "Mesa não salvou (sem conexão) · tentando de novo"
            : "Conflito com outra janela";
  const classeEstado = estado === "falhou" || estado === "conflito" ? "gb-status__erro" : atualizando || estado !== "salvo" ? "gb-status__vivo" : "gb-status__ok";

  return (
    <ContextoMesa.Provider value={contexto}>
      {alvoAbas ? createPortal(abas, alvoAbas) : abas}
      {alvoStatus && createPortal(<span className={classeEstado}>{textoEstado}</span>, alvoStatus)}
      <div className={`gb-mesa${arrastando ? " gb-mesa--arrastando" : ""}`}>
        {conflito && (
          <div className="gb-mesa__conflito" role="alert">
            <Icone nome="aviso" />
            A mesa foi mudada em outra janela.
            <Botao compacto onClick={() => resolverConflito("deles")}>
              Carregar a de lá
            </Botao>
            <Botao compacto variante="primario" onClick={() => resolverConflito("meu")}>
              Manter esta
            </Botao>
          </div>
        )}

        <div className="gb-mesa__area">
          <DockviewReact
            components={COMPONENTES}
            tabComponents={{ aba: Aba }}
            defaultTabComponent={Aba}
            rightHeaderActionsComponent={AcoesGrupo}
            watermarkComponent={Vazio}
            onReady={aoFicarPronto}
            theme={TEMA}
            disableFloatingGroups
          />
        </div>

        <nav className="gb-tarefas" aria-label="Quadros deste escritório">
          <div className="gb-tarefas__lado">
            <Menu
              lado="cima-inicio"
              gatilho={(p) => (
                <Botao variante="sutil" icone="grade" {...p}>
                  Adicionar
                </Botao>
              )}
              itens={[
                { tipo: "grupo", rotulo: "Neste escritório, ao lado do quadro em foco" },
                ...disponiveis.map((q) => ({ rotulo: q.titulo, icone: ICONE_FLUENT[q.icone], aoEscolher: () => adicionarPagina(q.caminho) })),
                ...(podeTerminal
                  ? [
                      { tipo: "separador" as const },
                      { tipo: "grupo" as const, rotulo: "Terminal, numa aba própria" },
                      ...(["claude", "codex", "shell"] as const).map((t) => ({
                        rotulo: NOME_TERMINAL[t],
                        icone: "terminal" as const,
                        // só roda no clique (o compilador do React acha que o ref é lido no render)
                        // eslint-disable-next-line react-hooks/refs
                        aoEscolher: () => novoEscritorio(NOME_TERMINAL[t].replace(" (CLI)", ""), t),
                      })),
                    ]
                  : []),
              ]}
            />
            <Menu
              lado="cima-inicio"
              gatilho={(p) => (
                <Botao variante="sutil" icone="layoutColunas" {...p}>
                  Organizar
                </Botao>
              )}
              itens={[
                { tipo: "grupo", rotulo: "Arranjos (o quadro em foco vai primeiro)" },
                ...ARRANJOS.map((x) => ({ rotulo: x.rotulo, icone: ICONE_ARRANJO[x.id], aoEscolher: () => api.current && organizar(api.current, x.id) })),
                { tipo: "separador" as const },
                { rotulo: "Voltar à organização", icone: "recolher" as const, aoEscolher: () => api.current?.exitMaximizedGroup() },
                { rotulo: "Recomeçar com Hoje e Chamados", icone: "atualizar" as const, aoEscolher: organizarPadrao },
              ]}
            />
          </div>
          <div className="gb-tarefas__itens">
            {tarefas.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`gb-tarefa${t.visivel ? " gb-tarefa--visivel" : ""}${t.ativo ? " gb-tarefa--ativa" : ""}`}
                title={`${t.titulo} · clique do meio fecha`}
                onClick={() => api.current?.getPanel(t.id)?.api.setActive()}
                onAuxClick={(m) => {
                  if (m.button === 1) api.current?.getPanel(t.id)?.api.close();
                }}
              >
                <Icone nome={t.icone} cheio={t.ativo} tamanho={16} />
                <span>{t.titulo}</span>
              </button>
            ))}
          </div>
          <div className="gb-tarefas__lado gb-tarefas__lado--fim">
            <span className="ui-legenda">{arrastando ? "Solte na borda para dividir, no centro para juntar em abas · Esc desiste" : "Arraste pelo cabeçalho · passe o mouse no ⤢ para organizar"}</span>
          </div>
        </nav>
      </div>
    </ContextoMesa.Provider>
  );
}
