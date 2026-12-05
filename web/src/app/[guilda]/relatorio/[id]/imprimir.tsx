"use client";

export function Imprimir() {
  return (
    <div className="rel-acoes">
      <button type="button" onClick={() => window.print()}>Imprimir ou salvar em PDF</button>
      <span>No diálogo, escolha &quot;Salvar como PDF&quot;.</span>
    </div>
  );
}
