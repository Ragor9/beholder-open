"use client";

import Link from "next/link";
import { useState } from "react";

export function FormRecuperar() {
  const [erro, setErro] = useState<string | null>(null);
  const [enviado, setEnviado] = useState(false);
  const [pendente, setPendente] = useState(false);

  if (enviado) {
    return (
      <div className="flex flex-col gap-3">
        <p className="corpo m-0" style={{ fontWeight: 500 }}>Confira o seu e-mail</p>
        <p className="apoio m-0" style={{ color: "var(--tinta-2)" }}>
          Se esse usuário ou e-mail estiver cadastrado, mandamos um link para criar uma senha nova. Ele vale por 30 minutos e uma vez só.
          Olhe também a caixa de spam.
        </p>
        <Link href="/entrar" className="gb-botao text-center">Voltar para entrar</Link>
      </div>
    );
  }

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        setPendente(true);
        const r = await fetch("/api/sessao/recuperar", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ identificador: f.get("identificador") }),
        });
        const j = (await r.json().catch(() => ({}))) as { ok?: boolean; erro?: string };
        setPendente(false);
        if (j.ok) setEnviado(true);
        else setErro(j.erro ?? "Não foi possível pedir agora");
      }}
    >
      <p className="corpo m-0" style={{ fontWeight: 500 }}>Esqueci a senha</p>
      <p className="apoio m-0" style={{ color: "var(--tinta-2)" }}>
        Informe o seu usuário ou o e-mail vinculado. O link para criar uma senha nova vai para o e-mail cadastrado.
      </p>
      <label className="apoio flex flex-col gap-1">
        Usuário ou e-mail
        <input name="identificador" className="gb-captura" autoComplete="username" autoCapitalize="none" spellCheck={false} required autoFocus />
      </label>
      <button type="submit" className="gb-botao gb-botao--primario" disabled={pendente}>
        {pendente ? "Enviando…" : "Mandar o link"}
      </button>
      {erro && (
        <p className="apoio m-0" role="alert" style={{ color: "var(--perigo)" }}>
          {erro}
        </p>
      )}
      <Link href="/entrar" className="apoio text-center" style={{ color: "var(--tinta-2)" }}>
        Voltar
      </Link>
    </form>
  );
}
