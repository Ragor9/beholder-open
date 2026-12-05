// Componentes base da linguagem Fluent da Guilda (R0 do redesign). Sem estado: servem a Server e
// Client Components. Visual em estilo/ui.css; cores e medidas só por tokens --gb-*.
import type { ComponentProps, ReactNode } from "react";
import { ICONES } from "./icones-dados";

export type NomeIcone = keyof typeof ICONES;

/** Ícone do Fluent (Windows 11). `cheio` = versão preenchida (use para o estado ativo/selecionado). */
export function Icone({ nome, cheio, tamanho = 20, titulo, className }: { nome: NomeIcone; cheio?: boolean; tamanho?: number; titulo?: string; className?: string }) {
  const caminhos = ICONES[nome][cheio ? 1 : 0];
  return (
    <svg
      className={`ui-icone${className ? ` ${className}` : ""}`}
      width={tamanho}
      height={tamanho}
      viewBox="0 0 20 20"
      fill="currentColor"
      aria-hidden={titulo ? undefined : true}
      role={titulo ? "img" : undefined}
      aria-label={titulo}
    >
      {caminhos.map((d, i) => (
        <path key={i} d={d} />
      ))}
    </svg>
  );
}

type Variante = "padrao" | "primario" | "sutil" | "perigo";
const classeBotao = (v: Variante, compacto?: boolean, extra?: string) =>
  ["ui-botao", v !== "padrao" && `ui-botao--${v}`, compacto && "ui-botao--compacto", extra].filter(Boolean).join(" ");

export function Botao({
  variante = "padrao",
  compacto,
  icone,
  carregando,
  className,
  children,
  type = "button",
  ...resto
}: ComponentProps<"button"> & { variante?: Variante; compacto?: boolean; icone?: NomeIcone; carregando?: boolean }) {
  return (
    <button type={type} className={classeBotao(variante, compacto, className)} data-carregando={carregando || undefined} aria-busy={carregando || undefined} {...resto}>
      {icone && <Icone nome={icone} tamanho={compacto ? 16 : 18} />}
      {children}
    </button>
  );
}

/** Link com cara de botão (para navegação, nunca para ação). */
export function BotaoLink({ variante = "padrao", compacto, icone, className, children, ...resto }: ComponentProps<"a"> & { variante?: Variante; compacto?: boolean; icone?: NomeIcone }) {
  return (
    <a className={classeBotao(variante, compacto, className)} {...resto}>
      {icone && <Icone nome={icone} tamanho={compacto ? 16 : 18} />}
      {children}
    </a>
  );
}

/** Botão só com ícone: `rotulo` é obrigatório (leitor de tela e dica). */
export function BotaoIcone({
  icone,
  rotulo,
  cheio,
  compacto,
  dica = true,
  className,
  type = "button",
  ...resto
}: Omit<ComponentProps<"button">, "children"> & { icone: NomeIcone; rotulo: string; cheio?: boolean; compacto?: boolean; dica?: boolean }) {
  const botao = (
    <button type={type} aria-label={rotulo} className={`ui-botao-icone${compacto ? " ui-botao-icone--compacto" : ""}${className ? ` ${className}` : ""}`} {...resto}>
      <Icone nome={icone} cheio={cheio} tamanho={compacto ? 16 : 18} />
    </button>
  );
  return dica ? <Dica texto={rotulo}>{botao}</Dica> : botao;
}

/** Dica que aparece ao parar o mouse (ou focar pelo teclado), com atraso, como no Windows. */
export function Dica({ texto, children }: { texto: string; children: ReactNode }) {
  return (
    <span className="ui-dica">
      {children}
      <span className="ui-dica__balao" role="tooltip">
        {texto}
      </span>
    </span>
  );
}

/** Atalho de teclado: <Atalho teclas={["Ctrl", "K"]} /> */
export function Atalho({ teclas }: { teclas: string[] }) {
  return (
    <span className="ui-atalho" aria-label={teclas.join(" + ")}>
      {teclas.map((t) => (
        <kbd key={t}>{t}</kbd>
      ))}
    </span>
  );
}

export function Emblema({ tom, children }: { tom?: "destaque" | "perigo" | "sucesso" | "aviso"; children: ReactNode }) {
  return <span className={`ui-emblema${tom ? ` ui-emblema--${tom}` : ""}`}>{children}</span>;
}

export type EstadoExecucao = "rodando" | "aprovar" | "erro" | "ok" | "parado";
const ROTULO_ESTADO: Record<EstadoExecucao, string> = { rodando: "rodando", aprovar: "esperando aprovação", erro: "com erro", ok: "concluída", parado: "parada" };
/** Bolinha de estado (agentes, sincronização). */
export function Estado({ estado }: { estado: EstadoExecucao }) {
  return <span className={`ui-estado ui-estado--${estado}`} role="img" aria-label={ROTULO_ESTADO[estado]} title={ROTULO_ESTADO[estado]} />;
}

/** Selo do rank da missão: o único ornamento da linguagem. */
export function SeloRank({ rank, pequeno }: { rank: "S" | "A" | "B" | "C"; pequeno?: boolean }) {
  return (
    <span className={`ui-selo ui-selo--${rank.toLowerCase()}${pequeno ? " ui-selo--p" : ""}`} role="img" aria-label={`Rank ${rank}`}>
      {rank}
    </span>
  );
}

/** Linha de lista: início (selo/ícone), título + meta, fim (prazo, contador). Vira link com `href`. */
export function Linha({
  inicio,
  titulo,
  meta,
  fim,
  fimPerigo,
  href,
  selecionada,
  onClick,
}: {
  inicio?: ReactNode;
  titulo: ReactNode;
  meta?: ReactNode;
  fim?: ReactNode;
  fimPerigo?: boolean;
  href?: string;
  selecionada?: boolean;
  onClick?: () => void;
}) {
  const miolo = (
    <>
      <span>{inicio}</span>
      <span className="flex flex-col min-w-0">
        <span className="ui-linha__titulo">{titulo}</span>
        {meta && <span className="ui-linha__meta">{meta}</span>}
      </span>
      <span className={`ui-linha__fim${fimPerigo ? " ui-linha__fim--perigo" : ""}`}>{fim}</span>
    </>
  );
  if (href)
    return (
      <a className="ui-linha" href={href} aria-current={selecionada ? "true" : undefined}>
        {miolo}
      </a>
    );
  if (onClick)
    return (
      <button type="button" className="ui-linha" aria-pressed={selecionada} onClick={onClick}>
        {miolo}
      </button>
    );
  return <div className="ui-linha">{miolo}</div>;
}

/** Campo com rótulo, dica e erro. O controle vai como filho e recebe o `id`. */
export function Campo({ id, rotulo, dica, erro, children }: { id: string; rotulo: string; dica?: string; erro?: string; children: ReactNode }) {
  return (
    <div className="ui-campo">
      <label htmlFor={id}>{rotulo}</label>
      {children}
      {erro ? (
        <span className="ui-campo__erro" id={`${id}-erro`} role="alert">
          {erro}
        </span>
      ) : (
        dica && (
          <span className="ui-campo__dica" id={`${id}-dica`}>
            {dica}
          </span>
        )
      )}
    </div>
  );
}

export function Entrada({ className, ...resto }: ComponentProps<"input">) {
  return <input className={`ui-entrada${className ? ` ${className}` : ""}`} {...resto} />;
}
export function AreaTexto({ className, ...resto }: ComponentProps<"textarea">) {
  return <textarea className={`ui-entrada${className ? ` ${className}` : ""}`} {...resto} />;
}

/** Busca com ícone e atalho à direita. */
export function Busca({ atalho, ...resto }: ComponentProps<"input"> & { atalho?: string[] }) {
  return (
    <span className="ui-busca">
      <Icone nome="buscar" tamanho={16} />
      <input type="search" className="ui-entrada" {...resto} />
      {atalho && <Atalho teclas={atalho} />}
    </span>
  );
}

export function Interruptor({ rotulo, ...resto }: Omit<ComponentProps<"input">, "type"> & { rotulo: string }) {
  return (
    <label className="ui-interruptor">
      <input type="checkbox" role="switch" {...resto} />
      {rotulo}
    </label>
  );
}

export function Esqueleto({ largura = "100%", altura = 14 }: { largura?: number | string; altura?: number }) {
  return <span className="ui-esqueleto" style={{ display: "block", width: largura, height: altura }} aria-hidden />;
}
