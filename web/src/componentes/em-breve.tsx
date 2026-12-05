/** Aba que ainda não chegou: diz o que vai aparecer e quando. */
export function EmBreve({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <>
      <h1 className="gb-rotulo m-0" style={{ fontSize: 16, lineHeight: "22px" }}>{titulo}</h1>
      <section className="gb-cartao text-center" style={{ padding: 32 }}>
        <p className="missao-destaque m-0">Chega na fase 2</p>
        <p className="apoio mt-1.5 mb-0" style={{ color: "var(--tinta-2)" }}>{texto}</p>
      </section>
    </>
  );
}
