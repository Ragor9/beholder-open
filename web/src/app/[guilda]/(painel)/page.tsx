import { Suspense } from "react";
import { IrParaMesa } from "@/componentes/casca/ir-para-mesa";
import { PaginaSalao } from "./tela";

// No computador a casa é a área de trabalho (o Salão vira um quadro dela); no celular, o Salão.
export default function Pagina(props: PageProps<"/[guilda]">) {
  return (
    <>
      <Suspense fallback={null}>
        <IrParaMesa />
      </Suspense>
      <PaginaSalao {...props} />
    </>
  );
}
