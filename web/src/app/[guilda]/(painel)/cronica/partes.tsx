"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { editarRelatorioAcao, fecharRelatorioAcao, registrarFeitoAcao, removerFeitoAcao, situacaoFeitoAcao, type EstadoForm } from "@/app/acoes";
import { useAcesso } from "@/componentes/acesso";
import { EVENTO_PEDIDO } from "@/componentes/gaveta-escriba";
import { Botao, BotaoIcone, Campo, Entrada } from "@/componentes/ui/basicos";
import { Dialogo } from "@/componentes/ui/interativos";
import { rotuloPeriodo, type Periodo } from "@/lib/periodo";

export function NovoFeito(props: { guilda: string; hoje: string }) {
  const { pode } = useAcesso();
  return pode("cronica.editar") ? <FormNovoFeito {...props} /> : null;
}

function FormNovoFeito({ guilda, hoje }: { guilda: string; hoje: string }) {
  const [estado, enviar, pendente] = useActionState<EstadoForm, FormData>(registrarFeitoAcao.bind(null, guilda), {});
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (estado.ok) form.current?.reset();
  }, [estado]);
  return (
    <form ref={form} action={enviar} className="ui-grupo">
      <label htmlFor="feito" className="ui-secao">
        Registrar um feito
      </label>
      <div className="flex gap-2 flex-wrap">
        <Entrada id="feito" name="texto" className="flex-1 min-w-[220px]" placeholder="Ex.: orientei o usuário sobre o estorno" maxLength={1000} required autoComplete="off" style={{ width: "auto" }} />
        <label htmlFor="feito-dia" className="so-leitor">
          Dia
        </label>
        <Entrada id="feito-dia" name="dia" type="date" defaultValue={hoje} max={hoje} style={{ width: 160 }} />
        <Botao variante="primario" type="submit" carregando={pendente}>
          Registrar
        </Botao>
      </div>
      <label className="flex items-center gap-2 ui-legenda">
        <input type="checkbox" name="andamento" /> ainda em andamento (depende de terceiro, correção ou validação)
      </label>
      {estado.erro && (
        <span className="ui-campo__erro" role="alert">
          {estado.erro}
        </span>
      )}
      {!estado.erro && (
        <span className="ui-grupo__nota" role="status">
          {estado.ok ? "Registrado." : "Chamados e tasks concluídos já entram sozinhos. Aqui vai o resto: e-mail respondido, orientação, análise."}
        </span>
      )}
    </form>
  );
}

export function AcoesFeito(props: { guilda: string; id: number; situacao: "finalizado" | "em_andamento" }) {
  const { pode } = useAcesso();
  return pode("cronica.editar") ? <AcoesFeitoAtivas {...props} /> : null;
}

function AcoesFeitoAtivas({ guilda, id, situacao }: { guilda: string; id: number; situacao: "finalizado" | "em_andamento" }) {
  const [pendente, iniciar] = useTransition();
  return (
    <span className="ui-linha__acoes">
      {situacao === "em_andamento" && (
        <Botao compacto variante="sutil" icone="certo" disabled={pendente} onClick={() => iniciar(() => situacaoFeitoAcao(guilda, id, "finalizado"))}>
          Finalizou
        </Botao>
      )}
      <BotaoIcone
        icone="apagar"
        rotulo="Apagar este feito"
        compacto
        disabled={pendente}
        onClick={() => {
          if (window.confirm("Apagar este registro do diário?")) iniciar(() => removerFeitoAcao(guilda, id));
        }}
      />
    </span>
  );
}

export function PedirRelatorio({ periodo, refazer }: { periodo: Periodo; refazer: boolean }) {
  const { pode } = useAcesso();
  const pedir = () =>
    window.dispatchEvent(
      new CustomEvent(EVENTO_PEDIDO, {
        detail: `${refazer ? "Refaz" : "Monta"} o relatório quinzenal de ${rotuloPeriodo(periodo)} (de=${periodo.de}, ate=${periodo.ate}).`,
      }),
    );
  if (!pode("escriba.usar")) return null;
  return (
    <Botao variante={refazer ? "padrao" : "primario"} icone="brilho" onClick={pedir}>
      {refazer ? "Refazer com o escriba" : "Pedir o relatório ao escriba"}
    </Botao>
  );
}

/** Revisão do rascunho (D-40): editar o Markdown e fechar; fechado não é mais sobrescrito pelo escriba. */
export function RevisarRelatorio({ guilda, id, titulo, texto, fechado }: { guilda: string; id: number; titulo: string; texto: string; fechado: boolean }) {
  const { pode } = useAcesso();
  const [aberto, setAberto] = useState(false);
  const [pendente, iniciar] = useTransition();
  const [estado, salvar, salvando] = useActionState<EstadoForm, FormData>(async (s, f) => {
    const r = await editarRelatorioAcao(guilda, id, s, f);
    if (r.ok) setAberto(false);
    return r;
  }, {});
  if (!pode("cronica.editar")) return null;
  if (fechado)
    return (
      <Botao
        variante="sutil"
        icone="editar"
        carregando={pendente}
        onClick={() => window.confirm("Reabrir o relatório? Ele volta a ser rascunho e o escriba pode refazê-lo.") && iniciar(() => fecharRelatorioAcao(guilda, id, false))}
      >
        Reabrir
      </Botao>
    );
  return (
    <>
      <Botao icone="editar" onClick={() => setAberto(true)}>
        Revisar texto
      </Botao>
      <Botao
        variante="primario"
        icone="certo"
        carregando={pendente}
        onClick={() => window.confirm("Fechar o relatório? Confira o texto antes: depois de fechado, o escriba não o substitui mais.") && iniciar(() => fecharRelatorioAcao(guilda, id, true))}
      >
        Fechar relatório
      </Botao>
      <Dialogo
        aberto={aberto}
        aoFechar={() => setAberto(false)}
        titulo="Revisar o relatório"
        acoes={
          <>
            <Botao variante="primario" type="submit" form="revisar-relatorio" carregando={salvando}>
              Salvar
            </Botao>
            <Botao onClick={() => setAberto(false)}>Cancelar</Botao>
          </>
        }
      >
        <form id="revisar-relatorio" action={salvar} className="ui-form">
          <div className="ui-form__largo">
            <Campo id="rr-titulo" rotulo="Título" erro={estado.erro}>
              <Entrada id="rr-titulo" name="titulo" defaultValue={titulo} required maxLength={200} />
            </Campo>
          </div>
          <div className="ui-form__largo">
            <Campo id="rr-texto" rotulo="Texto (Markdown)">
              <textarea id="rr-texto" name="texto" className="ui-entrada" rows={18} defaultValue={texto} style={{ fontFamily: "var(--gb-mono, monospace)", fontSize: 12 }} />
            </Campo>
          </div>
        </form>
      </Dialogo>
    </>
  );
}
