// Catálogo da área de trabalho (etapa 8): os quadros que podem ir para a mesa. Vale para o
// navegador e para o servidor (a gravação recusa o que não está aqui).
import type { Permissao } from "./permissoes";

/** Quadro que mostra uma tela do Beholder (a mesma rota de sempre, sem a moldura). */
export type QuadroPagina = {
  id: string;
  titulo: string;
  /** caminho depois de /<guilda> */
  caminho: string;
  icone: "salao" | "quadro" | "task" | "glpi" | "dev" | "sessoes" | "corvos" | "calendario" | "grimorio" | "cronica" | "pessoas" | "projetos" | "mapa";
  permissao: Permissao;
};

// Nomes operacionais (D-36): as rotas e ids internos continuam os de antes (salao, quadro,
// corvos, grimorio, cronica), para não quebrar layouts salvos nem links.
export const QUADROS_PAGINA: QuadroPagina[] = [
  { id: "salao", titulo: "Hoje", caminho: "", icone: "salao", permissao: "painel.ver" },
  { id: "quadro", titulo: "Chamados", caminho: "/quadro?tipo=missoes", icone: "quadro", permissao: "painel.ver" },
  { id: "glpi", titulo: "GLPI", caminho: "/glpi", icone: "glpi", permissao: "glpi.sincronizar" },
  { id: "task", titulo: "Task", caminho: "/quadro?tipo=tarefas", icone: "task", permissao: "painel.ver" },
  { id: "desenvolvimento", titulo: "Desenvolvimento", caminho: "/desenvolvimento", icone: "dev", permissao: "painel.ver" },
  { id: "sessoes", titulo: "Sessões de IA", caminho: "/sessoes", icone: "sessoes", permissao: "escriba.usar" },
  { id: "corvos", titulo: "Lembretes", caminho: "/corvos", icone: "corvos", permissao: "corvos.ver" },
  { id: "calendario", titulo: "Calendário", caminho: "/calendario", icone: "calendario", permissao: "calendario.ver" },
  { id: "grimorio", titulo: "Conhecimento", caminho: "/grimorio", icone: "grimorio", permissao: "grimorio.ver" },
  { id: "mapa", titulo: "Mapa do conhecimento", caminho: "/grimorio/mapa", icone: "mapa", permissao: "grimorio.ver" },
  { id: "cronica", titulo: "Diário", caminho: "/cronica", icone: "cronica", permissao: "cronica.ver" },
  { id: "pessoas", titulo: "Pessoas", caminho: "/pessoas", icone: "pessoas", permissao: "usuarios.gerir" },
  { id: "projetos", titulo: "Projetos", caminho: "/projetos", icone: "projetos", permissao: "projetos.gerir" },
];

/**
 * Quadro do catálogo que corresponde a um caminho (com ou sem busca). Chamados e Task são a
 * mesma tela (/quadro) e se separam pelo parâmetro tipo; sem ele, conta como Chamados.
 */
export function quadroDoCaminho(caminho: string): QuadroPagina | undefined {
  const [rota, busca = ""] = caminho.split("?");
  if (rota === "/quadro") {
    const tarefas = new URLSearchParams(busca).get("tipo") === "tarefas";
    return QUADROS_PAGINA.find((q) => q.id === (tarefas ? "task" : "quadro"));
  }
  return QUADROS_PAGINA.find((q) => q.caminho === rota);
}

export const INICIOS_TERMINAL = ["shell", "claude", "codex"] as const;
export type InicioTerminal = (typeof INICIOS_TERMINAL)[number];
export const NOME_TERMINAL: Record<InicioTerminal, string> = { shell: "PowerShell", claude: "Claude (CLI)", codex: "Codex (CLI)" };

/** Componentes que o dockview pode montar. */
export const COMPONENTES_MESA = ["pagina", "terminal"] as const;

export const FUNDOS = ["noite", "madeira", "floresta", "ardosia"] as const;
export type Fundo = (typeof FUNDOS)[number];

export type Escritorio = { id: string; nome: string; fundo: Fundo; layout: unknown };
export type DadosMesa = { versao: 1; ativo: string; escritorios: Escritorio[] };

/** Caminho de tela aceito num quadro: relativo à guilda, sem protocolo, sem "//" nem "..". */
export function caminhoValido(c: unknown): c is string {
  return (
    typeof c === "string" &&
    c.length <= 300 &&
    /^(\/[A-Za-z0-9\-_/]*)?(\?[A-Za-z0-9=&%._\-+~]*)?$/.test(c) &&
    !c.includes("//") &&
    !c.includes("..")
  );
}
