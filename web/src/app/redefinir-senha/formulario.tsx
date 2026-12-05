"use client";

import { useState } from "react";

export function FormRedefinir({ token }: { token: string }) {
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, setPendente] = useState(false);
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        if (f.get("nova") !== f.get("confirmar")) return setErro("As duas senhas não são iguais");
        setPendente(true);
        const r = await fetch("/api/sessao/redefinir", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token, nova: f.get("nova") }),
        });
        const j = (await r.json().catch(() => ({}))) as { ok?: boolean; erro?: string };
        if (j.ok) window.location.assign("/");
        else {
          setErro(j.erro ?? "Não foi possível salvar");
          setPendente(false);
        }
      }}
    >
      <p className="corpo m-0" style={{ fontWeight: 500 }}>Crie uma senha nova</p>
      <label className="apoio flex flex-col gap-1">
        Senha nova (mínimo 10 caracteres)
        <input name="nova" type="password" className="gb-captura" autoComplete="new-password" required minLength={10} autoFocus />
      </label>
      <label className="apoio flex flex-col gap-1">
        Repita a senha nova
        <input name="confirmar" type="password" className="gb-captura" autoComplete="new-password" required minLength={10} />
      </label>
      <button type="submit" className="gb-botao gb-botao--primario" disabled={pendente}>
        {pendente ? "Salvando…" : "Salvar e entrar"}
      </button>
      {erro && (
        <p className="apoio m-0" role="alert" style={{ color: "var(--perigo)" }}>
          {erro}
        </p>
      )}
    </form>
  );
}
