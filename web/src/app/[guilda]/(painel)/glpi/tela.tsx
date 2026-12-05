import { connection } from "next/server";
import { exigirNaPagina } from "@/lib/acesso";
import { exigirGuilda } from "@/lib/guildas";
import { QuadroGlpi } from "./quadro-glpi";
import { GUILDA_GLPI, enderecosGlpi, glpiConfigurado } from "@/lib/glpi";

// GLPI dentro do Beholder (D-41, D-42): o GLPI real em um quadro, como no navegador, por um proxy
// local. A pessoa entra com o próprio login do GLPI; o Beholder não lê nem guarda essa sessão.

export async function Conteudo({ params, searchParams }: PageProps<"/[guilda]/glpi">) {
  const guilda = await exigirGuilda(params);
  await exigirNaPagina("glpi.sincronizar");
  await connection();
  const links = guilda === GUILDA_GLPI && glpiConfigurado() ? enderecosGlpi() : null;
  if (!links) return <p className="ui-vazio">O GLPI não está configurado neste espaço.</p>;
  const numero = (await searchParams).chamado;
  const ficha = typeof numero === "string" && /^[1-9]\d{0,9}$/.test(numero) ? new URL(links.chamado + numero) : null;
  const raiz = links.lista.replace(/\/front\/ticket\.php$/, "/");
  return (
    <div className="gb-glpi">
      <QuadroGlpi porta={Number(process.env.GLPI_PROXY_PORT) || 3101} raiz={ficha?.href ?? raiz} caminho={ficha ? ficha.pathname + ficha.search : "/"} />
    </div>
  );
}
