"use client";

import { useActionState, useState, useTransition } from "react";
import {
  cumprirEVoltarAcao,
  editarMissaoAcao,
  mudarStatusAcao,
  partirEmJornadaAcao,
  salvarNotasAcao,
  apagarMissaoAcao,
  apagarMissaoNaMesaAcao,
  cumprirAcao,
  salvarProcedenciaAcao,
  type EstadoForm,
} from "@/app/acoes";
import type { Status } from "@/db/schema";
import { useQuadro } from "@/componentes/link-quadro";
import { AreaTexto, Botao, Campo, Entrada, Icone } from "@/componentes/ui/basicos";
import { Dialogo, Menu } from "@/componentes/ui/interativos";
import { ehAberto, INFO_STATUS, STATUS_ABERTOS } from "@/lib/status";

// Partes interativas da ficha da missão (R3 do redesign): notas, procedência, ações e edição.

export function Notas({ guilda, id, inicial }: { guilda: string; id: number; inicial: string }) {
  const [texto, setTexto] = useState(inicial);
  const [salvo, setSalvo] = useState(true);
  const [pendente, iniciar] = useTransition();
  const campo = `notas-${id}`;
  return (
    <section className="ui-grupo">
      <div className="ui-grupo__topo">
        <label htmlFor={campo} className="ui-secao">
          Descrição
        </label>
        <span className="ui-grupo__nota" role="status">
          {pendente ? "Salvando…" : salvo ? "" : "Salva quando você sair do campo"}
        </span>
      </div>
      <AreaTexto
        id={campo}
        rows={3}
        value={texto}
        onChange={(e) => {
          setTexto(e.target.value);
          setSalvo(false);
        }}
        onBlur={() => {
          if (salvo) return;
          iniciar(async () => {
            await salvarNotasAcao(guilda, id, texto);
            setSalvo(true);
          });
        }}
        placeholder="Do que se trata a task (as anotações do dia a dia vão no Acompanhamento)"
      />
    </section>
  );
}

/** De onde a missão veio. Sem anotação, pede para o dono escrever quem pediu e por onde. */
export function Procedencia({ guilda, id, texto, anotada, valor, editavel }: { guilda: string; id: number; texto: string; anotada: boolean; valor: string; editavel: boolean }) {
  const [editando, setEditando] = useState(false);
  const [rascunho, setRascunho] = useState(valor);
  const [pendente, iniciar] = useTransition();
  const campo = `procedencia-${id}`;
  const salvar = () =>
    iniciar(async () => {
      await salvarProcedenciaAcao(guilda, id, rascunho);
      setEditando(false);
    });
  if (editando)
    return (
      <form
        className="flex gap-2 flex-wrap items-center"
        onSubmit={(e) => {
          e.preventDefault();
          salvar();
        }}
      >
        <label htmlFor={campo} className="so-leitor">
          De onde veio
        </label>
        <Entrada id={campo} className="flex-1 min-w-[200px]" value={rascunho} onChange={(e) => setRascunho(e.target.value)} placeholder="Igor, no WhatsApp, 11/11 de manhã" maxLength={500} autoFocus />
        <Botao variante="primario" type="submit" carregando={pendente}>
          Salvar
        </Botao>
        <Botao variante="sutil" onClick={() => setEditando(false)}>
          Cancelar
        </Botao>
      </form>
    );
  return (
    <span className="inline-flex items-center gap-1.5 flex-wrap">
      {texto}
      {editavel && (
        <Botao compacto variante="sutil" icone="editar" onClick={() => setEditando(true)}>
          {valor ? "corrigir" : anotada ? "anotar mais" : "anotar quem pediu"}
        </Botao>
      )}
    </span>
  );
}

export function AcoesFicha({ guilda, id, status }: { guilda: string; id: number; status: Status }) {
  const [pendente, iniciar] = useTransition();
  const quadro = useQuadro();
  if (status === "sugerida" || status === "ignorada") {
    return (
      <div className="ui-acoes">
        <Botao variante="primario" icone="fixar" disabled={pendente} onClick={() => iniciar(() => mudarStatusAcao(guilda, id, "a_fazer"))}>
          Aceitar
        </Botao>
      </div>
    );
  }
  if (status === "cumprida") {
    return (
      <div className="ui-acoes">
        <Botao icone="voltar" disabled={pendente} onClick={() => iniciar(() => mudarStatusAcao(guilda, id, "a_fazer"))}>
          Reabrir
        </Botao>
      </div>
    );
  }
  const atual = ehAberto(status) ? INFO_STATUS[status] : null;
  return (
    <div className="ui-acoes">
      <Botao variante={status === "em_curso" ? "padrao" : "primario"} icone="tocar" disabled={pendente} onClick={() => iniciar(() => partirEmJornadaAcao(guilda, id))}>
        {status === "em_curso" ? "Abrir a jornada" : "Atender agora"}
      </Botao>
      <Botao
        icone="certo"
        disabled={pendente}
        onClick={() =>
          iniciar(async () => {
            if (!quadro) return cumprirEVoltarAcao(guilda, id);
            await cumprirAcao(guilda, id);
            quadro.fechar();
          })
        }
      >
        Concluir
      </Botao>
      <Menu
        lado="baixo-inicio"
        gatilho={(p) => (
          <Botao variante="sutil" icone={atual?.icone ?? "historico"} disabled={pendente} {...p}>
            Status: {atual?.rotulo ?? "—"}
            <Icone nome="abaixo" tamanho={12} />
          </Botao>
        )}
        itens={[
          { tipo: "grupo", rotulo: "Mudar o status para" },
          ...STATUS_ABERTOS.map((st) => ({
            rotulo: INFO_STATUS[st].rotulo,
            icone: INFO_STATUS[st].icone,
            marcado: st === status,
            aoEscolher: () => iniciar(() => mudarStatusAcao(guilda, id, st)),
          })),
        ]}
      />
    </div>
  );
}

type Valores = {
  titulo: string;
  rank: string;
  origem: string;
  vinculo: string;
  solicitante: string;
  area: string;
  canal: string;
  prazo: string;
};

/** "Editar": botão que abre o formulário num diálogo; apagar fica dentro dele. */
export function EditarMissao({ guilda, id, valores }: { guilda: string; id: number; valores: Valores }) {
  const [estado, enviar, pendente] = useActionState<EstadoForm, FormData>(editarMissaoAcao.bind(null, guilda, id), {});
  // aberto até cancelar ou até a ação devolver sucesso (um estado novo, diferente do que havia ao abrir)
  const [abertoCom, setAbertoCom] = useState<EstadoForm | null>(null);
  const aberto = abertoCom !== null && !(estado.ok && estado !== abertoCom);
  const setAberto = (v: boolean) => setAbertoCom(v ? estado : null);
  const f = `editar-${id}`;
  return (
    <>
      <Botao variante="sutil" icone="editar" onClick={() => setAberto(true)}>
        Editar
      </Botao>
      <Dialogo
        aberto={aberto}
        aoFechar={() => setAberto(false)}
        titulo="Editar"
        acoes={
          <>
            <Botao variante="primario" type="submit" form={f} carregando={pendente}>
              Salvar
            </Botao>
            <Botao onClick={() => setAberto(false)}>Cancelar</Botao>
          </>
        }
      >
        <form id={f} action={enviar} className="ui-form">
          <div className="ui-form__largo">
            <Campo id={`${f}-titulo`} rotulo="Título" erro={estado.erro}>
              <Entrada id={`${f}-titulo`} name="titulo" defaultValue={valores.titulo} required />
            </Campo>
          </div>
          <Campo id={`${f}-rank`} rotulo="Rank">
            <select id={`${f}-rank`} name="rank" className="ui-entrada" defaultValue={valores.rank}>
              <option value="C">C · baixo</option>
              <option value="B">B · médio</option>
              <option value="A">A · alto</option>
              <option value="S">S · crítico</option>
            </select>
          </Campo>
          <Campo id={`${f}-origem`} rotulo="Origem">
            <select id={`${f}-origem`} name="origem" className="ui-entrada" defaultValue={valores.origem}>
              <option value="demanda">demanda direta</option>
              <option value="glpi">chamado</option>
              <option value="email">e-mail</option>
              <option value="convocacao">reunião</option>
              <option value="propria">própria</option>
              <option value="issue">issue</option>
              <option value="captura">capturada</option>
            </select>
          </Campo>
          <Campo id={`${f}-quem`} rotulo="Quem pediu">
            <Entrada id={`${f}-quem`} name="solicitante" defaultValue={valores.solicitante} />
          </Campo>
          <Campo id={`${f}-area`} rotulo="Área">
            <Entrada id={`${f}-area`} name="area" defaultValue={valores.area} />
          </Campo>
          <Campo id={`${f}-canal`} rotulo="Canal">
            <Entrada id={`${f}-canal`} name="canal" defaultValue={valores.canal} />
          </Campo>
          <Campo id={`${f}-prazo`} rotulo="Prazo">
            <Entrada id={`${f}-prazo`} name="prazo" type="date" defaultValue={valores.prazo} />
          </Campo>
          <div className="ui-form__largo">
            <Campo id={`${f}-vinculo`} rotulo="Chamado ou vínculo">
              <Entrada id={`${f}-vinculo`} name="vinculo" defaultValue={valores.vinculo} />
            </Campo>
          </div>
          <div className="ui-form__largo">
            <ApagarMissao guilda={guilda} id={id} titulo={valores.titulo} glpi={valores.origem === "glpi"} />
          </div>
        </form>
      </Dialogo>
    </>
  );
}

function ApagarMissao({ guilda, id, titulo, glpi }: { guilda: string; id: number; titulo: string; glpi: boolean }) {
  const [pendente, iniciar] = useTransition();
  const quadro = useQuadro();
  return (
    <div className="ui-nota">
      <Icone nome="info" tamanho={16} />
      <span className="flex-1">Para só tirar da lista, use “Concluir”. Apagar não tem volta.</span>
      <Botao
        compacto
        variante="perigo"
        icone="apagar"
        disabled={pendente}
        onClick={() => {
          const aviso = glpi ? " É de chamado do GLPI: enquanto o chamado estiver aberto, ele volta como sugestão." : "";
          if (window.confirm(`Apagar de vez "${titulo}"? Não dá para desfazer.${aviso}`))
            iniciar(async () => {
              if (!quadro) return apagarMissaoAcao(guilda, id);
              await apagarMissaoNaMesaAcao(guilda, id);
              quadro.fechar();
            });
        }}
      >
        Apagar
      </Botao>
    </div>
  );
}
