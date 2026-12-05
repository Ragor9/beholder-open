// Conversa entre a moldura (barra de título, trilho, paleta) e a área de trabalho, por eventos de
// janela: a moldura vive no layout e a mesa na página, e nenhum dos dois manda no outro.
import type { InicioTerminal } from "@/lib/mesa-catalogo";

/** Pede à mesa para abrir (ou focar) o quadro deste caminho. */
export const EVENTO_MESA_ABRIR = "gb:mesa-abrir";
/** Pede à mesa um terminal em escritório próprio. */
export const EVENTO_MESA_TERMINAL = "gb:mesa-terminal";
/** A mesa avisa o que está aberto e em foco (o trilho marca). */
export const EVENTO_MESA_ESTADO = "gb:mesa-estado";
/** Abre a paleta de comandos. */
export const EVENTO_PALETA = "gb:paleta";

export type EstadoMesa = { abertos: string[]; ativo: string | null };

/** Abre um quadro: na mesa, direto; fora dela, vai para a mesa com o pedido na URL. */
export function abrirNaMesa(guilda: string, caminho: string, naMesa: boolean, irPara: (href: string) => void) {
  if (naMesa) window.dispatchEvent(new CustomEvent(EVENTO_MESA_ABRIR, { detail: { caminho } }));
  else irPara(`/${guilda}/mesa?abrir=${encodeURIComponent(caminho)}`);
}

export function abrirTerminalNaMesa(guilda: string, inicio: InicioTerminal, naMesa: boolean, irPara: (href: string) => void) {
  if (naMesa) window.dispatchEvent(new CustomEvent(EVENTO_MESA_TERMINAL, { detail: { inicio } }));
  else irPara(`/${guilda}/mesa?terminal=${inicio}`);
}
