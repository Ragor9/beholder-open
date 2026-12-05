import Link from "next/link";

// Página para quem entrou, mas o papel não permite ver esta tela (forbidden() em lib/acesso.ts).
export default function Proibido() {
  return (
    <main className="flex-1 flex flex-col items-center justify-center gap-3 p-8 text-center" style={{ background: "var(--pergaminho)", color: "var(--tinta)" }}>
      <p className="missao-destaque m-0">Esta sala é reservada.</p>
      <p className="apoio m-0" style={{ color: "var(--tinta-2)" }}>Seu perfil não tem acesso a esta parte do Beholder.</p>
      <Link href="/" className="gb-botao">Voltar ao início</Link>
    </main>
  );
}
