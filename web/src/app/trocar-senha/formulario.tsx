"use client";

import Link from "next/link";
import { useState } from "react";

const campo = "apoio flex flex-col gap-1";

export function FormTrocarSenha({ nome, login, obrigatoria }: { nome: string; login: string; obrigatoria: boolean }) {
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, setPendente] = useState(false);
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        if (f.get("nova") !== f.get("confirmar")) return setErro("As duas senhas novas não são iguais");
        setPendente(true);
        const r = await fetch("/api/sessao/senha", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ atual: f.get("atual"), nova: f.get("nova") }),
        });
        const j = (await r.json().catch(() => ({}))) as { ok?: boolean; erro?: string };
        if (j.ok) window.location.assign("/");
        else {
          setErro(j.erro ?? "Não foi possível trocar a senha");
          setPendente(false);
        }
      }}
    >
      <p className="corpo m-0" style={{ fontWeight: 500 }}>
        {obrigatoria ? `Olá, ${nome}. Crie a sua senha.` : "Trocar a senha"}
      </p>
      {obrigatoria && (
        <p className="apoio m-0" style={{ color: "var(--tinta-2)" }}>
          Você entrou com uma senha provisória. Escolha uma senha sua para continuar.
        </p>
      )}
      <input type="hidden" name="usuario" autoComplete="username" value={login} />
      <label className={campo}>
        {obrigatoria ? "Senha provisória" : "Senha atual"}
        <input name="atual" type="password" className="gb-captura" autoComplete="current-password" required autoFocus />
      </label>
      <label className={campo}>
        Senha nova (mínimo 10 caracteres)
        <input name="nova" type="password" className="gb-captura" autoComplete="new-password" required minLength={10} />
      </label>
      <label className={campo}>
        Repita a senha nova
        <input name="confirmar" type="password" className="gb-captura" autoComplete="new-password" required minLength={10} />
      </label>
      <button type="submit" className="gb-botao gb-botao--primario" disabled={pendente}>
        {pendente ? "Salvando…" : "Salvar senha"}
      </button>
      {erro && (
        <p className="apoio m-0" role="alert" style={{ color: "var(--perigo)" }}>
          {erro}
        </p>
      )}
      {!obrigatoria && (
        <Link href="/" className="apoio text-center" style={{ color: "var(--tinta-2)" }}>
          Voltar
        </Link>
      )}
    </form>
  );
}
