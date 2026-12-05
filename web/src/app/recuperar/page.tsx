import { Marca } from "@/componentes/marca";
import { FormRecuperar } from "./formulario";

export const metadata = { title: "Recuperar senha · Beholder" };

export default function PaginaRecuperar() {
  return (
    <main className="flex-1 flex items-center justify-center p-4" style={{ background: "var(--pergaminho)" }}>
      <div className="gb-cartao w-full flex flex-col gap-4" style={{ maxWidth: 400 }}>
        <span className="gb-barra__marca text-center" style={{ color: "var(--tinta)" }}><Marca /></span>
        <FormRecuperar />
      </div>
    </main>
  );
}
