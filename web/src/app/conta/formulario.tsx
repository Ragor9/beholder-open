"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function FormEmail({ atual }: { atual: string }) {
  const router = useRouter();
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [pendente, setPendente] = useState(false);
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const f = new FormData(form);
        setPendente(true);
        setOk(false);
        const r = await fetch("/api/sessao/email", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: f.get("email"), senha: f.get("senha") }),
        });
        const j = (await r.json().catch(() => ({}))) as { ok?: boolean; erro?: string };
        setPendente(false);
        if (j.ok) {
          setErro(null);
          setOk(true);
          (form.elements.namedItem("senha") as HTMLInputElement).value = "";
          router.refresh();
        } else setErro(j.erro ?? "Não foi possível salvar");
      }}
    >
      <label className="apoio flex flex-col gap-1">
        E-mail (Gmail ou outro)
        <input name="email" type="email" className="gb-captura" defaultValue={atual} autoComplete="email" required placeholder="voce@exemplo.com" />
      </label>
      <label className="apoio flex flex-col gap-1">
        Sua senha, para confirmar
        <input name="senha" type="password" className="gb-captura" autoComplete="current-password" required />
      </label>
      <button type="submit" className="gb-botao gb-botao--primario" disabled={pendente}>
        {pendente ? "Salvando…" : atual ? "Trocar o e-mail" : "Vincular e-mail"}
      </button>
      {erro && (
        <p className="apoio m-0" role="alert" style={{ color: "var(--perigo)" }}>
          {erro}
        </p>
      )}
      {ok && (
        <p className="apoio m-0" role="status" style={{ color: "var(--tinta-2)" }}>
          E-mail salvo.
        </p>
      )}
    </form>
  );
}
