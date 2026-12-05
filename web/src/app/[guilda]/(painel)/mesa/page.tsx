import { Suspense } from "react";
import { connection } from "next/server";
import { MesaDeTrabalho } from "@/componentes/mesa";
import { exigirNaPagina } from "@/lib/acesso";
import { exigirGuilda } from "@/lib/guildas";
import { lerMesa } from "@/lib/mesa";
import { QUADROS_PAGINA, type DadosMesa } from "@/lib/mesa-catalogo";
import { pode } from "@/lib/permissoes";
import { ConteudoDoCaminho } from "./conteudo";

// Área de trabalho (etapa 8). Lê a organização salva desta pessoa nesta guilda e monta no
// servidor os quadros abertos (de todos os escritórios); o navegador os encaixa no dockview.

const PRIMEIRA: DadosMesa = { versao: 1, ativo: "principal", escritorios: [{ id: "principal", nome: "Principal", fundo: "noite", layout: null }] };

export default function PaginaMesa({ params }: PageProps<"/[guilda]/mesa">) {
  return (
    <Suspense fallback={<div className="gb-mesa gb-mesa--abrindo" />}>
      <Conteudo params={params} />
    </Suspense>
  );
}

async function Conteudo({ params }: { params: PageProps<"/[guilda]/mesa">["params"] }) {
  const guilda = await exigirGuilda(params);
  const usuario = await exigirNaPagina("painel.ver");
  await connection();
  const { revisao, dados } = await lerMesa(usuario.id, guilda);
  const mesa = dados ?? PRIMEIRA;
  // todos os escritórios: trocar de escritório fica instantâneo (são poucos quadros)
  const paineis = Object.assign(
    {},
    ...mesa.escritorios.map((e) => ((e.layout as { panels?: Record<string, { params?: { caminho?: unknown } }> } | null)?.panels ?? {})),
  ) as Record<string, { params?: { caminho?: unknown } }>;
  const conteudos = Object.fromEntries(
    Object.entries(paineis)
      .filter(([, p]) => typeof p.params?.caminho === "string")
      .map(([id, p]) => [id, <ConteudoDoCaminho key={String(p.params!.caminho)} guilda={guilda} caminho={String(p.params!.caminho)} usuario={usuario} />]),
  );
  return (
    <MesaDeTrabalho
      guilda={guilda}
      inicial={mesa}
      revisaoInicial={revisao}
      conteudos={conteudos}
      catalogo={QUADROS_PAGINA.filter((q) => pode(usuario.papel, q.permissao)).map((q) => q.id)}
      podeTerminal={pode(usuario.papel, "terminal.usar")}
    />
  );
}
