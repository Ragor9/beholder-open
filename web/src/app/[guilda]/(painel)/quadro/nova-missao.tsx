"use client";

import { useActionState, useState } from "react";
import { criarMissaoAcao, type EstadoForm } from "@/app/acoes";
import { useAcesso } from "@/componentes/acesso";
import { Botao, Campo, Entrada } from "@/componentes/ui/basicos";
import { Dialogo } from "@/componentes/ui/interativos";

/** "Nova task": botão que abre o formulário num diálogo. */
export function NovaMissao({ guilda }: { guilda: string }) {
  const { pode } = useAcesso();
  return pode("missoes.editar") ? <FormNovaMissao guilda={guilda} /> : null;
}

function FormNovaMissao({ guilda }: { guilda: string }) {
  const [estado, enviar, pendente] = useActionState<EstadoForm, FormData>(criarMissaoAcao.bind(null, guilda), {});
  // aberto até cancelar ou até a ação devolver sucesso (um estado novo, diferente do que havia ao abrir)
  const [abertoCom, setAbertoCom] = useState<EstadoForm | null>(null);
  const aberto = abertoCom !== null && !(estado.ok && estado !== abertoCom);
  const setAberto = (v: boolean) => setAbertoCom(v ? estado : null);

  return (
    <>
      <Botao variante="primario" icone="mais" onClick={() => setAberto(true)}>
        Nova task
      </Botao>
      <Dialogo
        aberto={aberto}
        aoFechar={() => setAberto(false)}
        titulo="Nova task"
        acoes={
          <>
            <Botao variante="primario" type="submit" form="nova-tarefa" carregando={pendente}>
              Adicionar
            </Botao>
            <Botao onClick={() => setAberto(false)}>Cancelar</Botao>
          </>
        }
      >
        <form id="nova-tarefa" action={enviar} className="ui-form">
          <div className="ui-form__largo">
            <Campo id="nt-titulo" rotulo="Título" erro={estado.erro}>
              <Entrada id="nt-titulo" name="titulo" placeholder="Relatório de inadimplência do mês" required autoFocus />
            </Campo>
          </div>
          <Campo id="nt-rank" rotulo="Rank">
            <select id="nt-rank" name="rank" className="ui-entrada" defaultValue="C">
              <option value="C">C · baixo</option>
              <option value="B">B · médio</option>
              <option value="A">A · alto</option>
              <option value="S">S · crítico</option>
            </select>
          </Campo>
          <Campo id="nt-origem" rotulo="Origem">
            <select id="nt-origem" name="origem" className="ui-entrada" defaultValue="demanda">
              <option value="demanda">demanda direta</option>
              <option value="email">e-mail</option>
              <option value="convocacao">reunião</option>
              <option value="propria">própria</option>
              <option value="issue">issue</option>
            </select>
          </Campo>
          <Campo id="nt-quem" rotulo="Quem pediu">
            <Entrada id="nt-quem" name="solicitante" placeholder="gestor do financeiro" />
          </Campo>
          <Campo id="nt-canal" rotulo="Canal">
            <Entrada id="nt-canal" name="canal" placeholder="WhatsApp" />
          </Campo>
          <Campo id="nt-prazo" rotulo="Prazo">
            <Entrada id="nt-prazo" name="prazo" type="date" />
          </Campo>
          <Campo id="nt-vinculo" rotulo="Chamado ou vínculo">
            <Entrada id="nt-vinculo" name="vinculo" placeholder="5210" />
          </Campo>
        </form>
      </Dialogo>
    </>
  );
}
