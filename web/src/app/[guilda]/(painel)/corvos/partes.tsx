"use client";

import { useActionState, useEffect, useRef, useTransition } from "react";
import { criarCorvoAcao, removerCorvoAcao, type EstadoForm } from "@/app/acoes";
import { Botao, BotaoIcone, Campo, Entrada } from "@/componentes/ui/basicos";

export function NovoCorvo({ guilda }: { guilda: string }) {
  const [estado, enviar, pendente] = useActionState<EstadoForm, FormData>(criarCorvoAcao.bind(null, guilda), {});
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (estado.ok) form.current?.reset();
  }, [estado]);

  return (
    <form ref={form} action={enviar} className="ui-grupo">
      <h2 className="ui-secao">Novo lembrete</h2>
      <div className="ui-form">
        <div className="ui-form__largo">
          <Campo id="corvo-texto" rotulo="Recado">
            <Entrada id="corvo-texto" name="texto" placeholder="Me lembra de cobrar o acesso do caixa" required />
          </Campo>
        </div>
        <Campo id="corvo-quando" rotulo="Quando">
          <Entrada id="corvo-quando" name="quando" type="datetime-local" required />
        </Campo>
        <Campo id="corvo-repeticao" rotulo="Repetir">
          <select id="corvo-repeticao" name="repeticao" className="ui-entrada" defaultValue="">
            <option value="">uma vez</option>
            <option value="diaria">todo dia</option>
            <option value="semanal">toda semana</option>
            <option value="quinzenal">a cada 15 dias</option>
            <option value="mensal">todo mês</option>
          </select>
        </Campo>
      </div>
      <div className="ui-acoes">
        <Botao variante="primario" type="submit" icone="corvo" carregando={pendente}>
          Criar lembrete
        </Botao>
        {estado.erro && (
          <span className="ui-campo__erro" role="alert">
            {estado.erro}
          </span>
        )}
        {!estado.erro && (
          <span className="ui-grupo__nota" role="status">
            {estado.ok ? "Lembrete criado" : "Ou peça ao escriba: “me lembra amanhã às 9 de cobrar o fornecedor”."}
          </span>
        )}
      </div>
    </form>
  );
}

export function RemoverCorvo({ guilda, id }: { guilda: string; id: number }) {
  const [pendente, iniciar] = useTransition();
  return <BotaoIcone icone="apagar" rotulo="Apagar este lembrete" compacto disabled={pendente} onClick={() => iniciar(() => removerCorvoAcao(guilda, id))} />;
}
