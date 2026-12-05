import Image from "next/image";

/** A mesma identidade no topo, na entrada e nas telas da conta. */
export function Marca({ tamanho = 24 }: { tamanho?: number }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
      <Image src="/icons/icone-192.png" width={tamanho} height={tamanho} alt="" unoptimized style={{ borderRadius: 6, flexShrink: 0 }} />
      Beholder
    </span>
  );
}
