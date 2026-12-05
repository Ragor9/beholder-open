"use client";

import { useActionState, useState, useTransition } from "react";
import { removerAgendaAcao, salvarAgendaAcao, salvarEmailTrabalhoAcao, type EstadoForm } from "@/app/acoes";

export function EmailTrabalho({ guilda, atual }: { guilda: string; atual: string }) {
  const [estado, enviar, pendente] = useActionState<EstadoForm, FormData>(salvarEmailTrabalhoAcao.bind(null, guilda), {});
  return (
    <form action={enviar} className="flex gap-2 flex-wrap items-end">
      <label className="apoio flex flex-col gap-1 flex-1 min-w-[240px]">
        E-mail de trabalho
        <input name="email" type="email" className="gb-captura" defaultValue={atual} placeholder="nome.sobrenome@empresa.com.br" autoComplete="off" />
      </label>
      <button type="submit" className="gb-botao gb-botao--primario" disabled={pendente}>
        {pendente ? "Salvando…" : "Salvar"}
      </button>
      {estado.erro && <span className="apoio w-full" style={{ color: "var(--perigo)" }} role="alert">{estado.erro}</span>}
      {estado.ok && <span className="apoio w-full" style={{ color: "var(--tinta-2)" }} role="status">Salvo.</span>}
    </form>
  );
}

export function ConectarAgenda({ guilda }: { guilda: string }) {
  const [estado, enviar, pendente] = useActionState<EstadoForm, FormData>(salvarAgendaAcao.bind(null, guilda), {});
  return (
    <form action={enviar} className="grid grid-cols-1 sm:grid-cols-[2fr_1fr] gap-3 items-end">
      <label className="apoio flex flex-col gap-1">
        Endereço secreto iCal
        <input
          name="endereco"
          type="password"
          className="gb-captura"
          placeholder="https://calendar.google.com/calendar/ical/…/basic.ics"
          autoComplete="off"
          spellCheck={false}
          required
        />
      </label>
      <label className="apoio flex flex-col gap-1">
        Nome para mostrar
        <input name="rotulo" className="gb-captura" placeholder="Agenda do trabalho" maxLength={80} />
      </label>
      <div className="sm:col-span-2 flex items-center gap-3 flex-wrap">
        <button type="submit" className="gb-botao gb-botao--primario" disabled={pendente}>
          {pendente ? "Testando a agenda…" : "Ligar agenda"}
        </button>
        {estado.erro && <span className="apoio" style={{ color: "var(--perigo)" }} role="alert">{estado.erro}</span>}
      </div>
    </form>
  );
}

/** Remover pede uma segunda confirmação na própria tela. */
export function RemoverAgenda({ guilda, rotulo }: { guilda: string; rotulo: string }) {
  const [confirmando, setConfirmando] = useState(false);
  const [pendente, iniciar] = useTransition();
  if (!confirmando) {
    return (
      <button type="button" className="gb-botao" onClick={() => setConfirmando(true)}>
        Remover agenda
      </button>
    );
  }
  return (
    <span className="flex flex-wrap items-center gap-2">
      <span className="apoio">Remover {rotulo} do Beholder?</span>
      <button type="button" className="gb-botao gb-botao--primario" disabled={pendente} onClick={() => iniciar(() => removerAgendaAcao(guilda))}>
        Sim, remover
      </button>
      <button type="button" className="gb-botao gb-botao--discreto" onClick={() => setConfirmando(false)}>
        Cancelar
      </button>
    </span>
  );
}
