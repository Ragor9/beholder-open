"use client";

import { useEffect, useState } from "react";
import { Botao, Icone } from "./ui/basicos";

// Liga os avisos (Web Push) neste navegador: corvos na hora e convocações 10 min antes.

type Estado = "carregando" | "sem-suporte" | "bloqueado" | "desligado" | "ligado";

function chaveEmBytes(base64: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const bin = atob((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const saida = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) saida[i] = bin.charCodeAt(i);
  return saida;
}

function nomeDoAparelho(): string {
  const ua = navigator.userAgent;
  const nav = /Edg\//.test(ua) ? "Edge" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Navegador";
  const so = /Windows/.test(ua) ? "Windows" : /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iPhone" : /Mac OS/.test(ua) ? "Mac" : "Linux";
  return `${nav} no ${so}`;
}

const suporta = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

export function AvisosAparelho({ chavePublica }: { chavePublica: string | null }) {
  const [estado, setEstado] = useState<Estado>("carregando");
  const [msg, setMsg] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    void (async () => {
      if (!suporta()) return setEstado("sem-suporte");
      if (Notification.permission === "denied") return setEstado("bloqueado");
      const reg = await navigator.serviceWorker.getRegistration("/");
      const sub = await reg?.pushManager.getSubscription();
      setEstado(sub ? "ligado" : "desligado");
    })();
  }, []);

  async function ativar() {
    if (!chavePublica) return;
    setOcupado(true);
    setMsg(null);
    try {
      const permissao = await Notification.requestPermission();
      if (permissao !== "granted") {
        setEstado(permissao === "denied" ? "bloqueado" : "desligado");
        return;
      }
      const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      await navigator.serviceWorker.ready;
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chaveEmBytes(chavePublica) }));
      const r = await fetch("/api/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inscricao: sub.toJSON(), aparelho: nomeDoAparelho() }),
      });
      if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { erro?: string }).erro ?? `HTTP ${r.status}`);
      setEstado("ligado");
      setMsg("Avisos ligados. Mande um teste para conferir.");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Não consegui ligar os avisos");
    } finally {
      setOcupado(false);
    }
  }

  async function testar() {
    setOcupado(true);
    setMsg(null);
    try {
      const r = (await (await fetch("/api/push", { method: "PUT" })).json()) as { enviados?: number; erro?: string };
      setMsg(r.erro ?? (r.enviados ? `Lembrete de teste enviado para ${r.enviados} aparelho(s).` : "Nenhum aparelho recebeu. Desligue e ligue de novo."));
    } finally {
      setOcupado(false);
    }
  }

  async function desligar() {
    setOcupado(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration("/");
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await fetch("/api/push", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) });
        await sub.unsubscribe();
      }
      setEstado("desligado");
      setMsg("Avisos desligados neste aparelho.");
    } finally {
      setOcupado(false);
    }
  }

  if (!chavePublica || estado === "carregando") return null;

  const texto =
    msg ??
    (estado === "ligado"
      ? "Os lembretes chegam aqui na hora marcada, e cada reunião avisa 10 minutos antes. Funciona com o navegador aberto, mesmo sem a aba do Beholder."
      : estado === "desligado"
        ? "Ligue para os lembretes e as reuniões aparecerem como notificação do Windows, mesmo com o Beholder minimizado."
        : estado === "bloqueado"
          ? "O navegador bloqueou as notificações deste site. Libere no cadeado ao lado do endereço e recarregue."
          : "Este navegador não recebe avisos. Use o Chrome ou o Edge.");
  return (
    <section className="ui-grupo">
      <div className="ui-grupo__topo">
        <h2 className="ui-secao">
          <Icone nome="alerta" cheio={estado === "ligado"} tamanho={16} /> Avisos neste aparelho
        </h2>
        {estado === "desligado" && (
          <Botao compacto variante="primario" onClick={ativar} disabled={ocupado}>
            Ligar avisos
          </Botao>
        )}
        {estado === "ligado" && (
          <>
            <Botao compacto onClick={testar} disabled={ocupado}>
              Mandar teste
            </Botao>
            <Botao compacto variante="sutil" onClick={desligar} disabled={ocupado}>
              Desligar
            </Botao>
          </>
        )}
      </div>
      <p className="ui-nota m-0" role="status">
        {texto}
      </p>
    </section>
  );
}
